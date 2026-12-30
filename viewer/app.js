import { preview_json, dxf_json } from '/*MODULE*/';
const demo = /*DEMO*/;
const cases = /*CASES*/;
const drawings = /*DXF*/;
/*REPORT*/
/*PRINT*/
const $ = name => document.getElementById(name);
const statuses = {
  matched: ['相符','#08766c'], misplaced:['错位','#c04d23'],
  boundary:['边界','#996308'], overlap:['重叠','#996308'], outside:['外部','#76509d']
};
const inputs = [$('rooms'),$('labels'),$('drawing')];
const layerNames=['roomLayer','refLayer','labelLayer'];
const defaults=['ROOMS','ROOM_IDS','LABELS'];
let useDXF=false;
function config() {
  return [...layerNames.map((id,i)=>$(id).value.trim()||defaults[i]),$('unit').value||'auto'];
}
function layerHint(){
  const [room,ref,label,unit]=config();
  $('layerHint').textContent=[room,ref,label,unit==='auto'?'图纸单位':unit].join('  /  ');
}
function setMode(dxf) {
  useDXF=dxf;
  $('csvInputs').hidden=dxf;
  $('dxfInput').hidden=$('dxfSettings').hidden=!dxf;
  $('modeDXF').setAttribute('aria-pressed',dxf);
  $('modeCSV').setAttribute('aria-pressed',!dxf);
  const unit=dxf?'行号':'记录号';
  $('traceTitle').textContent=dxf?'DXF 实体回查':'原始记录回查';
  $('lookupLabel').textContent=dxf?'标注实体':'标注表';
  $('lookupRoom').textContent=dxf?'轮廓实体':'轮廓表';
  $('record').placeholder=unit;
  $('record').min=dxf?'1':'2';
  $('record').setAttribute('aria-label',dxf?'DXF 实体行号':'CSV 记录号');
  $('lookupHint').textContent=dxf?'输入实体起始组码 0 所在的行号':'表头为第 1 条，数据从第 2 条开始';
  layerHint();
}
function changeMode(dxf) {
  if (useDXF===dxf) return;
  clearJobs();
  setMode(dxf);
  $('list').textContent=dxf?'请选择 DXF 图纸并核实图层与单位设置。':'请选择一份轮廓表和至少一份标注表。';
}
$('modeDXF').onclick=()=>changeMode(true);
$('modeCSV').onclick=()=>changeMode(false);
for (const el of [...layerNames,'unit']) $(el).oninput=()=>{
  layerHint();
  clearJobs();
  $('list').textContent='设置已更新。请确认输入文件并重新核对。';
};
let report, sheet, selected, selectedRoom, generation = 0;
const pageSize=60;
let jobs=[], focused=false, page=0, matches=[];
const labelRecords = new Map();
const roomRecords = new Map();
const sourcesBySheet = new Map();

