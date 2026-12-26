import { preview_json } from '/*MODULE*/';
const demo = /*DEMO*/;
const cases = /*CASES*/;
/*REPORT*/
const $ = name => document.getElementById(name);
const statuses = {
  matched: ['相符','#08766c'], misplaced:['错位','#c04d23'],
  boundary:['边界','#996308'], overlap:['重叠','#996308'], outside:['外部','#76509d']
};
const inputs = [$('rooms'),$('labels')];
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
  return id + (numbers ? '（轮廓表 #' + numbers.join('、#') + '）' : '（无对应轮廓）');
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
  trace('标注表 #'+d.source_record+' · '+sheet+' / '+d.label_id+' · 标注 '+d.claimed_room+
    ' → '+(d.candidates.join(' / ') || '无候选')+'　'+rooms.map(id=>roomSource(sheet,id)).join('　'));
}
$('lookup').onsubmit=event=>{
  event.preventDefault();
  if (!report) return;
  const n=$('record').valueAsNumber;
  const labels=$('table').value==='labels';
  const records=labels?labelRecords:roomRecords;
  if (!records.has(n)) {
    trace(records.size ? '请输入 2 至 '+(records.size+1)+' 之间的整数记录号。' : '该表只有表头，没有数据记录。',true);
    return;
  }
  if (labels) {
    const d=records.get(n);
    return reveal(d);
  } else {
    selected=null;
    selectedRoom=records.get(n);
    sheet=selectedRoom.sheet;
    trace('轮廓表 #'+n+' · '+sheet+' / '+roomSource(sheet,selectedRoom.room));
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
  const activeRooms=rooms.filter(r=>targets.has(r.id));
  $('focus').disabled=!activeRooms.length;
  focused=focused && activeRooms.length>0;
  $('focus').textContent=focused?'显示全层':'聚焦选中';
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
    shape('polygon',{points:coords.join(' '),fill:active?'#b9dfd9':'#dfebe9',
      'fill-opacity':.7,stroke:claimed?'#c04d23':'#436669','stroke-width':active||claimed?2:1,
      'stroke-dasharray':claimed?'6 3':'none'});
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
    const detail = node('div','标注 '+d.claimed_room+' → '+(d.candidates.join(' / ')||'无'));
    const notes=[];
    if (!d.known_room) notes.push('房号不存在');
    if (d.claim_count>1) notes.push('同号 '+d.claim_count+' 条');
    detail.append(node('small',notes.join(' · ') || [d.x_mm,d.y_mm].join(', ')+' mm'));
    const [label,color] = statuses[d.status];
    const tag = node('span',label,'tag');
    tag.style.color=color;
    btn.append(heading,detail,tag);
    btn.onclick = () => { selectLabel(d); render(); };
    $('list').append(btn);
  }
  if (!$('list').children.length) $('list').textContent='当前条件下没有标注。';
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
  $('focus').textContent='聚焦选中';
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
    b.append(node('small',r.ok?'待复查 '+r.review_count+'　缺标 '+r.unclaimed.length+'　互换 '+r.possible_swaps.length:'文件核对失败'));
    b.setAttribute('aria-pressed',i===index);
    b.onclick=()=>openJob(i);
    $('batch').append(b);
  });
  const {report:data,labels:source}=jobs[index];
  if (!data.ok) return showError(new Error(data.error));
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
  const src=node('span',source); src.id='source'; $('stats').append(src);
  const msgs=data.possible_swaps.map(s=>s.sheet+' · '+s.first_label+' 和 '+s.second_label+' 可能互换，请核对原图');
  if (data.unclaimed.length) msgs.push('缺标房间　'+data.unclaimed.map(r=>r.sheet+' / '+roomSource(r.sheet,r.room)).join('、'));
  $('info').textContent=msgs.join('。 ');
  $('info').hidden=!msgs.length;
  render();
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
  $('csv').disabled=true;
  reset();
}
function showJobs(results) {
  jobs=results;
  $('csv').disabled=false;
  openJob(Math.max(0,jobs.findIndex(j=>j.report.ok)));
}
function checkPair(rooms,labels) {
  return JSON.parse(preview_json(rooms,labels));
}
for (const input of inputs) input.onchange=()=>{
  clearJobs();
  input.nextElementSibling.textContent=input.files.length>1 ? input.files.length+' 份标注表' :
    input.files[0]?.name || (input===$('rooms')?'选择房间轮廓':'选择文字标注（可多选）');
  $('list').textContent='请选好两份 CSV 后点击“开始核对”。';
};
const decode=async file=>new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
$('run').onclick=async()=>{
  clearJobs();
  const current=generation;
  try {
    const room=$('rooms').files[0], files=Array.from($('labels').files);
    if (!room || !files.length) throw new Error('请先选择轮廓和标注两个 CSV 文件。');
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
  const [rooms,...versions]=n?cases[n-1]:demo;
  showJobs(versions.map((labels,i)=>({
    rooms:n?'rooms.csv':'vertices.csv',
    labels:n?(i?'修正后 · after.csv':'修正前 · before.csv'):'自制示例 · 两层平面图',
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
$('demo').onclick();
