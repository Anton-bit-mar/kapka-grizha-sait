// Готовите картинки в poster/ (за компютър) и poster/m/ (за телефон): първият кадър на 3D сцената за всяко масло.
//   python3 -m http.server 8123 -d generator/tri_d   и после   node generator/tri_d/poster.js http://localhost:8123
// Пуска се пак, когато се променят моделите или data.json. Може само за някои масла: ... http://localhost:8123 27,28
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const base = process.argv[2], only = process.argv[3]?.split(',').map(Number), sizes = process.argv[4] ? [process.argv[4]] : ['pc', 'm'];
const oils = JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'))).filter(p => !only || only.includes(p.id));
Promise.all(sizes.map(async size => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  p.on('pageerror', e => console.log(e.message));
  await p.goto(`${base}/poster.html${size === 'm' ? '#m' : ''}`); await p.waitForFunction('window.ready');
  const dir = path.join(__dirname, 'poster', size === 'm' ? 'm' : ''); fs.mkdirSync(dir, { recursive: true });
  for (const o of oils) fs.writeFileSync(path.join(dir, `${o.id}.webp`), Buffer.from(await p.evaluate(o => shoot(o), o), 'base64'));
  if (!only || only.includes(0)) fs.writeFileSync(path.join(dir, 'difuzer.webp'), Buffer.from(await p.evaluate(c => dif(c), [27, 20].map(i => JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'))).find(p => p.id === i).pal.c)), 'base64'));
  await b.close();
}));