function indexSources(data) {
  for (const d of data.decisions) labelRecords.set(d.source_record,d);
  for (const source of data.room_sources) {
    if (!sourcesBySheet.has(source.sheet)) sourcesBySheet.set(source.sheet,new Map());
    sourcesBySheet.get(source.sheet).set(source.room,source.source_records);
    for (const n of source.source_records) roomRecords.set(n,source);
  }
}
function roomSource(floor,id) {
  const numbers = sourcesBySheet.get(floor)?.get(id);
  if(!numbers) return id+'（无对应轮廓）';
  const ref=report.dxf?.reference_lines[numbers[0]];
  return id+'（'+(report.dxf?'轮廓行':'轮廓表')+' #'+numbers.join('、#')+(ref?'，基准行 #'+ref:'')+'）';
}
function trace(message,invalid=false) {
  $('trace').classList.toggle('invalid',invalid);
  $('trace').textContent=message;
  $('trace').scrollTop=0;
}
function selectLabel(d) {
  selected=d;
  selectedRoom=null;
  sheet=d.sheet;
  $('table').value='labels';
  $('record').value=d.source_record;
  const rooms = [...new Set([d.claimed_room,...d.candidates])];
  trace((report.dxf?'标注行 #':'标注表 #')+d.source_record+' · '+sheet+' / '+d.label_id+' · 声明房号 '+d.claimed_room+
    ' → 候选房号 '+(d.candidates.join(' / ') || '无')+'　'+rooms.map(id=>roomSource(sheet,id)).join('　'));
}
$('lookup').onsubmit=event=>{
  event.preventDefault();
  if (!report) return;
  const n=$('record').valueAsNumber;
  const labels=$('table').value==='labels';
  const records=labels?labelRecords:roomRecords;
  if (!records.has(n)) {
    if (report.dxf) trace('未找到对应实体。请核实实体类型和起始行号。',true);
    else trace(records.size ? '请输入 2 至 '+(records.size+1)+' 之间的整数记录号。' : '当前表仅含表头，无数据记录。',true);
    return;
  }
  if (labels) {
    const d=records.get(n);
    return reveal(d);
  } else {
    selected=null;
    selectedRoom=records.get(n);
    sheet=selectedRoom.sheet;
    trace((report.dxf?'轮廓行 #':'轮廓表 #')+n+' · '+sheet+' / '+roomSource(sheet,selectedRoom.room));
  }
  render();
};
function reveal(d) {
  if (!needsReview(d)) $('issues').checked=false;
  $('search').value='';
  selectLabel(d);
  filterRows();
  page=Math.floor(matches.indexOf(d)/pageSize);
  render();
  const row=$('list').querySelector('.selected');
  if (row) $('list').scrollTop=row.offsetTop-$('list').offsetTop;
}
function filterRows() {
  const query=$('search').value.trim().toLowerCase();
  page=0;
  matches=report ? report.decisions.filter(d=>
    (!$('issues').checked || needsReview(d)) &&
    (!query || [d.sheet,d.label_id,d.claimed_room,...d.candidates].some(s=>s.toLowerCase().includes(query)))
  ) : [];
}

