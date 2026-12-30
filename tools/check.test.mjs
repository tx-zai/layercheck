import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { reviewCSV } from '../viewer/report.js';

const run = (...args) => spawnSync(process.execPath, ['tools/check.mjs', ...args], {encoding:'utf8'});

for (const [folder,expected] of [
  ['swap',['misplaced','misplaced']],
  ['wall',['boundary','matched']],
  ['notch',['matched','outside']]
]) {
  test(folder+' reproduces the reported defect and passes after correction', () => {
    const root = 'examples/'+folder+'/';
    const evaluate = (name,code) => {
      const result = run(root+'rooms.csv',root+name+'.csv');
      assert.equal(result.status,code,result.stderr);
      const report = JSON.parse(result.stdout);
      assert.deepEqual(report.decisions.map(d=>d.source_record),[2,3]);
      assert.deepEqual(report.unclaimed,[]);
      return report;
    };
    const before=evaluate('before',1);
    assert.deepEqual(before.decisions.map(d=>d.status),expected);
    assert.equal(before.review_count,folder==='swap'?2:1);
    assert.equal(before.possible_swaps.length,folder==='swap'?1:0);
    if (folder==='wall') assert.deepEqual(before.decisions[0].candidates,['001','002']);
    if (folder==='notch') assert.deepEqual(before.decisions.map(d=>d.sheet),['F1','F2']);
    const after=evaluate('after',0);
    assert.equal(after.review_count,0);
    assert.deepEqual(after.possible_swaps,[]);
    assert.deepEqual(after.decisions.map(d=>d.status),['matched','matched']);
  });
}

test('both room formats agree with the manual five-row fixture', () => {
  const golden = readFileSync('examples/expected.csv','utf8').trimEnd().split(/\r?\n/).slice(1);
  for (const input of ['rooms','vertices']) {
    const result = run('examples/'+input+'.csv','examples/labels.csv');
    assert.equal(result.status,1, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.review_count,4);
    assert.deepEqual(report.unclaimed,[]);
    assert.deepEqual(report.decisions.map(d=>d.source_record),[2,3,4,5,6]);
    assert.deepEqual(report.room_sources,[
      {sheet:'F1',room:'001',source_records:input==='rooms'?[2]:[2,4,6,8]},
      {sheet:'F1',room:'002',source_records:input==='rooms'?[3]:[3,5,7,9]},
      {sheet:'F2',room:'001',source_records:input==='rooms'?[4]:[10,11,12,13,14,15]}
    ]);
    assert.deepEqual(report.possible_swaps,[{sheet:"F1",first_label:"L1",second_label:"L2"}]);
    assert.deepEqual(report.decisions.map(d =>
      [d.label_id, d.status, d.candidates.join('|')].join(',')), golden);
  }
});

test('return 0 on complete coverage and 1 when labels are missing', t => {
  const dir = mkdtempSync(join(tmpdir(),'layercheck-'));
  t.after(() => rmSync(dir, {force:true,recursive:true}));
  const path = join(dir,'points.csv');
  const header = 'label_id,sheet,claimed_room,x_mm,y_mm\n';
  writeFileSync(path,header);
  const empty = run('examples/rooms.csv', path);
  assert.equal(empty.status,1);
  assert.equal(JSON.parse(empty.stdout).unclaimed.length,3);
  assert.deepEqual(JSON.parse(empty.stdout).room_sources.map(r=>r.source_records),[[2],[3],[4]]);
  writeFileSync(path,header+'a,F1,001,1,1\nb,F1,002,6000,1\nc,F2,001,1,1');
  assert.equal(run('examples/rooms.csv',path).status,0);
});

test('quoted newlines count once, including repeated claims and unknown rooms', t => {
  const dir = mkdtempSync(join(tmpdir(),'layercheck-records-'));
  t.after(() => rmSync(dir, {force:true,recursive:true}));
  const path = join(dir,'points.csv');
  const header = '\uFEFFlabel_id,sheet,claimed_room,x_mm,y_mm\r\n';
  writeFileSync(path,header+'"L\r\n1",F1,001,1,1\r\nB,F1,001,4000,3\r\nC,F2,404,1,2');
  const result = run('examples/rooms.csv',path);
  assert.equal(result.status,1);
  const {decisions} = JSON.parse(result.stdout);
  assert.deepEqual(decisions.map(d=>[d.source_record,d.label_id,d.claim_count,d.known_room]),[
    [2,'L\r\n1',2,true],[3,'B',2,true],[4,'C',1,false]
  ]);
});

