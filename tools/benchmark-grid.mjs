import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Optional bridges in order: previous release, then original release.
// No arguments still exercises just the working tree, including in CI.
export function modules(args) {
  if (args.length>2) throw Error('Expected [previous.mjs [original.mjs]]');
  const paths=[new URL('../_build/js/release/build/bridge/bridge.js',import.meta.url).href,
    ...args.map(file=>pathToFileURL(file).href)];
  if (new Set(paths).size!==paths.length) throw Error('Provide distinct modules for comparison');
  return paths;
}

export function makeGrid(n) {
  const rooms=['sheet,room,x1_mm,y1_mm,x2_mm,y2_mm'];
  const labels=['label_id,sheet,claimed_room,x_mm,y_mm'];
  for (let i=0;i<n*n;i++) {
    const x=(i%n)*4000,y=Math.floor(i/n)*3000;
    rooms.push(['F1',i,x,y,x+4000,y+3000].join(','));
    const claim=i%10===1?i-1:i;
    labels.push(['L'+i,'F1',claim,x+(i%10?2000:0),y+1500].join(','));
  }
  return [rooms.join('\n'),labels.join('\n')];
}

// Cycle the order so each participant runs first, middle and last equally
// often in a three-way measurement. No runs overlap.
export function order(count,round) {
  return Array.from({length:count},(_,i)=>(round+i)%count);
}

export function validate(report,n) {
  const {ok,decisions,review_count}=JSON.parse(report);
  assert.ok(ok);
  assert.equal(decisions.length,n*n);
  assert.equal(review_count,n*n/5);
}

export function summary(times) {
  const round=t=>+t.toFixed(6);
  const medians=times.map(row=>{
    const values=[...row].sort((a,b)=>a-b);
    return (values[Math.floor((row.length-1)/2)]+values[Math.floor(row.length/2)])/2;
  });
  const [currentMs,baselineMs,originalMs]=medians.map(round);
  const compare=t=>t===undefined?undefined:round(t/medians[0]);
  return {currentMs,baselineMs,originalMs,speedup:compare(medians[1]),originalSpeedup:compare(medians[2]),
    roundsMs:Object.fromEntries(times.map((row,i)=>[['current','baseline','original'][i],row.map(round)]))};
}
