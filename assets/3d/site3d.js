// Свързва 3D сцените със страниците на сегашния сайт: историята на началната, шишето в продукта и дифузера.
import oils from './oils.js?v=e19a7f3c';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(max-width: 820px)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = p => esc(p.n.replace('dōTERRA ', '').replace('™', ''));
// Работата става в отделна нишка (worker.js). Където няма поддръжка, при пестене на данни
// или на много слабо устройство остава снимката на продукта.
const net = navigator.connection || {}, weak = net.saveData || /2g/.test(net.effectiveType || '') || navigator.deviceMemory < 2 || navigator.hardwareConcurrency < 3;
const able = !weak && 'OffscreenCanvas' in window && 'transferControlToOffscreen' in HTMLCanvasElement.prototype && 'IntersectionObserver' in window;
const RANGES = [['cyrillic', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'], ['latin-ext', 'U+0100-02BA,U+1E00-1E9F'], ['latin', 'U+0000-00FF,U+2000-206F,U+20AC,U+2122']];
let worker, count = 0;
const views = {}, send = (id, op, args, move) => worker.postMessage({ id, op, args }, move || []);
function start() {
  if (worker) return;
  worker = new Worker(new URL('./worker.js?v=e19a7f3c', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => { const v = views[data.id]; if (v) data.ok ? v.ready() : v.fail(data.err); };
  worker.onerror = () => Object.values(views).forEach(v => v.fail('worker'));
  send(0, 'env', [{ low: phone.matches || matchMedia('(pointer: coarse)').matches, calm }, RANGES.map(([n, r]) => [new URL(`./fonts/sofia-sans-semi-condensed-${n}-wght-normal.woff2`, import.meta.url).href, r])]);
}
// Едно платно: вика сцената в нишката и ѝ казва кога се вижда и колко е голямо
class View {
  constructor(kind, canvas, ready, fail, tale) {
    start();
    const id = this.id = ++count; views[id] = this; this.canvas = canvas; this.dead = false;
    this.ready = () => { ready(); if (kind === 'Stage') setTimeout(() => this.call('hello'), 700); }; this.fail = why => { if (this.dead) return; this.dead = true; console.warn('3D не е налично', why); fail(); };
    const off = canvas.transferControlToOffscreen();
    send(id, 'new', [kind, off, devicePixelRatio || 1, canvas.clientWidth, canvas.clientHeight, !!tale], [off]);
    let seen = false; const show = () => this.call('show', seen && !document.hidden);
    new ResizeObserver(() => this.call('size', canvas.clientWidth, canvas.clientHeight)).observe(canvas);
    new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; show(); }).observe(canvas);
    document.addEventListener('visibilitychange', show);
  }
  call(op, ...args) { if (!this.dead) send(this.id, op, args); }
  frame(...a) { this.call('frame', ...a); }
  flip() { this.back = !this.back; this.call('flip', this.back); return this.back; }
  setOil(p) { this.back = false; this.call('setOil', p.id); }
  // завъртане с пръст или мишка
  touch() {
    const c = this.canvas; let x0 = null, turn = 0, px = null, ask = 0;
    const flush = () => { ask = 0; if (turn) this.call('turn', turn); if (px !== null) this.call('look', px); turn = 0; px = null; }, later = () => { ask ||= requestAnimationFrame(flush); };
    c.addEventListener('pointerdown', e => { x0 = e.clientX; c.setPointerCapture(e.pointerId); c.classList.add('grab'); this.call('grab', true); });
    c.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && !calm) { px = e.offsetX / c.clientWidth - .5; later(); }
      if (x0 !== null) { turn += (e.clientX - x0) * .011; x0 = e.clientX; later(); }
    }, { passive: true });
    const up = () => { if (x0 === null) return; x0 = null; c.classList.remove('grab'); if (ask) { cancelAnimationFrame(ask); flush(); } this.call('grab', false); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    return this;
  }
}
// 3D частта се тегли чак след като страницата е заредена и браузърът е свободен, и само ако е близо до екрана
const loaded = new Promise(r => { const free = () => (window.requestIdleCallback || (f => setTimeout(f, 200)))(r, { timeout: 1500 }); document.readyState === 'complete' ? free() : addEventListener('load', free, { once: true }); });
// 3D сцена се създава само в момент, в който страницата не се скролва, за да няма засичане
let moved = -1e4; addEventListener('scroll', () => { moved = performance.now(); }, { passive: true });
const quiet = f => { const w = 350 - (performance.now() - moved); w <= 0 ? f() : setTimeout(() => quiet(f), w + 20); };
const near = (el, make, fail, far = '700px') => {
  if (!able) { fail?.(); return; }
  const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); loaded.then(() => quiet(() => { try { make(); } catch (err) { console.warn('3D не е налично', err); fail?.(); } })); }, { rootMargin: far });
  io.observe(el);
};