function node(tag,text,cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function shape(name,attrs,caption) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',name);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
  if (caption != null) el.textContent = caption;
  $('plan').append(el);
  return el;
}
function draw() {
  $('plan').replaceChildren();
  const rooms = report.outlines.filter(r=>r.sheet===sheet);
  const points = report.decisions.filter(d=>d.sheet===sheet);
  let minX=Infinity, maxX=-Infinity, minY=Infinity, maxY=-Infinity;
  function include([x,y]){
    minX=Math.min(minX,x); maxX=Math.max(maxX,x);
    minY=Math.min(minY,y); maxY=Math.max(maxY,y);
  }
  const targets = new Set(selectedRoom ? [selectedRoom.room] : selected ?
    (selected.candidates.length ? selected.candidates : [selected.claimed_room]) : []);
  const missing = new Set(report.unclaimed.filter(r=>r.sheet===sheet).map(r=>r.room));
  const activeRooms=rooms.filter(r=>targets.has(r.id));
  $('focus').disabled=!activeRooms.length;
  focused=focused && activeRooms.length>0;
  $('focus').textContent=focused?'显示全层':'局部放大';
  (focused?activeRooms:rooms).forEach(r=>r.vertices.forEach(include));
  (focused?[selected].filter(Boolean):points).forEach(p=>include([p.x_mm,p.y_mm]));
  const scale = Math.min(510/Math.max(1,maxX-minX),240/Math.max(1,maxY-minY));
  const xy = ([x,y]) => [310+(x-(maxX+minX)/2)*scale,165-(y-(maxY+minY)/2)*scale];
  for (const room of rooms) {
    const coords = room.vertices.map(xy);
    if (coords.every(([x])=>x<0) || coords.every(([x])=>x>620) ||
        coords.every(([,y])=>y<0) || coords.every(([,y])=>y>330)) continue;
    const active = selectedRoom?.room===room.id || selected?.candidates.includes(room.id);
    const claimed = selected?.claimed_room===room.id && !active;
    const absent=missing.has(room.id);
    shape('polygon',{points:coords.join(' '),fill:active?'#b9dfd9':absent?'#fff0d7':'#dfebe9',
      'fill-opacity':.7,stroke:claimed||absent?'#c04d23':'#436669','stroke-width':active||claimed?2:1,
      'stroke-dasharray':claimed||absent?'6 3':'none'});
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    coords.forEach(([x,y])=>{l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y)});
    const tx=(l+r)/2, ty=t+(b-t)*.24;
    const half=Math.max(18,Math.min(room.id.length,32)*9);
    if (r-l>36 && b-t>30 && tx>half && tx<620-half && ty>18 && ty<326) {
      shape('text',{x:tx,y:ty,fill:'#36565c','font-size':18,'text-anchor':'middle'},room.id);
    }
  }
  const visible = points.filter(d=>{
    const [x,y]=xy([d.x_mm,d.y_mm]);
    return x>=0 && x<=620 && y>=0 && y<=330;
  });
  const dense=visible.length>48;
  // Draw the active mark last so that a coincident point cannot obscure it.
  const selectedIndex=visible.indexOf(selected);
  if (selectedIndex>=0) visible.push(visible.splice(selectedIndex,1)[0]);
  for (const d of visible) {
    const [cx,cy] = xy([d.x_mm,d.y_mm]);
    const fill = statuses[d.status][1];
    if (d===selected) shape('circle',{cx,cy,r:14,fill:'none',stroke:fill,'stroke-width':2});
    const dot=shape('circle',{cx,cy,r:dense && d!==selected?3:8,fill,stroke:'white',
      'stroke-width':dense?1:2,'data-point':d.source_record});
    const title=document.createElementNS('http://www.w3.org/2000/svg','title');
    title.textContent=d.label_id+' · '+d.claimed_room+' · '+statuses[d.status][0];
    dot.append(title);
    dot.onclick=()=>reveal(d);
    if (!dense || selected===d) shape('text',{x:cx,y:cy+34,'text-anchor':'middle','font-weight':650,'font-size':16,fill},d.label_id);
  }
}
function render() {
  if (!report) return;
  const floors = new Set(report.outlines.map(x=>x.sheet));
  for (const d of report.decisions) floors.add(d.sheet);
  $('floors').replaceChildren();
  for (const name of floors) {
    const btn = node('button',name);
    btn.setAttribute('aria-pressed',name===sheet);
    btn.onclick = () => {
      sheet=name;
      selected=selectedRoom=null;
      $('record').value='';
      trace('');
      render();
    };
    $('floors').append(btn);
  }
  $('list').replaceChildren();
  $('pager').hidden=matches.length<=pageSize;
  $('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(matches.length/pageSize))+' 页，共 '+matches.length+' 条';
  $('prev').disabled=page===0;
  $('next').disabled=(page+1)*pageSize>=matches.length;
  for (const d of matches.slice(page*pageSize,(page+1)*pageSize)) {
    const btn = node('button','',d===selected?'selected':'');
    const heading = node('div','');
    heading.append(node('strong',d.label_id),node('small',d.sheet+' · #'+d.source_record));
    const detail = node('div','声明 '+d.claimed_room+' → 候选 '+(d.candidates.join(' / ')||'无'));
    const notes=[];
    if (!d.known_room) notes.push('声明房号不存在');
    if (d.claim_count>1) notes.push('重复声明 '+d.claim_count+' 次');
    detail.append(node('small',notes.join(' · ') || [d.x_mm,d.y_mm].join(', ')+' mm'));
    const [label,color] = statuses[d.status];
    const tag = node('span',label,'tag');
    tag.style.color=color;
    btn.append(heading,detail,tag);
    btn.onclick = () => { selectLabel(d); render(); };
    $('list').append(btn);
  }
  if (!$('list').children.length) $('list').textContent='未找到符合筛选条件的标注。';
  draw();
}

function reset() {
  report=null;
  selected=selectedRoom=null;
  for (const index of [labelRecords,roomRecords,sourcesBySheet]) index.clear();
  $('lookup').reset();
  $('lookupFields').disabled=true;
  trace('');
  $('save').disabled=true;
  $('issues').checked=false;
  $('search').value='';
  focused=false;
  $('focus').disabled=true;
  $('focus').textContent='局部放大';
  $('pager').hidden=true;
  matches=[];
  page=0;
  $('list').scrollTop=0;
  $('error').hidden=$('info').hidden=true;
  for(const part of ['plan','floors','stats','list']) $(part).replaceChildren();
}
function openJob(index) {
  reset();
  $('batch').replaceChildren();
  if (jobs.length>1) jobs.forEach(({labels,report:r},i)=>{
    const b=node('button',(i+1)+' · '+labels);
    b.append(node('small',r.ok?'待复查 '+r.review_count+'　缺标 '+r.unclaimed.length+'　疑似互换 '+r.possible_swaps.length:'文件核对失败'));
    b.setAttribute('aria-pressed',i===index);
    b.onclick=()=>openJob(i);
    $('batch').append(b);
  });
  const {report:data,labels:source}=jobs[index];
  if (!data.ok) return showError(new Error(useDXF?explainDXF(data.error):data.error));
  report=data;
  indexSources(data);
  filterRows();
  $('lookupFields').disabled=false;
  sheet=data.outlines[0].sheet;
  if (data.decisions.length) selectLabel(data.decisions[0]);
  $('save').disabled=false;
  $('issues').checked=false;
  for (const [title,n] of [['标注',data.decisions.length],['待复查',data.review_count],
    ['缺标房间',data.unclaimed.length],['疑似互换',data.possible_swaps.length]]) {
    const item = node('span',title);
    item.append(node('b',n));
    $('stats').append(item);
  }
  const summary=data.dxf?' · '+data.dxf.drawing_unit+' · 忽略 '+data.dxf.ignored_entities+' 个非目标实体':'';
  const src=node('span',source+summary); src.id='source'; $('stats').append(src);
  const msgs=data.possible_swaps.map(s=>s.sheet+' · '+s.first_label+' 与 '+s.second_label+' 疑似互换，请核对原图');
  if (data.dxf && !data.decisions.length) msgs.push('未读取到标注，请核实待核对文字的图层名');
  if (data.unclaimed.length) msgs.push('缺标房间　'+data.unclaimed.map(r=>r.sheet+' / '+roomSource(r.sheet,r.room)).join('、'));
  $('info').textContent=msgs.join('。 ');
  $('info').hidden=!msgs.length;
  render();
}
function explainDXF(message) {
  const tips=[
    [/no model-space|layer names|layer suffix/,'请核实模型空间中的图层名和楼层后缀。'],
    [/missing units|INSUNITS/,'请核实图纸单位。图纸未声明单位时，请手动选择毫米、厘米或米。'],
    [/reference|room ID/,'请在每个房间内部设置唯一的基准文字，或在轮廓图层名中指定房号。'],
    [/expected an exact integer/,'请确认坐标可精确换算为整数毫米，且目标图层不含弧段或非平面实体。'],
    [/closed LWPOLYLINE|bulge|vertex|simple non-degenerate/,'房间轮廓须采用闭合、无自交且仅含直线段的轻量多段线。'],
    [/alignment|MTEXT|single-line/,'房号须采用单行纯文本。请检查文字内容与对齐方式。'],
    [/binary|section|group pair|EOF|encoding|encoded data/,'请导出 UTF-8 文本 DXF，文件需包含完整的 ENTITIES 段。']
  ];
  const tip=tips.find(([re])=>re.test(message))?.[1]||'请检查 DXF 图层和实体类型。';
  return tip+' '+message;
}
function showError(err) {
  reset();
  $('error').textContent=err.message;
  $('error').hidden=false;
}
function clearJobs() {
  generation++;
  jobs=[];
  $('batch').replaceChildren();
  $('csv').disabled=$('print').disabled=$('html').disabled=true;
  $('scope').textContent='JSON 仅导出当前版本，其余格式包含全部版本';
  reset();
}
function showJobs(results) {
  jobs=results;
  $('csv').disabled=$('print').disabled=$('html').disabled=false;
  $('scope').textContent='JSON 仅导出当前版本，其余格式包含全部 '+jobs.length+' 个版本';
  openJob(Math.max(0,jobs.findIndex(j=>j.report.ok)));
}
function checkPair(rooms,labels) {
  return JSON.parse(preview_json(rooms,labels));
}
for (const input of inputs) input.onchange=()=>{
  clearJobs();
  const drawing=input===$('drawing');
  input.nextElementSibling.textContent=input.files.length>1 ? input.files.length+(drawing?' 份 DXF 文件':' 份标注表') :
    input.files[0]?.name || (drawing?'选择 DXF 文件（可多选）':input===$('rooms')?'选择轮廓表':'选择标注表（可多选）');
  $('list').textContent='确认输入文件后，选择“开始核对”。';
};
const decode=async file=>new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
$('run').onclick=async()=>{
  clearJobs();
  const current=generation;
  try {
    if (useDXF) {
      const files=Array.from($('drawing').files);
      if(!files.length) throw new Error('请至少选择一份 DXF 图纸。');
      const results=[],settings=config();
      for (const file of files) {
        if (current!==generation) return;
        $('list').textContent='正在核对 '+(results.length+1)+' / '+files.length;
        let data;
        try {
          const text=await decode(file);
          if(current!==generation) return;
          data=JSON.parse(dxf_json(text,...settings,true));
        } catch(err) { data={ok:false,error:err.message}; }
        results.push({rooms:file.name,labels:file.name,report:data});
      }
      if(current===generation) showJobs(results);
      return;
    }
    const room=$('rooms').files[0], files=Array.from($('labels').files);
    if (!room || !files.length) throw new Error('请选择一份轮廓表和至少一份标注表。');
    const rooms=await decode(room);
    const results=[];
    let outlines;
    for (const file of files) {
      if(current!==generation) return;
      $('list').textContent='正在核对 '+(results.length+1)+' / '+files.length;
      let data;
      try {
        const input=await decode(file);
        if(current!==generation) return;
        data=checkPair(rooms,input);
        if(data.ok) {
          outlines??=data.outlines;
          data.outlines=outlines;
        }
      } catch(err) { data={ok:false,error:err.message}; }
      results.push({rooms:room.name,labels:file.name,report:data});
    }
    if(current===generation) showJobs(results);
  } catch(err) { if(current===generation) showError(err); }
};
$('demo').onclick=()=>{
  for (const input of inputs) {input.value='';input.onchange();}
  const n=$('cases').selectedIndex;
  setMode(n===4);
  if(n===4) {
    layerNames.forEach((id,i)=>$(id).value=defaults[i]);
    $('unit').value='auto';
    layerHint();
    return showJobs(drawings.map((text,i)=>{
      const name=i?'修正后 · after.dxf':'修正前 · before.dxf';
      return {rooms:name,labels:name,report:JSON.parse(dxf_json(text,...defaults,'auto',true))};
    }));
  }
  const [rooms,...versions]=n?cases[n-1]:demo;
  showJobs(versions.map((labels,i)=>({
    rooms:n?'rooms.csv':'vertices.csv',
    labels:n?(i?'修正后 · after.csv':'修正前 · before.csv'):'内置示例 · 两层平面图',
    report:checkPair(rooms,labels)
  })));
};
function search() {
  filterRows();
  if (selected && !matches.includes(selected)) {
    selected=null;
    $('record').value='';
    trace('');
  }
  $('list').scrollTop=0;
  render();
}
$('focus').onclick=()=>{ focused=!focused; draw(); };
$('issues').onchange=search;
$('search').oninput=search;
$('prev').onclick=()=>{ if(page>0) page--; render(); $('list').scrollTop=0; };
$('next').onclick=()=>{ if(!$('next').disabled) page++; render(); $('list').scrollTop=0; };
function download(name,contents,type) {
  const a=node('a','');
  a.href=URL.createObjectURL(new Blob([contents],{type}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('save').onclick=()=>{
  if (!report) return;
  const {outlines,...data}=report;
  download('layercheck.json',JSON.stringify(data,null,2),'application/json');
};
$('csv').onclick=()=>{
  if (jobs.length) download('layercheck-review.csv',reviewCSV(jobs),'text/csv;charset=utf-8');
};
$('html').onclick=()=>{
  if(jobs.length) download('LayerCheck-report.html',reportHTML(jobs),'text/html;charset=utf-8');
};
function preparePrint() {
  if(!jobs.length) return;
  $('paperArea').innerHTML='<style>'+paperCSS+'</style>'+reportBody(jobs);
  document.body.classList.add('report-ready');
}
if (typeof window!=='undefined') {
  window.addEventListener('beforeprint',preparePrint);
  window.addEventListener('afterprint',()=>{
    document.body.classList.remove('report-ready');
    $('paperArea').replaceChildren();
  });
  $('print').onclick=()=>{ if(jobs.length) window.print(); };
}
$('demo').onclick();
