// Свързва 3D сцените със страниците на сегашния сайт: историята на началната, шишето в продукта и дифузера.
import oils from './oils.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(max-width: 820px)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = p => esc(p.n.replace('dōTERRA ', '').replace('™', ''));
const live = window.kapka3d = {};

// three.js се тегли чак когато някоя 3D част наближи екрана
let engine;
const load = () => engine ||= Promise.all([import('./scene.js'),
  ...['500', '700'].map(w => document.fonts.load(`${w} 40px "Sofia Sans Semi Condensed"`, 'dōTERRA Лимон'))]).then(([m]) => m);
const near = (el, make, fail) => {
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    load().then(make).catch(err => { console.warn('3D не е налично', err); fail?.(); });
  }, { rootMargin: '700px' });
  io.observe(el);
};

/* ---------- история на началната страница ---------- */
const story = $('.s3-story');
if (story) {
  const pin = $('.s3-pin', story), uses = $$('.s3-use', story), flip = $('.s3-flip', story);
  let stage, now = oils[27], ask = 0;
  if (!calm) story.classList.add('live');
  new ResizeObserver(([e]) => story.style.setProperty('--head', e.target.offsetHeight + 'px')).observe($('header.top'));
  const own = (p, k) => {
    const name = short(p);
    if (!p.o.u.includes(k)) return `${name} не се използва ${{ K: 'в кухнята', T: 'върху кожата', A: 'за аромат' }[k]}.`;
    if (k === 'A') return `${name}: ${esc(p.o.a.charAt(0).toLowerCase() + p.o.a.slice(1))}`;
    if (k === 'T' && p.o.s.includes('hot')) return `${name} е силно масло. Разреждайте 1 капка в 1 чаена лъжичка базово масло.`;
    if (k === 'T' && p.o.s.includes('photo')) return `След ${name} пазете кожата от пряко слънце поне 12 часа.`;
    return '';
  };
  const choose = id => {
    const p = now = oils[id];
    story.style.setProperty('--p', p.pal.bg);
    $('.s3-name', story).textContent = p.n; $('.s3-aroma', story).textContent = p.o.a;
    $('.s3-go', story).href = `produkti/${p.u}.html`;
    $('.s3-still', story).src = `images/${p.img}`;
    flip.textContent = 'Обърнете го';
    $$('.s3-pick .chip', story).forEach(b => b.setAttribute('aria-pressed', b.dataset.id == id));
    uses.forEach(u => { $('.own', u).innerHTML = own(p, u.dataset.k); });
    stage?.setOil(p);
  };
  const tell = () => {
    if (!story.classList.contains('live')) return;
    const b = story.getBoundingClientRect(), t = Math.min(1, Math.max(0, -b.top / (b.height - pin.offsetHeight)));
    stage?.setStory(t);
    pin.classList.toggle('telling', t > .05);
    document.body.classList.toggle('s3-here', b.top < innerHeight * .4 && b.bottom > innerHeight);
    const i = t < .24 ? -1 : Math.min(2, Math.floor((t - .24) / .245));
    uses.forEach((u, k) => u.classList.toggle('on', k === i));
  };
  const frame = () => {
    if (!stage) return;
    const w = stage.canvas.clientWidth / stage.canvas.clientHeight;
    if (!story.classList.contains('live')) stage.frame(.5, .5, 8.3, 2.2);
    else if (phone.matches) stage.frame(.5, innerHeight <= 740 ? .615 : .605, Math.max(innerHeight <= 740 ? 15.6 : 14.4, 6.9 / w), 2.25);
    else stage.frame(w > 1.3 ? .69 : .72, .46, 10.2, 2.1);
  };
  $('.s3-pick', story).addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    choose(+b.dataset.id);
    const s = b.parentElement; s.scrollTo({ left: b.offsetLeft - s.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
  });
  flip.addEventListener('click', () => { if (stage) flip.textContent = stage.flip() ? 'Обърнете отпред' : 'Обърнете го'; });
  addEventListener('scroll', () => { ask ||= requestAnimationFrame(() => { ask = 0; tell(); }); }, { passive: true });
  addEventListener('resize', () => { frame(); tell(); });
  choose(27); tell();
  near(story, ({ Stage }) => {
    stage = live.stage = new Stage($('.s3-stage', story));
    frame(); stage.setOil(now); story.classList.add('on'); tell();
  }, () => { story.classList.remove('live'); flip.hidden = true; });
}

/* ---------- шишето в страницата на маслото ---------- */
const prod = $('.s3-prod');
if (prod) near(prod, ({ Stage }) => {
  const stage = live.stage = new Stage($('canvas', prod)), flip = $('.s3-flip', prod);
  const fit = () => { const w = prod.clientWidth / prod.clientHeight; stage.frame(.5, .47, Math.max(8, 7.6 / w), 2.2); };
  fit(); addEventListener('resize', fit);
  stage.setOil(oils[prod.dataset.oil]);
  prod.classList.add('on'); $('.s3-tools', prod).hidden = false;
  $('.s3-tools', prod).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b === flip) { flip.textContent = stage.flip() ? 'Отпред' : 'Обърнете'; return; }
    const on = b.dataset.v === '3d';
    prod.classList.toggle('on', on); flip.hidden = !on; stage.paused = !on; stage.wake();
    $$('[data-v]', prod).forEach(x => x.setAttribute('aria-pressed', x === b));
  });
});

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
    mixer?.set(ps.map(p => p.pal.c), added && oils[added].pal.c);
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.ids) { mix = b.dataset.ids.split(',').map(Number); show(mix[mix.length - 1], b.textContent); return; }
    const id = +b.dataset.id, had = mix.includes(id);
    mix = had ? mix.filter(i => i !== id) : [...mix, id];
    show(had ? 0 : id);
  });
  mix = [27, 20]; show(0, 'Сладък сън');
  near(box, ({ Mixer }) => {
    mixer = live.mixer = new Mixer($('canvas', box)); mixer.frame(.5, .5, 6.9, 2.35);
    box.classList.add('on'); show(mix[mix.length - 1], 'Сладък сън');
  }, () => $('.s3-mixbox', box).remove());
}

/* ---------- растенията около снимката се движат леко с мишката ---------- */
const me = $('.me-photo');
if (me && !calm && matchMedia('(hover: hover)').matches) me.closest('section').addEventListener('pointermove', e => {
  me.style.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3)); me.style.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3));
});
