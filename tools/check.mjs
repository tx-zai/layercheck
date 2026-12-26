import { readFileSync } from 'node:fs';
import { audit_json } from '../_build/js/release/build/bridge/bridge.js';

const args = process.argv.slice(2);
const usage = 'node tools/check.mjs <rooms.csv | vertices.csv> <labels.csv>';
const read = path => new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));

if (args.length === 1 && args[0] === '--help') {
  console.log(usage);
} else if (args.length !== 2) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const report = JSON.parse(audit_json(read(args[0]), read(args[1])));
    if (!report.ok) throw new Error(report.error);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.review_count || report.unclaimed.length ? 1 : 0;
  } catch (error) {
    console.error('LayerCheck: ' + error.message);
    process.exitCode = 2;
  }
}
