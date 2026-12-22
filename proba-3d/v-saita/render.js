// node render.js http://localhost:8123 /папка-за-png : снима всяко растение от render.html
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [base, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log(e.message));
  await p.goto(base + '/v-saita/render.html'); await p.waitForFunction('window.ready');
  for (const n of await p.evaluate('names')) fs.writeFileSync(`${out}/${n}.png`, Buffer.from((await p.evaluate(n => shoot(n), n)).split(',')[1], 'base64'));
  await b.close();
})();
