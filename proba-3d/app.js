// Интерфейсът: данни, избор на масло, изгледи и връзка с 3D сцените.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 820px)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const data = await (await fetch('data.json')).json();
const all = data.products, byId = new Map(all.map(p => [p.id, p]));
const oils = all.filter(p => p.o);
const byHue = (a, b) => (a.pal ? a.pal.h : 999) - (b.pal ? b.pal.h : 999);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

let stage, mixer, chosen = byId.get(27), inView = false;

/* ---------- цветът на маслото ---------- */
function paint(p) {
  const c = p.pal || { bg: '#e6e3dc', ink: '#2a2723', deep: '#5b554c', c: '#999' };
  root.style.setProperty('--bg', c.bg); root.style.setProperty('--ink', c.ink);
  root.style.setProperty('--deep', c.deep); root.style.setProperty('--c', c.c);
}
// рол-оните от серията Touch носят същото име като маслото, затова го допълваме
const full = p => p.n + (p.g === 'Смеси Touch (рол-он)' ? ' Touch' : '');
const vars = p => p.pal ? `style="--p:${p.pal.bg};--i:${p.pal.ink}"` : '';
const tile = p => `<a class="tile" href="#produkt-${p.id}" ${vars(p)}><b>${esc(full(p))}</b><small>${esc(p.o ? p.o.a : p.t)}</small><img src="img/${p.id}.webp" width="${p.w}" height="${p.h}" loading="lazy" alt=""></a>`;

function choose(id) {
  const p = chosen = byId.get(id);
  paint(p);
  stage?.setOil(p);
  $('.now-a').textContent = p.o.a;
  const l = $('.now-l'); l.textContent = 'Вижте маслото подробно'; l.href = '#produkt-' + id;
  $('.flip').textContent = 'Обърнете шишето';
  $('#herobox .still').src = `img/${id}.webp`;
  $$('.picker button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id == id));
  $('.uses').innerHTML = [['A', 'Аромат'], ['T', 'Върху кожата'], ['K', 'В кухнята']].map(([k, n]) => {
    const can = p.o.u.includes(k), name = esc(p.n.replace('™', ''));
    const own = !can ? `${name} не се използва ${k === 'K' ? 'в кухнята' : k === 'T' ? 'върху кожата' : 'за аромат'}.`
      : k === 'A' ? `${name}: ${esc(p.o.a.charAt(0).toLowerCase() + p.o.a.slice(1))}`
      : k === 'T' && p.o.s.includes('hot') ? `${name} е силно масло. Разреждайте 1 капка в 1 чаена лъжичка базово масло.`
      : k === 'T' && p.o.s.includes('photo') ? `След ${name} пазете кожата от пряко слънце поне 12 часа.` : '';
    return `<div class="use"><h2>${n}</h2><p class="lead">${esc(data.uses[k].d)}</p>${own ? `<p class="own">${own}</p>` : ''}</div>`;
  }).join('');
  tell();
}

/* ---------- начало ---------- */
$('.picker').innerHTML = data.top.map(id => { const p = byId.get(id); return `<button type="button" data-id="${id}" ${vars(p)}>${esc(p.n.replace('dōTERRA ', '').replace('™', ''))}</button>`; }).join('');
$('.picker').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  choose(+b.dataset.id);
  const s = b.parentElement; s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
});
$('.flip').addEventListener('click', e => { if (stage) e.target.textContent = stage.flip() ? 'Обърнете отпред' : 'Обърнете шишето'; });

function tell() {
  if (inView || calm) return;
  const s = $('.story'), t = Math.min(1, Math.max(0, (scrollY - s.offsetTop + $('.top').offsetHeight) / (s.offsetHeight - $('.pin').offsetHeight)));
  stage?.setStory(t);
  $('.pin').classList.toggle('telling', t > .05);
  const i = t < .24 ? -1 : Math.min(2, Math.floor((t - .24) / .245));
  $$('.use').forEach((u, k) => u.classList.toggle('on', k === i));
}
let ask = 0;
addEventListener('scroll', () => { ask ||= requestAnimationFrame(() => { ask = 0; tell(); }); }, { passive: true });

