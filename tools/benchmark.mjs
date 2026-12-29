// Steady-state CSV -> JSON, including validation, index and serialization.
import { performance } from 'node:perf_hooks';
import { cpus } from 'node:os';
import { makeGrid, modules, order, summary, validate } from './benchmark-grid.mjs';

const engines=[];
for(const file of modules(process.argv.slice(2))) {
  const {audit_json}=await import(file);
  if(typeof audit_json!=='function') throw Error('Missing audit_json export');
  engines.push(audit_json);
}
const samples=12;
console.log(JSON.stringify({node:process.version,cpu:cpus()[0]?.model,samples}));
for (const n of [10,50,100]) {
  const pair=makeGrid(n);
  const expected=engines[0](...pair);
  validate(expected,n);
  function check(result,k) {
    if(result!==expected) throw Error('JSON mismatch, engine '+k+', side '+n);
  }
  for(let k=1;k<engines.length;k++) check(engines[k](...pair),k);
  const repeats=n===10?30:1;
  const warmup=n===10?50:2;
  const times=engines.map(()=>[]);
  for(let i=0;i<warmup;i++) {
    for(const k of order(engines.length,i)) check(engines[k](...pair),k);
  }
  for(let i=0;i<samples;i++) {
    for(const k of order(engines.length,i)) {
      let elapsed=0;
      const fn=engines[k];
      for(let j=0;j<repeats;j++) {
        const start=performance.now();
        const out=fn(...pair);
        elapsed+=performance.now()-start;
        check(out,k);
      }
      times[k].push(elapsed/repeats);
    }
  }
  console.log(JSON.stringify({rooms:n*n,labels:n*n,review_count:n*n/5,warmup,repeats,...summary(times)}));
}
