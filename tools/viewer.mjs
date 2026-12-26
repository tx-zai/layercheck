import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const source = readFileSync('_build/js/release/build/bridge/bridge.js').toString('base64');
const demo = ['vertices', 'labels'].map(name => read('examples/'+name+'.csv'));
const page = read('viewer/index.html')
  .replace('<!--LICENSE-->', () => '<!--\n' + read('LICENSE') + '\n-->')
  .replace('/*CONTROLLER*/', () => read('viewer/app.js'))
  .replace('/*MODULE*/', () => 'data:text/javascript;base64,' + source)
  .replace('/*DEMO*/', () => JSON.stringify(demo).replaceAll('<','\\u003c'));

writeFileSync('_build/LayerCheck.html', page);
console.log('Open _build/LayerCheck.html in a modern browser.');