/* ---------- история на началната страница ---------- */
const story = $('.s3-story');
if (story) {
  const pin = $('.s3-pin', story), uses = $$('.s3-use', story), flip = $('.s3-flip', story);
  let stage, now = oils[27], ask = 0;
  // без 3D: снимката и трите употреби една под друга
  const plain = () => { stage = null; story.classList.remove('live', 'on'); pin.classList.remove('telling'); document.body.classList.remove('s3-here'); flip.hidden = true; };
  new ResizeObserver(([e]) => story.style.setProperty('--head', e.target.offsetHeight + 'px')).observe($('header.top'));
  const own = (p, k) => {
    const name = short(p);
    if (!p.o.u.includes(k)) return `${name} не се използва ${{ K: 'в кухнята', T: 'върху кожата', A: 'за аромат' }[k]}.`;
    if (k === 'A') return `${name}: ${esc(p.o.a.charAt(0).toLowerCase() + p.o.a.slice(1))}`;
    if (k === 'T' && p.o.s.includes('hot')) return `${name} е силно масло. Разреждайте 1 капка в 1 чаена лъжичка базово масло.`;
    if (k === 'T' && p.o.s.includes('photo')) return `След ${name} пазете кожата от пряко слънце поне 12 часа.`;
    return '';
  };
  // готовата картинка стои, докато 3D сцената се зареди
  const still = id => { const w = $('.s3-still', story), f = `assets/3d/poster/${id}.webp`; $('source', w).srcset = f.replace('poster/', 'poster/m/'); $('img', w).src = f; };
  const choose = id => {
    const p = now = oils[id];
    story.style.setProperty('--p', p.pal.bg);
    $('.s3-name', story).textContent = p.n; $('.s3-aroma', story).textContent = p.o.a;
    $('.s3-go', story).href = `produkti/${p.u}.html`;
    if (!story.classList.contains('on')) still(p.id);
    flip.textContent = 'Обърнете го';
    $$('.s3-pick .chip', story).forEach(b => b.setAttribute('aria-pressed', b.dataset.id == id));
    uses.forEach(u => { $('.own', u).innerHTML = own(p, u.dataset.k); });
    stage?.setOil(p);
  };
  let last = -1;
  const tell = () => {
    if (!story.classList.contains('live')) return;
    const b = story.getBoundingClientRect(), t = Math.min(1, Math.max(0, -b.top / (b.height - pin.offsetHeight)));
    if (t !== last && stage) { last = t; stage.call('setStory', t); }
    pin.classList.toggle('telling', t > .05);
    document.body.classList.toggle('s3-here', b.top < innerHeight * .4 && b.bottom > innerHeight);
    const i = t < .24 ? -1 : Math.min(2, Math.floor((t - .24) / .245));
    uses.forEach((u, k) => u.classList.toggle('on', k === i));
  };
  const frame = () => {
    if (!stage) return;
    const w = stage.canvas.clientWidth / stage.canvas.clientHeight;
    if (!story.classList.contains('live')) stage.frame(.5, .5, 8.3);
    else if (phone.matches) { const low = stage.canvas.clientHeight <= 740; stage.frame(.5, .61, Math.max(low ? 15.6 : 14.4, 6.9 / w)); }
    else stage.frame(.7, .45, 10.2);
  };
  $('.s3-pick', story).addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    choose(+b.dataset.id);
    const s = b.parentElement; s.scrollTo({ left: b.offsetLeft - s.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
  });
  flip.addEventListener('click', () => { if (stage) flip.textContent = stage.flip() ? 'Обърнете отпред' : 'Обърнете го'; });
  addEventListener('scroll', () => { ask ||= requestAnimationFrame(() => { ask = 0; tell(); }); }, { passive: true });
  let wide = innerWidth;   // на телефон лентата с адреса сменя само височината; тогава не местим сцената
  addEventListener('resize', () => { if (phone.matches && innerWidth === wide) return; wide = innerWidth; frame(); tell(); }, { passive: true });
  if (!able) plain();
  choose(27); tell();
  near(story, () => {
    stage = new View('Stage', $('canvas', story), () => story.classList.add('on'), plain, true).touch();
    frame(); stage.setOil(now); tell();
  }, plain, '3000px');   // подготвя се още докато се гледа началото, за да не се зарежда по време на скролване
}

