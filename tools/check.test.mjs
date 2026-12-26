import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const run = (...args) => spawnSync(process.execPath, ['tools/check.mjs', ...args], {encoding:'utf8'});

test('both room formats agree with the manual five-row fixture', () => {
  const golden = readFileSync('examples/expected.csv','utf8').trimEnd().split(/\r?\n/).slice(1);
  for (const input of ['rooms','vertices']) {
    const result = run('examples/'+input+'.csv','examples/labels.csv');
    assert.equal(result.status,1, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.review_count,4);
    assert.deepEqual(report.unclaimed,[]);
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
  writeFileSync(path,header+'a,F1,001,1,1\nb,F1,002,6000,1\nc,F2,001,1,1');
  assert.equal(run('examples/rooms.csv',path).status,0);
});

test('bad data and missing files fail without a partial report', () => {
  for (const args of [[], ['examples/labels.csv','examples/rooms.csv'], ['missing.csv','bad.csv']]) {
    const result = run(...args);
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
    assert.ok(result.stderr);
  }
});
