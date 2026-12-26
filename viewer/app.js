import { preview_json } from '/*MODULE*/';
const demo = /*DEMO*/;
const $ = name => document.getElementById(name);
const statuses = {
  matched: ['相符','#08766c'], misplaced:['错位','#c04d23'],
  boundary:['边界','#996308'], overlap:['重叠','#996308'], outside:['外部','#76509d']
};
const inputs = [$('rooms'),$('labels')];
let report, sheet, selected, selectedRoom, generation = 0;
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
    if (!needsReview(d)) $('issues').checked=false;
    selectLabel(d);
  } else {
    selected=null;
    selectedRoom=records.get(n);
    sheet=selectedRoom.sheet;
    trace('轮廓表 #'+n+' · '+sheet+' / '+roomSource(sheet,selectedRoom.room));
  }
  render();
  const row=$('list').querySelector('.selected');
  if (row) $('list').scrollTop=row.offsetTop-$('list').offsetTop;
};
function needsReview(d) {
  return d.status!=='matched' || !d.known_room || d.claim_count>1;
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
  rooms.forEach(r=>r.vertices.forEach(include));
  points.forEach(p=>include([p.x_mm,p.y_mm]));
  const scale = Math.min(510/Math.max(1,maxX-minX),240/Math.max(1,maxY-minY));
  const xy = ([x,y]) => [310+(x-(maxX+minX)/2)*scale,165-(y-(maxY+minY)/2)*scale];
  for (const room of rooms) {
    const coords = room.vertices.map(xy);
    const active = selectedRoom?.room===room.id || selected?.candidates.includes(room.id);
    shape('polygon',{points:coords.join(' '),fill:active?'#b9dfd9':'#dfebe9',
      'fill-opacity':.7,stroke:'#436669','stroke-width':2});
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    coords.forEach(([x,y])=>{l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y)});
    shape('text',{x:(l+r)/2,y:t+(b-t)*.24,fill:'#36565c','font-size':18,'text-anchor':'middle'},room.id);
  }
  for (const d of points) {
    const [cx,cy] = xy([d.x_mm,d.y_mm]);
    const fill = statuses[d.status][1];
    if (d===selected) shape('circle',{cx,cy,r:14,fill:'none',stroke:fill,'stroke-width':2});
    shape('circle',{cx,cy,r:8,fill,stroke:'white','stroke-width':2});
    shape('text',{x:cx,y:cy+34,'text-anchor':'middle','font-weight':650,'font-size':16,fill},d.label_id);
  }
}
function render() {
  if (!report) return;
  const floors = new Set([...report.outlines,...report.decisions].map(x=>x.sheet));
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
  for (const d of report.decisions) {
    if ($('issues').checked && !needsReview(d)) continue;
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
  $('error').hidden=$('info').hidden=true;
  for(const part of ['plan','floors','stats','list']) $(part).replaceChildren();
}
function load(pair,source) {
  reset();
  const data = JSON.parse(preview_json(...pair));
  if (!data.ok) throw new Error(data.error);
  report=data;
  indexSources(data);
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
for (const input of inputs) input.onchange=()=>{
  generation++;
  reset();
  input.nextElementSibling.textContent=input.files[0]?.name || (input===$('rooms')?'选择房间轮廓':'选择文字标注');
  $('list').textContent='请选好两份 CSV 后点击“开始核对”。';
};
$('run').onclick=async()=>{
  const current=++generation;
  try {
    const files=inputs.map(el=>el.files[0]);
    if (!files.every(Boolean)) throw new Error('请先选择轮廓和标注两个 CSV 文件。');
    const pair = await Promise.all(files.map(async file=>new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())));
    if(current===generation) load(pair,'本地文件');
  } catch(err) { if(current===generation) showError(err); }
};
$('demo').onclick=()=>{
  for (const input of inputs) {input.value='';input.onchange();}
  try {load(demo,'自制示例 · 两层平面图');} catch(err) {showError(err);}
};
$('issues').onchange=()=>{
  if ($('issues').checked && selected && !needsReview(selected)) {
    selected=null;
    $('record').value='';
    trace('');
  }
  render();
};
$('save').onclick=()=>{
  if (!report) return;
  const {outlines,...data}=report;
  const a=node('a','');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download='layercheck.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('demo').onclick();
