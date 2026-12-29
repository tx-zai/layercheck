import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const source = readFileSync('_build/js/release/build/bridge/bridge.js').toString('base64');
const demo = ['vertices', 'labels'].map(name => read('examples/'+name+'.csv'));
const cases = ['swap','wall','notch'].map(dir =>
  ['rooms','before','after'].map(file => read('examples/'+dir+'/'+file+'.csv')));
const notices = [
  read('LICENSE'),
  'MoonBit standard library · https://github.com/moonbitlang/core',
  read('third_party/moonbit-core/LICENSE'),
  read('third_party/moonbit-core/NOTICE')
].join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const page = read('viewer/index.html')
  .replace('<!--LICENSE-->', () => '<!--\n' + read('LICENSE') + '\n-->')
  .replace('<!--NOTICES-->', () => notices)
  .replace('/*CONTROLLER*/', () => read('viewer/app.js'))
  .replace('/*REPORT*/', () => read('viewer/report.js').replace(/^export function /gm,'function '))
  .replace('/*PRINT*/', () => read('viewer/print.js').replace(/^import .*;$/m,'').replace(/^export /gm,''))
  .replace('/*DXF*/', () => JSON.stringify(['before','after'].map(f=>read('examples/dxf/'+f+'.dxf'))).replaceAll('<','\\u003c'))
  .replace('/*CASES*/', () => JSON.stringify(cases).replaceAll('<','\\u003c'))
  .replace('/*MODULE*/', () => 'data:text/javascript;base64,' + source)
  .replace('/*DEMO*/', () => JSON.stringify(demo).replaceAll('<','\\u003c'));

writeFileSync('_build/LayerCheck.html', page);
console.log('Open _build/LayerCheck.html in a modern browser.');
