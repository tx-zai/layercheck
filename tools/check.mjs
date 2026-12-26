import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { audit_json } from '../_build/js/release/build/bridge/bridge.js';
import { reviewCSV } from '../viewer/report.js';

const args = process.argv.slice(2);
const usage = 'Usage: node tools/check.mjs [--csv] [--batch] rooms.csv labels.csv [rooms2.csv labels2.csv ...]';
const read = path => new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
const flags = new Set();
while (['--csv','--batch'].includes(args[0])) flags.add(args.shift());
const batch = flags.has('--batch');

function check(rooms, labels) {
  try {
    return JSON.parse(audit_json(read(rooms),read(labels)));
  } catch (error) {
    return {ok:false,error:error.message};
  }
}

if (args.length === 1 && args[0] === '--help') {
  console.log(usage);
} else if (!args.length || args.length%2 || (!batch && args.length!==2)) {
  console.error(usage);
  process.exitCode=2;
} else {
  const jobs=[];
  let exit=0;
  const totals={files:args.length/2,failed:0,review_count:0,unclaimed:0,possible_swaps:0};
  for (let i=0;i<args.length;i+=2) {
    const report=check(args[i],args[i+1]);
    jobs.push({rooms:basename(args[i]),labels:basename(args[i+1]),report});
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
  else console.log(JSON.stringify(batch?{totals,jobs}:jobs[0].report,null,2));
  process.exitCode=exit;
}
