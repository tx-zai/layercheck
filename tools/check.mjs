import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { audit_json,preview_json,dxf_json } from '../_build/js/release/build/bridge/bridge.js';
import { reviewCSV } from '../viewer/report.js';
import { reportHTML } from '../viewer/print.js';

const args=process.argv.slice(2);
const usage=[
  'Usage: node tools/check.mjs [--csv | --html] [--batch] rooms.csv labels.csv [rooms2.csv labels2.csv ...]',
  '       node tools/check.mjs --dxf [--csv | --html] [--batch] [--unit auto|mm|cm|m]',
  '         [--layers ROOMS ROOM_IDS LABELS] drawing.dxf [drawing2.dxf ...]'
].join('\n');
const read = path => new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
const flags=new Set();
let unit='auto', layers=['ROOMS','ROOM_IDS','LABELS'];
while (['--csv','--batch','--dxf','--unit','--layers','--html'].includes(args[0])) {
  const f=args.shift();
  flags.add(f);
  if (f==='--unit') unit=args.shift();
  if (f==='--layers') layers=args.splice(0,3);
}
const batch=flags.has('--batch'), dxf=flags.has('--dxf'), html=flags.has('--html');
const step=dxf?1:2;
function check(rooms,labels) {
  try {
    if(dxf) return JSON.parse(dxf_json(read(rooms),...layers,unit,html));
    return JSON.parse((html?preview_json:audit_json)(read(rooms),read(labels)));
  } catch (error) {
    return {ok:false,error:error.message};
  }
}
if (args.length===1 && args[0]==='--help') {
  console.log(usage);
} else if (!args.length || args.length%step || (!batch && args.length!==step) ||
           args[0].startsWith('--') || (html && flags.has('--csv')) ||
           (!dxf && (flags.has('--unit') || flags.has('--layers'))) ||
           !['auto','mm','cm','m'].includes(unit) || layers.length!==3) {
  console.error(usage);
  process.exitCode=2;
} else {
  const jobs=[];
  let exit=0;
  const totals={files:args.length/step,failed:0,review_count:0,unclaimed:0,possible_swaps:0};
  for (let i=0;i<args.length;i+=step) {
    const report=check(args[i],args[i+1]);
    jobs.push({rooms:basename(args[i]),labels:basename(args[i+step-1]),report});
    if (!report.ok) {
      totals.failed++;
      exit=2;
      continue;
    }
    totals.review_count+=report.review_count;
    totals.unclaimed+=report.unclaimed.length;
    totals.possible_swaps+=report.possible_swaps.length;
    if (report.review_count || report.unclaimed.length) exit=Math.max(exit,1);
  }
  if (!batch && exit===2) console.error('LayerCheck: '+jobs[0].report.error);
  else if (flags.has('--csv')) process.stdout.write(reviewCSV(jobs));
  else if (html) process.stdout.write(reportHTML(jobs));
  else console.log(JSON.stringify(batch?{totals,jobs}:jobs[0].report,null,2));
  process.exitCode=exit;
}
