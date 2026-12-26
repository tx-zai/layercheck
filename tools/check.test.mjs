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