test('duplicate diagnostics cite both logical records and identify the input file', t => {
  const dir = mkdtempSync(join(tmpdir(),'layercheck-duplicates-'));
  t.after(() => rmSync(dir, {force:true,recursive:true}));
  const path = join(dir,'patch.csv');
  const data = [
    ['labels','label_id,sheet,claimed_room,x_mm,y_mm\n"a\nb",F1,001,1,1\nb,F2,001,1,1\n"a\nb",F1,002,2,2'],
    ['rooms','sheet,room,x1_mm,y1_mm,x2_mm,y2_mm\nF1,001,0,0,5,5\nF2,001,0,0,5,5\nF1,001,1,1,6,6']
  ];
  for (const [name,csv] of data) {
    writeFileSync(path,csv);
    const result = name==='labels' ? run('examples/rooms.csv',path) : run(path,'examples/labels.csv');
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
    assert.ok(result.stderr.includes(name+': record 4:'),result.stderr);
    assert.match(result.stderr,/first at record 2/);
  }
});

test('batch reports preserve order and isolate a failed file from the next pair', () => {
  const room='examples/swap/rooms.csv';
  const paths=[room,'examples/swap/before.csv',room,'examples/rooms.csv',room,'examples/swap/after.csv'];
  const result=run('--batch',...paths);
  assert.equal(result.status,2);
  const {totals,jobs}=JSON.parse(result.stdout);
  assert.deepEqual(totals,{files:3,failed:1,review_count:2,unclaimed:0,possible_swaps:1});
  assert.deepEqual(jobs.map(j=>j.report.ok),[true,false,true]);
  assert.equal(jobs[2].report.review_count,0);
  const csv=run('--batch','--csv',...paths);
  assert.equal(csv.status,2);
  assert.equal(csv.stdout,reviewCSV(jobs));
  assert.ok(csv.stdout.startsWith('\uFEFF'));
  assert.match(csv.stdout,/2,"rooms.csv","rooms.csv","失败"/);
  assert.match(csv.stdout,/3,"rooms.csv","after.csv","汇总"/);
  assert.match(csv.stdout,/"\[\[3\]\]","B"/);
  assert.equal(run('--batch',...paths.slice(0,2)).status,1);
  assert.equal(run('--batch',...paths.slice(-2)).status,0);
  assert.equal(run('--batch',...paths.slice(1)).stdout,'');
});

