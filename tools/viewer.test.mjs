import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { preview_json } from '../_build/js/release/build/bridge/bridge.js';

const page = readFileSync('_build/LayerCheck.html','utf8');
const controller = page.split('<script type="module">')[1].split('</script>')[0];

test('the standalone file bundles its only import and a syntactically valid controller', () => {
  assert.match(page,/MIT License/);
  assert.match(page,/Apache License/);
  assert.match(page,/International Digital Economy Academy/);
  assert.doesNotMatch(page,/<!--NOTICES-->/);
  assert.match(page,/connect-src 'none'/);
  assert.doesNotMatch(page,/<script[^>]*\bsrc=/i);
  const result = spawnSync(process.execPath, ['--input-type=module','--check'], {input:controller,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});

test('the embedded engine supplies drawable vertices and the same decisions as the CLI', async () => {
  const moduleURI = controller.match(/from '(data:text\/javascript;base64,[^']+)'/)[1];
  const {preview_json, audit_json} = await import(moduleURI);
  const pair = JSON.parse(controller.match(/const demo = (.+);/)[1]);
  const {outlines,...report} = JSON.parse(preview_json(...pair));
  assert.deepEqual(report,JSON.parse(audit_json(...pair)));
  assert.equal(report.review_count,4);
  assert.equal(report.decisions.find(d=>d.label_id==='L4').source_record,5);
  assert.deepEqual(report.room_sources.find(r=>r.source_records.includes(5)),
    {sheet:'F1',room:'002',source_records:[3,5,7,9]});
  assert.equal(outlines.find(r=>r.sheet==='F2').vertices.length,6);
  assert.equal(JSON.parse(preview_json('bad','bad')).ok,false);
});

// Minimal element adapter exercises the actual bundled event handlers in CI.
// Layout and native file dialogs remain browser responsibilities.
function offlinePage() {
  const downloads=[];
  const element = () => ({
    children:[],style:{},attrs:{},classList:{toggle(){}},value:'',files:[],selectedIndex:0,
    nextElementSibling:{},textContent:'',offsetTop:0,
    reset(){},click(){},append(...items){this.children.push(...items);},
    replaceChildren(){this.children=[]; this.textContent='';},
    querySelector(){return this.children.find(item=>item.className==='selected');},
    setAttribute(name,value){this.attrs[name]=value;}
  });
  const elements=Object.fromEntries([...page.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],element()]));
  const document={getElementById:id=>elements[id],createElement:element,createElementNS:element};
  const url={createObjectURL(blob){downloads.push(blob);return 'blob:test';},revokeObjectURL(){}};
  const run=new Function('document','preview_json','URL','setTimeout',controller.slice(controller.indexOf('const demo =')));
  run(document,preview_json,url,fn=>fn());
  return {...elements,downloads};
}

const file=(name,text)=>({name,arrayBuffer:async()=>new TextEncoder().encode(text).buffer});

test('all three comparison examples switch versions and export both reports', async () => {
  const ui=offlinePage();
  for (const n of [1,2,3]) {
    ui.cases.selectedIndex=n;
    ui.demo.onclick();
    assert.equal(ui.batch.children.length,2);
    assert.equal(ui.stats.children[1].children[0].textContent,n===1?2:1);
    ui.focus.onclick();
    assert.equal(ui.focus.textContent,'显示全层');
    ui.batch.children[1].onclick();
    assert.equal(ui.focus.textContent,'聚焦选中');
    assert.equal(ui.stats.children[1].children[0].textContent,0);
    ui.csv.onclick();
    const data=await ui.downloads.at(-1).text();
    assert.ok(data.includes('before.csv') && data.includes('after.csv'));
    assert.equal(data.match(/"待复查"/g).length,n===1?2:1);
  }
});

test('mixed uploads isolate errors and locate an off-page record through filters', async () => {
  const ui=offlinePage();
  const header='label_id,sheet,claimed_room,x_mm,y_mm\n';
  const many=Array.from({length:65},(_,i)=>['L'+i,'F1','001',i+1,1200].join(',')).join('\n');
  ui.rooms.files=[file('r.csv',readFileSync('examples/rooms.csv','utf8'))];
  ui.labels.files=[file('invalid.csv','broken'),file('65.csv',header+many)];
  await ui.run.onclick();
  assert.equal(ui.list.children.length,60);
  ui.next.onclick();
  assert.equal(ui.list.children.length,5);
  ui.search.value='l24';
  ui.search.oninput();
  assert.equal(ui.list.children.length,1);
  ui.table.value='labels';
  ui.record.valueAsNumber=66;
  ui.lookup.onsubmit({preventDefault(){}});
  assert.match(ui.trace.textContent,/#66 .*L64/);
  assert.equal(ui.list.children[4].className,'selected');
  assert.equal(ui.search.value,'');
  ui.plan.children.find(s=>s.attrs['data-point']===3).onclick();
  assert.match(ui.trace.textContent,/#3 .*L1 /);
  assert.equal(ui.list.children[1].className,'selected');
  ui.batch.children[0].onclick();
  assert.equal(ui.save.disabled,true);
  assert.equal(ui.list.children.length,0);
  assert.equal(ui.error.hidden,false);
  ui.csv.onclick();
  const text=await ui.downloads[0].text();
  assert.match(text,/invalid.csv","失败/);
  assert.match(text,/65.csv","汇总/);
  ui.labels.onchange();
  assert.equal(ui.csv.disabled,true);
  assert.equal(ui.batch.children.length,0);
});

test('late upload cannot replace a newly selected example', async () => {
  const ui=offlinePage();
  let finish;
  ui.rooms.files=[{name:'slow.csv',arrayBuffer:()=>new Promise(r=>{finish=r;})}];
  ui.labels.files=[file('invalid.csv','bad')];
  const pending=ui.run.onclick();
  ui.cases.selectedIndex=1;
  ui.demo.onclick();
  finish(new ArrayBuffer(0));
  await pending;
  assert.equal(ui.batch.children.length,2);
  assert.equal(ui.error.hidden,true);
  assert.equal(ui.stats.children[1].children[0].textContent,2);
});
