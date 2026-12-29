// End-to-end CSV -> JSON, including validation, index construction and serialization.
// Optional argument: a separately compiled bridge.mjs for a paired comparison.
import { audit_json } from '../_build/js/release/build/bridge/bridge.js';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { cpus } from 'node:os';
import assert from 'node:assert/strict';

const baseline = process.argv[2] && (await import(pathToFileURL(process.argv[2]))).audit_json;
const samples = 11;
function makeGrid(n) {
  const rooms = ['sheet,room,x1_mm,y1_mm,x2_mm,y2_mm'];
  const labels = ['label_id,sheet,claimed_room,x_mm,y_mm'];
  for (let i = 0; i < n*n; i++) {
    const x = (i%n)*4000, y = Math.floor(i/n)*3000;
    rooms.push(['F1',i,x,y,x+4000,y+3000].join(','));
    // One shared wall or outer edge per ten points, plus incorrect claims.
    const claim = i%10 === 1 ? i-1 : i;
    labels.push(['L'+i,'F1',claim,x+(i%10 ? 2000 : 0),y+1500].join(','));
  }
  return [rooms.join('\n'),labels.join('\n')];
}
const median = a => +a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(2);
console.log(JSON.stringify({node:process.version,cpu:cpus()[0]?.model,samples}));
for (const n of [10,50,100]) {
  const pair = makeGrid(n);
  const first = fn => {
    const start=performance.now(), result=fn(...pair);
    return [result,+(performance.now()-start).toFixed(3)];
  };
  const [expected, firstMs] = first(audit_json);
  const [ref, baselineFirstMs] = baseline ? first(baseline) : [];
  const {ok,decisions,review_count} = JSON.parse(expected);
  assert.ok(ok);
  assert.equal(decisions.length,n*n);
  assert.equal(review_count,n*n/5);
  if (baseline && ref!==expected) throw Error('baseline mismatch, side '+n);
  // Separate the first invocation from steady state. Accumulate short calls
  // within a round so a single timer sample is meaningful on small plans.
  const repeats = n===10 ? 30 : 1;
  for(let i=0;i<(n===10?50:2);i++) {
    assert.equal(audit_json(...pair),expected);
    if(baseline) assert.equal(baseline(...pair),expected);
  }
  const timings = {current:[], baseline:[]};
  function measure(key,fn) {
    let elapsed=0;
    for(let k=0;k<repeats;k++) {
      const t=performance.now();
      const out=fn(...pair);
      elapsed+=performance.now()-t;
      if (out!==expected) throw Error('different output for '+key);
    }
    timings[key].push(elapsed/repeats);
  }
  for (let i=0;i<samples;i++) {
    if (baseline && i%2===0) measure('baseline',baseline);
    measure('current',audit_json);
    if (baseline && i%2===1) measure('baseline',baseline);
  }
  const currentMs=median(timings.current);
  const baselineMs=baseline ? median(timings.baseline) : undefined;
  console.log(JSON.stringify({rooms:n*n,labels:n*n,review_count,repeats,firstMs,baselineFirstMs,currentMs,baselineMs,
    speedup:baselineMs && +(baselineMs/currentMs).toFixed(2)}));
}
