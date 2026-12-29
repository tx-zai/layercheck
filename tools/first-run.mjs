// One audit per fresh Node process. Exclude Node startup, module import and
// input generation from the timing. Check every complete report byte-for-byte.
import {spawnSync} from 'node:child_process';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';

const here=fileURLToPath(import.meta.url);
if(process.argv[2]==='--child'){
  const {audit_json}=await import(process.argv[3]);
  const rooms=['sheet,room,x1_mm,y1_mm,x2_mm,y2_mm'];
  const labels=['label_id,sheet,claimed_room,x_mm,y_mm'];
  for(let i=0;i<100;i++){
    const x=(i%10)*4000,y=Math.floor(i/10)*3000;
    rooms.push(['F1',i,x,y,x+4000,y+3000].join(','));
    labels.push(['L'+i,'F1',i%10===1?i-1:i,x+(i%10?2000:0),y+1500].join(','));
  }
  const a=rooms.join('\n'),b=labels.join('\n');
  const start=performance.now();
  const report=audit_json(a,b);
  const ms=performance.now()-start;
  console.log(JSON.stringify({ms,report}));
}else{
  const paths=[new URL('../_build/js/release/build/bridge/bridge.js',import.meta.url).href];
  if(process.argv[2]) paths.push(pathToFileURL(process.argv[2]).href);
  const samples=15, times=paths.map(()=>[]);
  let expected;
  for(let i=0;i<samples;i++){
    const order=i%2?[...paths.keys()].reverse():[...paths.keys()];
    for(const k of order){
      const child=spawnSync(process.execPath,[here,'--child',paths[k]],{encoding:'utf8'});
      assert.equal(child.status,0,child.stderr);
      const {ms,report}=JSON.parse(child.stdout);
      expected??=report;
      assert.equal(report,expected);
      assert.equal(JSON.parse(report).review_count,20);
      times[k].push(ms);
    }
  }
  const [currentMs,baselineMs]=times.map(t=>+t.sort((a,b)=>a-b)[Math.floor(samples/2)].toFixed(3));
  console.log(JSON.stringify({node:process.version,samples,rooms:100,currentMs,baselineMs}));
}