test('review CSV keeps missing rooms, escapes quotes and neutralizes formula prefixes', t => {
  const dir=mkdtempSync(join(tmpdir(),'lc-review-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'=unsafe.csv');
  writeFileSync(file,'label_id,sheet,claimed_room,x_mm,y_mm\n"  =A1,""label""",F1,009,-1,2\n');
  const report=run('--csv','examples/vertices.csv',file);
  assert.equal(report.status,1);
  assert.ok(report.stdout.includes("\"'=unsafe.csv\""));
  assert.ok(report.stdout.includes("\"'  =A1,\"\"label\"\"\""));
  assert.ok(report.stdout.includes('"009",-1,2'));
  assert.equal((report.stdout.match(/"缺标"/g) ?? []).length,3);
  assert.ok(report.stdout.includes('"3 5 7 9"'));
  assert.ok(report.stdout.trim().split('\r\n').every(row=>
    row.match(/(?:"(?:[^"]|"")*"|-?\d+)(?=,|$)/g).length===18));
  assert.equal(run('--csv',file,'examples/labels.csv').stdout,'');
});

test('bad data and missing files fail without a partial report', () => {
  for (const args of [[], ['examples/labels.csv','examples/rooms.csv'], ['missing.csv','bad.csv']]) {
    const result = run(...args);
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
    assert.ok(result.stderr);
  }
});

const dxfBefore='examples/dxf/before.dxf',dxfAfter='examples/dxf/after.dxf';
test('real text DXF pair resolves source lines, duplicate floor numbers and a missing room',()=>{
  const before=run('--dxf',dxfBefore);
  assert.equal(before.status,1,before.stderr);
  const r=JSON.parse(before.stdout);
  assert.equal(r.review_count,4);
  assert.equal(r.possible_swaps.length,1);
  assert.deepEqual(r.unclaimed,[{sheet:'F1',room:'004'}]);
  assert.deepEqual(r.decisions.map(d=>d.status),['misplaced','misplaced','boundary','outside','matched']);
  assert.equal(r.dxf.ignored_entities,2);
  assert.equal(r.dxf.drawing_unit,'mm');
  assert.equal(r.outlines,undefined);
  const lines=readFileSync(dxfBefore,'utf8').split(/\r?\n/);
  for(const d of r.decisions) assert.match(lines[d.source_record],/^(M?TEXT)$/);
  for(const room of r.room_sources) {
    assert.equal(lines[room.source_records[0]],'LWPOLYLINE');
    assert.equal(lines[r.dxf.reference_lines[room.source_records[0]]],'TEXT');
  }
  const after=run('--dxf',dxfAfter);
  assert.equal(after.status,0,after.stderr);
  assert.equal(JSON.parse(after.stdout).decisions.length,6);
});

test('a late DXF error discards the entire audit and leaves the next file intact',t=>{
  const dir=mkdtempSync(join(tmpdir(),'lc-dxf-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'after-eof.dxf');
  const lines=readFileSync(dxfAfter,'utf8').trimEnd().split(/\r?\n/);
  const error='DXF line '+(lines.length+1)+': unexpected content after EOF';
  writeFileSync(path,[...lines,'0','EOF',''].join('\r\n'));
  const single=run('--dxf',path);
  assert.equal(single.status,2);
  assert.equal(single.stdout,'');
  assert.equal(single.stderr.trim(),'LayerCheck: '+error);
  const batch=run('--dxf','--batch',path,dxfAfter);
  assert.equal(batch.status,2);
  const {jobs,totals}=JSON.parse(batch.stdout);
  assert.deepEqual(jobs[0].report,{ok:false,error});
  assert.equal(jobs[1].report.ok,true);
  assert.equal(jobs[1].report.decisions.length,6);
  assert.deepEqual(totals,{files:2,failed:1,review_count:0,unclaimed:0,possible_swaps:0});
});

test('DXF batch isolates unsupported inputs and preserves source units in CSV and JSON',()=>{
  const args=['--batch','--dxf',dxfBefore,'examples/labels.csv',dxfAfter];
  const mixed=run(...args);
  assert.equal(mixed.status,2);
  const {totals,jobs}=JSON.parse(mixed.stdout);
  assert.deepEqual(totals,{files:3,failed:1,review_count:4,unclaimed:1,possible_swaps:1});
  assert.deepEqual(jobs.map(j=>j.report.ok),[true,false,true]);
  const csv=run('--csv',...args);
  assert.equal(csv.stdout,reviewCSV(jobs));
  assert.match(csv.stdout,/标注实体行号/);
  assert.match(csv.stdout,/缺标"/);
  assert.match(csv.stdout,/失败"/);
  assert.equal(run('--dxf','--unit','m',dxfBefore).status,2);
  assert.equal(run('--dxf','--html','--csv',dxfAfter).status,2);
});

test('custom DXF layers and explicit units work without editing project defaults',t=>{
  const dir=mkdtempSync(join(tmpdir(),'lc-layers-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'另存.dxf');
  const src=readFileSync(dxfAfter,'utf8').replaceAll('ROOMS$','墙$')
    .replaceAll('LABELS$','标注$').replaceAll('ROOM_IDS$','基准$')
    .replace(/(\$INSUNITS\s+70\s+)4\b/,'$10');
  writeFileSync(path,src);
  const args=['--dxf','--layers','墙','基准','标注',path];
  assert.match(run(...args).stderr,/missing units/);
  const valid=run('--unit','mm',...args);
  assert.equal(valid.status,0,valid.stderr);
  assert.deepEqual(JSON.parse(valid.stdout).dxf.layers,['墙','基准','标注']);
});

test('print export has no scripts, includes all floors and distinguishes a failed version',()=>{
  const out=run('--dxf','--batch','--html',dxfBefore,'examples/rooms.csv',dxfAfter);
  assert.equal(out.status,2);
  assert.equal(out.stdout.match(/<article>/g).length,3);
  assert.equal(out.stdout.match(/<svg /g).length,4);
  for(const text of ['缺标，无文字声明该房号','与 3A 疑似互换','文件核对失败','核对通过','DXF 实体起始行'])
    assert.ok(out.stdout.includes(text),text);
  assert.doesNotMatch(out.stdout,/<script|https?:\/\/(?!www.w3.org)/);
  assert.match(out.stdout,/break-before:page/);
});

test('CSV and error text in HTML cannot introduce markup or active links',t=>{
  const dir=mkdtempSync(join(tmpdir(),'lc-escape-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'data.csv');
  writeFileSync(path,'label_id,sheet,claimed_room,x_mm,y_mm\n</td><script>bad()</script>,F1,<img src=x>,4,5\n');
  const out=run('--html','examples/rooms.csv',path);
  assert.equal(out.status,1);
  assert.doesNotMatch(out.stdout,/<script|<img|<iframe/);
  assert.match(out.stdout,/&lt;script&gt;/);
  assert.match(out.stdout,/&lt;img src=x&gt;/);
  assert.match(out.stdout,/CSV 逻辑记录号/);
  assert.equal(run('--html','missing.csv','bad.csv').stdout,'');
});