/* ---------- шишето в страницата на маслото ---------- */
const prod = $('.s3-prod');
if (prod) {
  const tools = $('.s3-tools', prod), flip = $('.s3-flip', prod);
  let stage;
  tools.hidden = false; flip.hidden = true;
  tools.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b === flip) { flip.textContent = stage.flip() ? 'Отпред' : 'Обърнете'; return; }
    const on = b.dataset.v === '3d';
    prod.classList.toggle('photo', !on); flip.hidden = !on || !prod.classList.contains('on'); stage?.call('pause', !on);
    $$('[data-v]', prod).forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  near(prod, () => {
    stage = new View('Stage', $('canvas', prod), () => { prod.classList.add('on'); flip.hidden = prod.classList.contains('photo'); }, () => { prod.classList.remove('on'); flip.hidden = true; }).touch();
    const fit = () => { const w = prod.clientWidth / prod.clientHeight; stage.frame(.5, .47, Math.max(8, 7.6 / w)); };
    fit(); addEventListener('resize', fit, { passive: true });
    stage.setOil(oils[prod.dataset.oil]);
  });
}

/* ---------- дифузер ---------- */
const box = $('.s3-mix');
if (box) {
  const picks = $$('.s3-oils .chip', box), out = $('.s3-out', box), r = box.dataset.r;
  let mixer, mix = [];
  const show = (added, title) => {
    const ps = mix.map(i => oils[i]);
    picks.forEach(b => { const on = mix.includes(+b.dataset.id); b.setAttribute('aria-pressed', on); b.disabled = !on && mix.length > 3; });
    if (!ps.length) { out.innerHTML = '<b>Дифузерът е празен</b><span>Изберете първото масло, например лавандула.</span>'; box.style.removeProperty('--p'); }
    else {
      const last = ps[ps.length - 1], hint = ps.length < 4 && last.o.pair.map(i => oils[i]).find(p => p && !mix.includes(p.id));
      const link = p => `<a href="${r}produkti/${p.u}.html">${short(p)}</a>`;
      const names = ps.map(link), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' и ' + names[names.length - 1] : names[0];
      out.innerHTML = `<b>${title ? esc(title) : 'Вашата смес'}</b><span>${list}. Капнете по 1 до 2 капки от всяко във водата.${hint ? ` ${short(last)} се съчетава добре и с ${link(hint)}.` : ''}</span>`;
      const mid = ps.map(p => [1, 3, 5].map(i => parseInt(p.pal.bg.slice(i, i + 2), 16))).reduce((a, c) => a.map((v, i) => v + c[i] / ps.length), [0, 0, 0]);
      box.style.setProperty('--p', `rgb(${mid.map(Math.round).join(' ')})`);
    }
    mixer?.call('set', ps.map(p => p.pal.c), added && oils[added].pal.c);
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.ids) { mix = b.dataset.ids.split(',').map(Number); show(mix[mix.length - 1], b.textContent); return; }
    const id = +b.dataset.id, had = mix.includes(id);
    mix = had ? mix.filter(i => i !== id) : [...mix, id];
    show(had ? 0 : id);
  });
  mix = [27, 20]; show(0, 'Сладък сън');
  const none = () => { mixer = null; box.classList.remove('on'); };
  near(box, () => {
    mixer = new View('Mixer', $('canvas', box), () => box.classList.add('on'), none); mixer.frame(.5, .5, 6.9, 2.35);
    show(mix[mix.length - 1], 'Сладък сън');
  }, none, '1800px');
}

/* ---------- растенията около снимката се движат леко с мишката ---------- */
const me = $('.me-photo');
if (me && !calm && matchMedia('(hover: hover)').matches) me.closest('section').addEventListener('pointermove', e => {
  me.style.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3)); me.style.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3));
});