function frame() {
  if (!stage) return;
  if (inView) stage.frame(.5, .5, phone.matches ? 7.3 : 7.4, 2.55);
  else if (phone.matches && innerHeight <= 790) stage.frame(.5, .545, 12.2, 2.7);
  else if (phone.matches) stage.frame(.5, .55, Math.max(10.6, 6.1 * innerHeight / innerWidth * .9), 2.7);
  else { const w = innerWidth / innerHeight; stage.frame(w > 1.3 ? .67 : .7, .475, 8.1, 2.65); }
}
addEventListener('resize', () => { frame(); tell(); });

/* ---------- по аромат ---------- */
let fam = 'floral';
function family(k) {
  fam = k;
  const f = data.families.find(x => x.k === k), list = oils.filter(p => p.o.f === k && p.g !== 'Смеси Touch (рол-он)').sort(byHue);
  $$('#aromati .tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  $('#fam-d').textContent = f.d;
  $('#fam-wall').innerHTML = list.map(tile).join('');
}
$('#aromati .tabs').innerHTML = data.families.map(f => `<button type="button" data-k="${f.k}">${esc(f.n)}</button>`).join('');
$('#aromati .tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) family(b.dataset.k); });
family(fam);

/* ---------- по нужда ---------- */
const forNeed = k => oils.filter(p => p.o.n.includes(k)).sort(byHue);
$('.needs').innerHTML = data.needs.map(n => {
  const list = forNeed(n.k);
  return `<div class="need" data-k="${n.k}"><button type="button" aria-expanded="false"><span>${esc(n.n)}</span><span>${count(list.length, 'масло', 'масла')}</span></button>
  <div class="in"><div><p class="lead">${esc(n.d)}</p><div class="row scroll"></div><a class="link" href="#nuzhda-${n.k}">Вижте всички за „${esc(n.n)}“</a></div></div></div>`;
}).join('');
$('.needs').addEventListener('click', e => {
  const b = e.target.closest('.need>button'); if (!b) return;
  const d = b.parentElement, open = !d.classList.contains('open');
  $$('.need.open').forEach(x => { x.classList.remove('open'); $('button', x).setAttribute('aria-expanded', false); });
  if (open) {
    const r = $('.row', d);
    // първо най-познатите масла, после останалите
    if (!r.innerHTML) r.innerHTML = forNeed(d.dataset.k).sort((a, c) => data.top.includes(c.id) - data.top.includes(a.id)).slice(0, 10).map(tile).join('');
    d.classList.add('open'); b.setAttribute('aria-expanded', true);
  }
});

/* ---------- дифузер ---------- */
const forMix = [27, 28, 37, 20, 51, 32, 81, 74, 63, 79, 9, 58].map(i => byId.get(i));
const presets = [['Фокус и концентрация', [28, 37, 20]], ['Сладък сън', [27, 20]], ['Пролет и цъфтеж', [28, 37, 27]], ['Студените месеци', [20, 28, 32, 74]]];
let mix = [];
$('.mixpick').innerHTML = forMix.map(p => `<button type="button" data-id="${p.id}" aria-pressed="false" ${vars(p)}>${esc(p.n.replace('dōTERRA ', '').replace('™', ''))}</button>`).join('');
$('.presets').innerHTML = presets.map(([n], i) => `<button type="button" data-i="${i}">${n}</button>`).join('');
function mixed(added, title) {
  const ps = mix.map(i => byId.get(i));
  $$('.mixpick button').forEach(b => { const on = mix.includes(+b.dataset.id); b.setAttribute('aria-pressed', on); b.disabled = !on && mix.length > 3; });
  if (!ps.length) { $('.mixout').innerHTML = '<b>Дифузерът е празен</b>Изберете първото масло, например лавандула.'; $('.mixbox').style.removeProperty('--m'); }
  else {
    const last = ps[ps.length - 1], hint = ps.length < 4 && last.o.pair.map(i => byId.get(i)).find(p => p && !mix.includes(p.id));
    $('.mixout').innerHTML = `<b>${esc(title || ps.map(p => p.n.replace('dōTERRA ', '').replace('™', '')).join(' и ').replace(/ и (?=.* и )/g, ', '))}</b>${title ? ps.map(p => esc(p.n.replace('™', ''))).join(', ') + '. ' : ''}Капнете по 1 до 2 капки от всяко във водата.${hint ? ` С ${esc(last.n.replace('™', ''))} добре се съчетава и ${esc(hint.n.replace('™', ''))}.` : ''}`;
    const h = ps.map(p => p.pal.bg), mid = h.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))).reduce((a, c) => a.map((v, i) => v + c[i] / h.length), [0, 0, 0]);
    $('.mixbox').style.setProperty('--m', `rgb(${mid.map(Math.round).join(' ')})`);
  }
  mixer?.set(ps.map(p => p.pal.c), added && byId.get(added).pal.c);
}
$('.mixpick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const id = +b.dataset.id, had = mix.includes(id);
  mix = had ? mix.filter(i => i !== id) : [...mix, id];
  mixed(had ? 0 : id);
});
$('.presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { const [n, ids] = presets[b.dataset.i]; mix = [...ids]; mixed(ids[ids.length - 1], n); } });

/* ---------- научи ---------- */
$('.guides').innerHTML = data.guides.map(g => `<a href="#rakovodstvo-${g.slug}"><h3>${esc(g.n)}</h3><p>${esc(g.d)}</p></a>`).join('');

/* ---------- изгледи ---------- */
const view = $('#view'), home = $('#home');
const box = '<div class="stagebox"></div>';

function productView(p) {
  const o = p.o, three = o && p.m && stage;
  const why = data.why[p.id], safe = o ? [...o.s.map(k => data.safety[k]), ...data.general] : [];
  const list = x => `<ul>${x.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const sec = (h, body, cls = '') => body ? `<section class="${cls}"><h2>${h}</h2>${body}</section>` : '';
  view.innerHTML = `<div class="pv"><div class="pv-t"><a class="link back" href="#katalog">Към каталога</a><h1>${esc(full(p))}</h1>
    ${p.lat ? `<p class="lat">${esc(p.lat)}</p>` : ''}<p class="lead">${esc(o ? o.a : p.t)}</p><p>${esc([o ? p.t : '', p.s].filter(Boolean).join(', '))}</p>
    ${three ? '<button class="link flip2" type="button">Обърнете шишето</button>' : ''}</div>
    <div class="stagebox">${three ? '' : `<img class="photo" src="img/${p.id}.webp" alt="${esc(p.n)}">`}</div></div>
  <div class="wrap facts">
    ${p.d ? sec('Накратко', `<p class="lead">${esc(p.d)}</p>${p.b.length ? list(p.b) : ''}`) : ''}
    ${o ? sec('Как се използва', `<dl>${[...o.u].map(k => `<div><dt>${esc(data.uses[k].n)}</dt><dd>${esc(p.m === 'roll' || p.m === 'kids' ? (k === 'T' ? 'Нанесете рол-она направо върху кожата. Вече е разреден.' : 'Нанесете по китките и вдишайте няколко пъти.') : data.uses[k].d)}</dd></div>`).join('')}</dl>`) : ''}
    ${o ? `<section class="full"><p class="tip">${esc(o.tip)}</p></section>` : ''}
    ${why ? sec('Защо Петя го избра', `<p>${esc(why)}</p>`) : ''}
    ${p.emo ? sec('В ароматерапията', `<p>${esc(p.emo)}</p>`) : ''}
    ${o ? sec('Откъде идва', `<p>${esc(o.part)}</p>`) : ''}
    ${o && o.n.length ? sec('Подходящо за', `<div class="nl">${o.n.map(k => `<a href="#nuzhda-${k}">${esc(data.needs.find(n => n.k === k).n)}</a>`).join('')}</div>`) : ''}
    ${p.dir ? sec('Указания', `<p>${esc(p.dir)}</p>`) : ''}
    ${p.ing ? sec('Състав', `<p>${esc(p.ing)}</p>`) : ''}
    ${sec('Безопасност', safe.length || p.warn ? list([...(p.warn ? [p.warn] : []), ...safe]) : '')}
    ${o && o.pair.length ? sec('Съчетава се с', `<div class="row scroll">${o.pair.map(i => byId.get(i)).filter(Boolean).map(tile).join('')}</div>`) : ''}
  </div>`;
  paint(p);
  if (three) {
    $('.pv .stagebox').append($('#stage')); $('.pv .stagebox').classList.add('on');
    stage.setStory(0); stage.shown = 0; stage.setOil(p);
    $('#stage').setAttribute('aria-label', `3D модел: ${p.n}. Плъзнете, за да го завъртите.`);
    $('.flip2').addEventListener('click', e => { e.target.textContent = stage.flip() ? 'Обърнете отпред' : 'Обърнете шишето'; });
  }
  return full(p).replace('™', '');
}

const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u0305\u0307-\u036f™„“"]/g, '').normalize('NFC');
const hay = new Map(all.map(p => [p.id, [norm([p.n, p.lab, p.q].join(' ')), norm([p.lat, p.t, p.g, p.o?.a, p.d].join(' '))]]));
function catalogView(kind, key, focus) {
  let list = [...all], title = 'Целият каталог', desc = '';
  if (kind === 'nuzhda') { const n = data.needs.find(x => x.k === key); list = forNeed(key); title = n.n; desc = n.d; }
  else if (key) { const g = data.groups.find(x => x.k === key); list = all.filter(p => g.cats.includes(p.g)); title = g.n; }
  list.sort(byHue);
  view.innerHTML = `<div class="wrap cat"><h1>${esc(title)}</h1>${desc ? `<p class="lead">${esc(desc)}</p>` : ''}
    <div class="find"><input id="q" type="search" placeholder="Търсете: лавандула, lemon, рол-он" aria-label="Търсене в каталога" autocomplete="off"></div>
    <div class="tabs scroll"><a href="#katalog" ${!kind && !key ? 'aria-current="true"' : ''}>Всички</a>${(kind === 'nuzhda' ? data.needs.map(n => [`nuzhda-${n.k}`, n.n, n.k]) : data.groups.map(g => [`katalog-${g.k}`, g.n, g.k])).map(([h, n, k]) => `<a href="#${h}" ${k === key ? 'aria-current="true"' : ''}>${esc(n)}</a>`).join('')}</div>
    <p class="count" role="status"></p></div><div class="wall" id="cat-wall"></div>`;
  const show = () => {
    const words = norm($('#q').value).split(/\s+/).filter(Boolean);
    // при търсене гледаме целия каталог, не само отворения раздел
    const r = !words.length ? list : all.map(p => { const [a, b] = hay.get(p.id); return [p, words.every(w => a.includes(w)) ? (a.startsWith(words[0]) ? 3 : 2) : words.every(w => (a + ' ' + b).includes(w)) ? 1 : 0]; }).filter(x => x[1]).sort((x, y) => y[1] - x[1]).map(x => x[0]);
    $('.count').textContent = count(r.length, 'продукт', 'продукта');
    $('#cat-wall').innerHTML = r.map(tile).join('') || '<p class="none">Няма такъв продукт. Опитайте с по-кратка дума или с латинското име от етикета.</p>';
  };
  $('#q').addEventListener('input', show); show();
  $('.tabs [aria-current]', view)?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (focus) $('#q').focus({ preventScroll: true });
  paint(chosen);
  return title;
}

function guideView(g) {
  const body = g.body.map(([k, v]) => k === 'h' ? `<h2>${v}</h2>` : k === 'ul' ? `<ul>${v.map(x => `<li>${x}</li>`).join('')}</ul>`
    : k === 'table' ? `<table><thead><tr>${v[0].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${v.slice(1).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : k === 'tip' ? `<p class="tip">${v}</p>` : `<p>${v}</p>`).join('');
  view.innerHTML = `<article class="wrap guide"><a class="link back" href="#nauchi">Към всички ръководства</a><h1>${esc(g.n)}</h1><p class="lead">${esc(g.d)}</p>${body}</article>${g.oils.length ? `<div class="wall">${g.oils.map(i => tile(byId.get(i))).join('')}</div>` : ''}`;
  paint(chosen);
  return g.n;
}

const name = 'Капка грижа всеки ден';
let homeY = 0, wantSearch = false;
function route(first) {
  const h = location.hash.slice(1), m = h.match(/^(produkt|katalog|nuzhda|rakovodstvo)(?:-(.+))?$/);
  $('#menu').classList.remove('open'); $('.burger').setAttribute('aria-expanded', false);
  let title = '';
  if (m) {
    const [, k, key] = m;
    if (!inView) homeY = scrollY;
    // платното се прибира, преди изгледът да се смени
    if ($('#stage').closest('#view')) $('#herobox').append($('#stage'));
    const p = k === 'produkt' && byId.get(+key), g = k === 'rakovodstvo' && data.guides.find(x => x.slug === key);
    if (k === 'nuzhda' && !data.needs.some(n => n.k === key) || k === 'katalog' && key && !data.groups.some(x => x.k === key) || k === 'produkt' && !p || k === 'rakovodstvo' && !g) { location.hash = 'katalog'; return; }
    inView = true; home.hidden = true; view.hidden = false;
    title = p ? productView(p) : g ? guideView(g) : catalogView(k === 'nuzhda' ? k : '', key, wantSearch);
    wantSearch = false;
    frame(); scrollTo(0, 0);
    if (!first && !$('#q')) view.focus({ preventScroll: true });
  } else {
    const was = inView;
    inView = false; view.hidden = true; home.hidden = false;
    if (was) {
      if ($('#stage').closest('#view')) $('#herobox').append($('#stage'));
      view.innerHTML = ''; paint(chosen); stage?.setOil(chosen); frame();
      const to = h && h !== 'nachalo' && document.getElementById(h);
      if (to) to.scrollIntoView(); else scrollTo(0, h ? 0 : homeY);
    } else if (h === 'nachalo') scrollTo(0, 0);
    tell();
  }
  document.title = title ? `${title} | ${name}` : `${name}, пробна 3D версия`;
}
addEventListener('hashchange', () => route());
$('[data-search]').addEventListener('click', () => { wantSearch = true; if (location.hash === '#katalog') { wantSearch = false; $('#q')?.focus(); } });
$('.burger').addEventListener('click', e => { const o = $('#menu').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); });
$('#menu').addEventListener('click', e => { if (e.target.closest('a')) { $('#menu').classList.remove('open'); $('.burger').setAttribute('aria-expanded', false); } });
addEventListener('keydown', e => { if (e.key === 'Escape') { $('#menu').classList.remove('open'); $('.burger').setAttribute('aria-expanded', false); } });

/* ---------- пускане ---------- */
choose(27); mixed();
route(true);
try {
  // етикетите се рисуват с шрифта на сайта, затова го изчакваме
  await Promise.all(['500', '700'].map(w => document.fonts.load(`${w} 40px "Sofia Sans Semi Condensed"`, 'dōTERRA Лимон')));
  const { Stage, Mixer } = await import('./scene.js');
  stage = new Stage($('#stage'));
  frame();
  stage.setOil(chosen);
  $('#herobox').classList.add('on');
  if (inView) route(true); else tell();
  // дифузерът се създава чак когато наближи екрана
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    mixer = new Mixer($('#mixer')); mixer.frame(.5, .5, phone.matches ? 6.6 : 7.2, 2.35);
    if (!mix.length) { mix = [27, 20]; mixed(20, 'Сладък сън'); } else mixed();
    window.kapka.mixer = mixer;
  }, { rootMargin: '600px' });
  near.observe($('#mixer'));
  window.kapka = { stage, mixer };
} catch (e) {
  console.warn('3D не е налично, показваме снимките.', e);
  root.classList.add('no3d');
  if (inView) route(true);
}
