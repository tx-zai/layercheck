import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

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
