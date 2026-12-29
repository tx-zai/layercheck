// One first call per fresh process. Exclude startup, module import and CSV generation.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { makeGrid, modules, order, summary, validate } from './benchmark-grid.mjs';

if(process.argv[2]==='--child'){
  const {audit_json}=await import(process.argv[3]);
  const [a,b]=makeGrid(10);
  const start=performance.now();
  const report=audit_json(a,b);
  const ms=performance.now()-start;
  console.log(JSON.stringify({ms,report}));
}else{
  const paths=modules(process.argv.slice(2));
  const samples=15, times=paths.map(()=>[]);
  let expected;
  for(let i=0;i<samples;i++){
    for(const k of order(paths.length,i)){
      const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--child',paths[k]],{encoding:'utf8'});
      if(child.status!==0) throw child.error??Error(child.stderr);
      const {ms,report}=JSON.parse(child.stdout);
      expected??=report;
      if(report!==expected) throw Error('First-call JSON mismatch for engine '+k);
      validate(report,10);
      times[k].push(ms);
    }
  }
  console.log(JSON.stringify({node:process.version,samples,rooms:100,...summary(times)}));
}
