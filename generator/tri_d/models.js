// 3D моделите на сайта. Всичко се строи с код: няма външни 3D файлове.
import * as THREE from './lib/three.module.min.js';

const { Vector3, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial } = THREE;
// Случайните числа са винаги едни и същи за даден модел, за да съвпада с готовата картинка (poster/)
let s1 = 20261222, s2 = 7411;
const rnd = () => (s1 = (s1 * 16807) % 2147483647) / 2147483647;
const fixed = (seed, make) => { const a = s1, b = s2; s1 = seed; s2 = seed + 77; try { return make(); } finally { s1 = a; s2 = b; } };
// low: телефон или по-слабо устройство, затова по-малко триъгълници и по-малки фактури
export const env = { low: false, calm: false };
const makeCanvas = () => typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(2, 2);
const between = (a, b) => a + (b - a) * rnd();

/* ---------- помощни ---------- */

// Слива геометрии в една, като всяка носи своя цвят (или вече има цветове по върховете)
// и координати за фактура. Третият елемент на частта е нюанс (1 = без промяна).
// Листата ползват лявата част на фактурата (жилки), всичко друго дясната (фини влакна).
function merge(parts, rawUv) {
  const gs = parts.map(([geo, color, shade = 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    return [g, color, shade, geo.userData.leaf];
  });
  const total = gs.reduce((n, [g]) => n + g.attributes.position.count, 0), c = new Color();
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  for (const [g, color, shade, isLeaf] of gs) {
    const n = g.attributes.position.count, own = g.attributes.color, t = g.attributes.uv;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (color) c.set(color); else c.setRGB(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const k = (o + i) * 3;
      col[k] = c.r * shade * (own ? own.getX(i) : 1); col[k + 1] = c.g * shade * (own ? own.getY(i) : 1); col[k + 2] = c.b * shade * (own ? own.getZ(i) : 1);
      const a = t ? t.getX(i) : 0, b = t ? t.getY(i) : 0, q = (o + i) * 2;
      if (rawUv || isLeaf) { uv[q] = a; uv[q + 1] = b; } else { uv[q] = .85 + .13 * b; uv[q + 1] = a * 3; }
    }
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/* ---------- фактури: рисуват се веднъж и се ползват от всички модели ---------- */
const rt = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
const rb = (a, b) => a + (b - a) * rt();
const once = make => { let v; return () => v ||= fixed(4242, make); };
function sheet(w, h, draw, { color = false, rx = 1, ry = 1 } = {}) {
  const t = canvasTexture(w, h, draw);
  if (!color) t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.userData.shared = true;
  return t;
}
// облачен шум: няколко слоя случайни точки, разтегнати една върху друга
function cloud(x, w, h, { from = 4, to = 128, mid = 128, amp = 90, sx = 1, sy = 1 } = {}) {
  x.fillStyle = `rgb(${mid},${mid},${mid})`; x.fillRect(0, 0, w, h);
  for (let n = from, a = 1; n <= to; n *= 2, a *= .72) {
    const c = makeCanvas(); c.width = Math.max(2, n * sx | 0); c.height = Math.max(2, n * sy | 0);
    const y = c.getContext('2d'), d = y.createImageData(c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) { const v = rt() > .5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = rt() * amp * a; }
    y.putImageData(d, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h);
  }
}
const noiseTex = once(() => sheet(512, 512, (x, w, h) => cloud(x, w, h, { from: 8, to: 256 })));
const grainTex = once(() => sheet(256, 256, (x, w, h) => cloud(x, w, h, { from: 64, to: 256, amp: 120 }), { rx: 6, ry: 6 }));
const waveTex = once(() => sheet(256, 256, (x, w, h) => cloud(x, w, h, { from: 4, to: 8, amp: 120 }), { rx: 2, ry: 1 }));

// жилките на листото; bump = релеф, иначе цвят
function leafSheet(bump) {
  return (x, w, h) => {
    cloud(x, w, h, { from: 8, to: 256, mid: bump ? 150 : 226, amp: bump ? 55 : 34 });
    const L = w * .8, c = L / 2, vein = bump ? '30,30,30' : '255,255,225';
    const side = (y, dir, lw, al) => {
      x.strokeStyle = `rgba(${vein},${al})`; x.lineWidth = lw; x.beginPath(); x.moveTo(c, y);
      x.bezierCurveTo(c + dir * L * .16, y - h * .045, c + dir * L * .34, y - h * .085, c + dir * L * .52, y - h * .17); x.stroke();
    };
    // ситна мрежа между жилките
    for (let i = 0; i < 1500; i++) {
      const a = rt() * L, b = rt() * h, q = rt() * 6.28, l = rb(5, 14);
      x.strokeStyle = `rgba(${vein},${bump ? .2 : .1})`; x.lineWidth = 1; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(q) * l, b + Math.sin(q) * l); x.stroke();
    }
    for (let i = 0; i < 11; i++) for (const d of [-1, 1]) {
      const y = h * (1.02 - i / 11) + d * 5;
      if (bump) side(y, d, 15, .16);
      side(y, d, bump ? 6 : 5, bump ? .5 : .34); side(y - h * .045, d, 2, bump ? .3 : .16);
    }
    x.fillStyle = `rgba(${vein},${bump ? .3 : .25})`; x.fillRect(c - 9, 0, 18, h);
    x.fillStyle = `rgba(${vein},${bump ? .7 : .6})`; x.fillRect(c - 4, 0, 8, h);
    // дясната ивица: влакна за стъбла и пъпки
    x.save(); x.beginPath(); x.rect(L, 0, w - L, h); x.clip();
    x.fillStyle = bump ? '#808080' : '#ececec'; x.fillRect(L, 0, w - L, h);
    for (let i = 0; i < 240; i++) { x.fillStyle = rt() > .5 ? `rgba(255,255,255,${rb(.05, .3)})` : `rgba(60,60,50,${rb(.04, bump ? .3 : .14)})`; x.fillRect(rb(L, w), rt() * h, rb(1, 3), rb(30, 200)); }
    x.restore();
  };
}
const leafMap = once(() => sheet(512, 512, leafSheet(false), { color: true })), leafBump = once(() => sheet(512, 512, leafSheet(true)));
// венчелистче: ветрило от тънки жилки
function petalSheet(bump) {
  return (x, w, h) => {
    cloud(x, w, h, { from: 4, to: 64, mid: bump ? 140 : 236, amp: bump ? 34 : 18 });
    const L = w * .8, c = L / 2;
    for (let i = 0; i < 90; i++) {
      const e = rb(-.75, .75) * L, y1 = rb(-.1, .45) * h;
      x.strokeStyle = bump ? `rgba(${rt() > .5 ? '40,40,40' : '230,230,230'},${rb(.1, .3)})` : `rgba(${rt() > .6 ? '255,255,255' : '150,90,110'},${rb(.05, .2)})`;
      x.lineWidth = rb(1, 3.5); x.beginPath(); x.moveTo(c + e * .1, h); x.quadraticCurveTo(c + e * .35, h * .6, c + e, y1); x.stroke();
    }
    const g = x.createLinearGradient(0, h, 0, h * .45); g.addColorStop(0, bump ? 'rgba(0,0,0,.15)' : 'rgba(255,240,170,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, L, h);
    x.fillStyle = bump ? '#808080' : '#eee'; x.fillRect(L, 0, w - L, h);
  };
}
const petalMap = once(() => sheet(512, 512, petalSheet(false), { color: true })), petalBump = once(() => sheet(512, 512, petalSheet(true)));
// кора: надлъжни бразди
function barkSheet(bump, deep) {
  return (x, w, h) => {
    cloud(x, w, h, { from: 4, to: 128, mid: bump ? 140 : 205, amp: bump ? 70 : 60, sx: 2, sy: .5 });
    for (let i = 0; i < (deep ? 260 : 420); i++) {
      const X = rt() * w, Y = rt() * h, l = rb(40, 260), k = rt() > .42;
      x.strokeStyle = k ? `rgba(20,10,5,${rb(.1, deep ? .6 : .3)})` : `rgba(255,240,215,${rb(.05, .3)})`; x.lineWidth = rb(1, deep && k ? 9 : 3);
      for (const dy of [0, -h]) { x.beginPath(); x.moveTo(X, Y + dy); x.bezierCurveTo(X + rb(-9, 9), Y + dy + l * .3, X + rb(-9, 9), Y + dy + l * .6, X + rb(-6, 6), Y + dy + l); x.stroke(); }
    }
  };
}
const barkMap = once(() => sheet(512, 512, barkSheet(false), { color: true })), barkBump = once(() => sheet(512, 512, barkSheet(true)));
const huskMap = once(() => sheet(512, 512, barkSheet(false, 1), { color: true, rx: 5 })), huskBump = once(() => sheet(512, 512, barkSheet(true, 1), { rx: 5 }));

/* ---------- материали ---------- */
// Добавя светлина, която минава през тънко тяло (back), и мъх по ръба (fuzz)
function alive(m, { back = 0, tint = [1, 1, .55], fuzz = 0 }) {
  const n = v => v.toFixed(3);
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(${tint.map(n)}) * RECIPROCAL_PI * ${n(back)} * max(dot(-normal, directionalLights[0].direction) + .15, 0.);
      #endif
      reflectedLight.indirectDiffuse += (diffuseColor.rgb * .7 + .3) * ${n(fuzz)} * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5);`);
  };
  m.customProgramCacheKey = () => `alive${back}|${tint}|${fuzz}`;
  return m;
}
const matte = (o = {}) => alive(new MeshStandardMaterial({ vertexColors: true, roughness: .56, side: THREE.DoubleSide, map: leafMap(), bumpMap: leafBump(), bumpScale: 2.2, ...o }), { back: .75, fuzz: .08 });
const petalMat = () => alive(new MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide, map: petalMap(), bumpMap: petalBump(), bumpScale: 1.1 }), { back: .7, tint: [1, .9, .85], fuzz: .22 });
const budMat = () => alive(new MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide, map: leafMap(), bumpMap: leafBump(), bumpScale: 1.6 }), { back: .5, tint: [1, .8, 1], fuzz: .34 });
const barkMat = (o = {}) => { const m = new MeshStandardMaterial({ vertexColors: true, roughness: .82, map: barkMap(), bumpMap: barkBump(), bumpScale: 3, ...o }); m.userData.rawUv = true; return m; };
// Стъкло: в средата през него минава светлина, към ръба е дебело и тъмно
function glassy(m, glow, edge) {
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float ndv = abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)} * pow(ndv, 1.6);
      diffuseColor.rgb *= mix(${edge.toFixed(3)}, 1., smoothstep(.1, .8, ndv));`);
  };
  m.customProgramCacheKey = () => `glass${glow}|${edge}`;
  return m;
}
const shadow = m => { m.castShadow = true; m.receiveShadow = true; return m; };
const place = (geo, p, dir, roll = 0, s = 1) => {
  const q = new THREE.Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), roll));
  return geo.clone().applyMatrix4(new THREE.Matrix4().compose(p, q, new Vector3(s, s, s)));
};
// листо, което излиза от средата под ъгъл a и наклон lift; лицето му гледа нагоре
const ray = (geo, p, a, lift = 0, s = 1) => {
  const c = Math.cos(a), n = Math.sin(a), e = Math.cos(lift), u = Math.sin(lift);
  return geo.clone().applyMatrix4(new THREE.Matrix4().makeBasis(new Vector3(-n, 0, c), new Vector3(c * e, u, n * e), new Vector3(-c * u, e, -n * u)).scale(new Vector3(s, s, s)).setPosition(p));
};
const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new Vector3(...p)));

function canvasTexture(w, h, draw) {
  const c = makeCanvas();
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------- студийно осветление за отраженията ---------- */
export function studioEnv(renderer) {
  const s = new THREE.Scene(), done = [];
  // софтбокс: по-ярък в средата, с мек ръб, както в истинско студио
  const soft = canvasTexture(128, 256, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    const edge = (x0, y0, x1, y1) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    edge(0, 0, 26, 0); edge(w, 0, w - 26, 0); edge(0, 0, 0, 50); edge(0, h, 0, h - 80);
  });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); s.add(m); done.push(geo, mat); return m; };
  const room = new THREE.SphereGeometry(30, 32, 20);
  tint(room, (c, x, y) => c.setRGB(.36, .345, .33).lerp(new Color(.17, .15, .13), step(4, -14, y)).lerp(new Color(.55, .55, .56), step(5, 28, y)));
  add(room, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  const panel = (w, h, x, y, z, k, warm = 1) => add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: k > 0 ? soft : null, color: new Color(k, k * (.5 + warm / 2), k * warm), side: THREE.DoubleSide, transparent: k > 0, blending: k > 0 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }), x, y, z).lookAt(0, 0, 0);
  panel(3.4, 12, -8, 2.5, 5, 13, .93);     // висок софтбокс вляво: дългият блясък по стъклото
  panel(1.5, 10, 9, 2, 3.4, 9);
  panel(.5, 8, -4.2, 1, 9.5, 2.6);         // тънък отблясък до етикета
  panel(13, 13, 0, 12, 0, 5);
  panel(6, 7, 6, 3, -9, 4.5, .9);
  panel(6, 7, -7, 3, -9, 4.5, .9);
  panel(1.2, 12, -5.4, 1, 7.6, 0);         // тъмни флагове: дават контраст по ръба
  panel(1.4, 12, 7, 1, 6.6, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(s, .008).texture;
  pm.dispose(); done.forEach(d => d.dispose()); soft.dispose();
  return env;
}

/* ---------- шише 15 ml ---------- */
const LABEL_H = 2.36, LABEL_R = 1.012;

function wrapText(ctx, text, max) {
  const lines = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t;
  }
  return [...lines, line];
}

// Етикетът обикаля цялото шише: отпред е като истинския, отзад е българското име и как ухае.
function labelTexture(p, circ, h, kids) {
  const H = 820, W = Math.round(H * circ / h), k = W / (Math.PI * 2);
  const F = '"Sofia Sans Semi Condensed", sans-serif';
  return canvasTexture(W, H, x => {
    const mid = W / 2, base = kids ? '#fbfaf7' : '#271710', on = kids ? '#2b2320' : '#fff';
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    const roll = kids || p.m === 'roll' ? 1.25 : 1;    // рол-онът е по-тесен, затова етикетът заема по-голям ъгъл
    const L = mid - .5 * k * roll, R = mid + .42 * k * roll, E = mid + 1.02 * k * roll;
    x.fillStyle = p.pal.c;
    x.beginPath(); x.roundRect(L, 34, R - L, H - 68, [54, 0, 0, 54]); x.fill();
    x.lineWidth = 7; x.strokeStyle = p.pal.c;
    x.beginPath(); x.roundRect(L + 3, 37, E - L, H - 74, 50); x.stroke();
    const vert = (t, cx, size, weight, color, max, align = 'left') => {
      x.save(); x.translate(cx, H - 78); x.rotate(-Math.PI / 2);
      x.font = `${weight} ${size}px ${F}`;
      const w = x.measureText(t).width;
      if (w > max) x.font = `${weight} ${size * max / w}px ${F}`;
      x.fillStyle = color; x.textBaseline = 'middle'; x.textAlign = align;
      x.fillText(t, align === 'right' ? H - 156 : 0, 0); x.restore();
    };
    vert('dōTERRA', mid - .76 * k * roll, 112, 500, on, H - 150);
    const name = p.lab, two = name.length > 13 && name.includes(' ');
    const dark = new Color(p.pal.c).getHSL({}, THREE.SRGBColorSpace).l < .36;
    const nameInk = dark ? '#fff' : '#170b06';
    if (two) {
      const i = name.lastIndexOf(' ');
      vert(name.slice(0, i), L + (R - L) * .3, 118, 700, nameInk, H - 156);
      vert(name.slice(i + 1), L + (R - L) * .7, 118, 700, nameInk, H - 156);
    } else vert(name, (L + R) / 2, 172, 700, nameInk, H - 156);
    if (p.lat) vert(p.lat.split(',')[0], (R + E) / 2 - 26, 54, 500, on, H * .56);
    vert('℮ ' + p.s.replace(' рол-он', ''), (R + E) / 2 + 30, 46, 500, on, 240, 'right');
    // цветното поле има леки неравности от печата, а ръбът на етикета е по-тъмен
    for (let i = 0; i < 700; i++) { x.fillStyle = rt() > .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.035)'; x.fillRect(rt() * W, rt() * H, rb(2, 40), rb(1, 3)); }
    for (const [y0, y1] of [[0, 22], [H, H - 22]]) { const q = x.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, 'rgba(0,0,0,.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, Math.min(y0, y1), W, 22); }
    // гръб: две половини около шева
    const back = makeCanvas(); back.width = 760; back.height = H;
    const b = back.getContext('2d'); b.fillStyle = on; b.textAlign = 'center';
    b.font = `700 92px ${F}`;
    let y = 200;
    for (const l of wrapText(b, p.n.replace(/\s*\(.*\)|™/g, ''), 700)) { b.fillText(l, 380, y); y += 92; }
    b.font = `500 56px ${F}`; b.fillStyle = kids ? '#5b4d46' : '#f0d9c4'; y += 24;
    for (const l of wrapText(b, p.o.a, 640).slice(0, 5)) { b.fillText(l, 380, y); y += 68; }
    const s = Math.min(1, 2.1 * k / 760), bw = 760 * s;
    x.save(); x.beginPath(); x.rect(W - bw / 2, 0, bw / 2, H); x.rect(0, 0, bw / 2, H); x.clip();
    x.drawImage(back, W - bw / 2, (H - H * s) / 2, bw, H * s);
    x.drawImage(back, -bw / 2, (H - H * s) / 2, bw, H * s); x.restore();
  });
}

const glassMat = () => glassy(new MeshPhysicalMaterial({ vertexColors: true, roughness: .05, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.1, bumpMap: waveTex(), bumpScale: 1.2 }), .5, .1);
const capMat = (white) => new MeshPhysicalMaterial({ color: white ? 0xf0eeea : 0x0b0a0a, roughness: .3, clearcoat: .7, clearcoatRoughness: .14, bumpMap: grainTex(), bumpScale: .35 });
// винилов етикет: ситна хартиена зърнистост и меко отразяване
const labelMat = map => new MeshPhysicalMaterial({ map, roughness: .48, clearcoat: .8, clearcoatRoughness: .13, bumpMap: grainTex(), bumpScale: .4 });
// етикетът има дебелина: леко заоблен горен и долен ръб
const labelGeo = (r, h, seg) => {
  const g = lathe([[r - .012, -h / 2 - .004], [r, -h / 2 + .012], [r, 0], [r, h / 2 - .012], [r - .012, h / 2 + .004]], seg, -Math.PI), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setY(i, Math.min(1, Math.max(0, p.getY(i) / h + .5)));
  return g;
};

function lathe(pts, seg = 96, from = 0) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg, from); }
// заоблен профил между точките
function smooth(pts, n = 60, t = .5) {
  return new THREE.CatmullRomCurve3(pts.map(p => new Vector3(p[0], p[1], 0)), false, 'catmullrom', t).getPoints(n).map(v => [Math.max(0, v.x), v.y]);
}
function tint(geo, fn) {
  const p = geo.attributes.position, a = new Float32Array(p.count * 3), c = new Color();
  for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i)); a.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
const step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// капачка с фини ребра и заоблен горен ръб, както на истинската
function ribbed(r, y0, y1, ribs, depth, seg) {
  const top = Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI / 2; return [r - .13 + .13 * Math.cos(a), y1 - .13 + .13 * Math.sin(a)]; });
  const g = lathe([[0, y0], [r - .02, y0], [r, y0 + .02], [r, y0 + .1], [r, y0 + .16], [r, (y0 + y1) / 2], ...top, [r - .2, y1 + .004], [r - .24, y1 - .02], [0, y1 - .02]], seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), rr = Math.hypot(x, z);
    if (rr < r - .1 || y < y0 + .13) continue;
    const s = Math.cos(Math.atan2(z, x) * ribs), f = 1 - depth * step(.15, .8, s) * step(y1 + .02, y1 - .12, y) / rr;
    p.setX(i, x * f); p.setZ(i, z * f);
  }
  g.computeVertexNormals();
  return g;
}

export const bottle = p => fixed(33, () => makeBottle(p));
function makeBottle(p) {
  const g = new Group(), amber = new Color('#c8690f'), dark = new Color('#1a0903'), oil = new Color('#5a2206');
  const body = tint(lathe([[0, .07], [.55, .06], ...smooth([[.8, 0], [.94, .05], [1, .2]], 12), ...Array.from({ length: 14 }, (_, i) => [1, .3 + i * .2]),
    ...smooth([[1, 2.98], [.99, 3.12], [.9, 3.29], [.74, 3.39], [.6, 3.46]], 26), [.55, 3.6], [.55, 4.18], [.52, 4.22], [.44, 4.22], [.43, 4.1], [0, 4.1]], env.low ? 72 : 128),
    (c, x, y) => { c.copy(dark).lerp(oil, .5 * step(.34, .1, y)); c.lerp(oil, step(2.76, 2.8, y)); c.lerp(amber, step(2.9, 2.93, y) * (1 - .6 * step(3.2, 3.42, y))); });
  g.add(shadow(new Mesh(body, glassMat())));
  const label = new Mesh(labelGeo(LABEL_R, LABEL_H, 96), labelMat(labelTexture(p, 2 * Math.PI * LABEL_R, LABEL_H)));
  label.position.y = .4 + LABEL_H / 2; label.receiveShadow = true;
  g.add(label);
  // долният пръстен на капачката остава на гърлото
  g.add(shadow(new Mesh(lathe([[.56, 3.44], [.74, 3.44], [.775, 3.47], [.775, 3.52], [.755, 3.55], [.75, 3.84], [.785, 3.88], [.79, 3.95], [.77, 3.985], [.56, 3.99]], 96), capMat())));
  // капкомерът в гърлото
  g.add(new Mesh(lathe([[.44, 4.2], [.4, 4.235], [.2, 4.2], [.14, 4.26], [.07, 4.27], [.05, 4.16], [0, 4.16]], 48), new MeshPhysicalMaterial({ color: 0xf1ede4, roughness: .35, clearcoat: .5 })));
  const cap = new Group();
  cap.add(shadow(new Mesh(ribbed(.765, 3.98, 5.06, 38, .05, env.low ? 228 : 380), capMat())));
  g.add(cap);
  Object.assign(g.userData, { cap, label, mouth: 4.22, height: 5.06 });
  return g;
}

export const rollOn = p => fixed(34, () => makeRollOn(p));
function makeRollOn(p) {
  const g = new Group(), kids = p.m === 'kids', dark = new Color('#1c0b04'), amber = new Color('#c0620f');
  const r = .62;
  const body = tint(lathe([[0, .05], [.4, .04], ...smooth([[.5, 0], [.58, .04], [r, .16]], 8), ...Array.from({ length: 14 }, (_, i) => [r, .22 + i * .25]),
    ...smooth([[r, 3.5], [.6, 3.6], [.52, 3.68], [.46, 3.72]], 10), [.45, 3.95], [0, 3.95]], 96),
    (c, x, y) => c.copy(dark).lerp(amber, step(3.27, 3.34, y)));
  g.add(shadow(new Mesh(body, glassMat())));
  const lh = 3.0, label = new Mesh(labelGeo(r + .01, lh, 80), labelMat(labelTexture(p, 2 * Math.PI * r, lh, kids)));
  label.position.y = .24 + lh / 2; label.receiveShadow = true;
  g.add(label);
  g.add(shadow(new Mesh(lathe([[.4, 3.72], [.47, 3.74], [.47, 3.98], [.42, 4.04], [.34, 4.05]], 48), new MeshPhysicalMaterial({ color: 0xf3f1ec, roughness: .3, clearcoat: .4 }))));
  const ball = new Mesh(new THREE.SphereGeometry(.36, 40, 28), new MeshPhysicalMaterial({ color: 0xd8dde0, metalness: 1, roughness: .08 }));
  ball.position.y = 4.05; g.add(ball);
  const cap = new Group();
  cap.add(shadow(new Mesh(lathe([[0, 3.74], [.6, 3.74], [.615, 3.76], [.617, 3.8], [.617, 5.19], ...Array.from({ length: 6 }, (_, i) => { const a = i / 5 * 1.57; return [.517 + .1 * Math.cos(a), 5.19 + .1 * Math.sin(a)]; }), [0, 5.3]], 96), capMat(kids))));
  g.add(cap);
  Object.assign(g.userData, { cap, label, mouth: 4.4, height: 5.29 });
  return g;
}

/* ---------- капка ---------- */
export function drop() {
  const pts = Array.from({ length: 41 }, (_, i) => { const t = i / 40 * Math.PI; return [.2 * Math.sin(t) * Math.pow(Math.sin(t / 2), 1.6), -.27 * Math.cos(t) * -1]; });
  const m = new Mesh(lathe(pts.reverse(), 64), glassy(new MeshPhysicalMaterial({ color: 0xf2a53a, roughness: .02, clearcoat: 1, transparent: true, opacity: .9, emissive: 0x9a4a00, emissiveIntensity: .25, envMapIntensity: 1.6 }), .45, .45));
  m.castShadow = true;
  return m;
}

/* ---------- листа и клонки ---------- */
function leaf(len, wid, { bend = .25, cup = .25, serr = 0, tip = 1, vein = .8, base = '#4f8a35', light = '#8fbf5c', n = 14, m = 8, wave = .05, puff = 0 } = {}) {
  const pos = [], col = [], uv = [], idx = [], a = new Color(base), b = new Color(light), c = new Color(), old = new Color('#a98f3f'), ph = rnd() * 6.28, twist = between(-.22, .22);
  for (let i = 0; i <= n; i++) {
    const u = i / n, w = wid * Math.pow(Math.sin(Math.PI * Math.pow(u, tip === 1 ? .8 : tip)), .85) * (1 + serr * ((i % 2) - .5));
    for (let j = 0; j <= m; j++) {
      const v = j / m * 2 - 1, x = v * w, z = bend * len * u * u * .6 - cup * w * v * v + wave * wid * Math.sin(u * 9 + ph + v * 1.3) * v * v + puff * w * Math.abs(Math.sin((u * 11 - Math.abs(v) * 1.9) * Math.PI / 2)) * Math.sin(Math.min(1, Math.abs(v) * 1.15) * Math.PI), t = twist * u;
      pos.push(x * Math.cos(t) - z * Math.sin(t), u * len * (1 - bend * bend * .3 * u), z * Math.cos(t) + x * Math.sin(t));
      c.copy(a).lerp(b, Math.max(0, 1 - Math.abs(v) * 5) * vein * .35 + Math.abs(v) * .24 + u * .15);
      if (vein) c.lerp(old, .3 * Math.pow(u, 5) + .12 * Math.pow(Math.abs(v), 6));
      col.push(c.r, c.g, c.b); uv.push(.015 + .77 * j / m, u);
      if (i < n && j < m) { const k = i * (m + 1) + j; idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); g.userData.leaf = true;
  return g;
}
const stem = (c, r, color, seg = 24) => [new THREE.TubeGeometry(c, seg, r, 7), color];

// клонка: стъбло и листа по него
function sprig({ height = 4, lean = .5, pairs = 7, make, from = .12, spread = .95, cross = true, r = .035, color = '#6d8f43', size = u => 1 - u * .55, single = false, crown = 4 }) {
  const c = curve([[0, 0, 0], [lean * .2, height * .4, .05], [lean * .6, height * .75, -.05], [lean, height, .1]]);
  const parts = [stem(c, r, color)], up = new Vector3();
  for (let i = 0; i < pairs; i++) {
    const u = from + (1 - from) * (i + .5) / pairs, p = c.getPoint(u), t = c.getTangent(u);
    const base = cross ? (i % 2) * Math.PI / 2 : rnd() * 6.28;
    for (const side of single ? [0] : [0, Math.PI]) {
      const a = base + side + between(-.3, .3) + .5;
      const dir = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(spread).add(up.copy(t).multiplyScalar(1 - spread * .55)).normalize();
      const g = make(), z = new Vector3(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize(), xx = new Vector3().crossVectors(dir, z);
      const m4 = new THREE.Matrix4().makeBasis(xx, dir, z), s = size(u) * between(.85, 1.1);
      g.applyMatrix4(m4.scale(new Vector3(s, s, s)).setPosition(p));
      parts.push([g, null, between(.8, 1.14)]);
    }
  }
  // млади листа на върха: по-малки, по-светли и почти изправени
  const top = c.getPoint(1), up1 = c.getTangent(1);
  for (let i = 0; i < crown; i++) {
    const a = i / crown * 6.283 + .4, d = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(i % 2 ? .35 : .7).add(up1).normalize();
    parts.push([place(make(), top, d, Math.PI / 2 - a, size(1) * (i % 2 ? .45 : .7)), null, 1.22]);
  }
  return parts;
}
const mesh = (parts, mat = matte()) => shadow(new Mesh(merge(parts, mat.userData.rawUv), mat));

function spikeSprig(h, lean, color) {      // лавандула, градински чай
  const c = curve([[0, 0, 0], [lean * .15, h * .4, 0], [lean * .5, h * .75, .05], [lean, h, 0]]), k = new Color(color), hsl = k.getHSL({});
  const parts = [stem(c, .026, '#7d9a55')], hue = (a, dl, ds = 0) => new Color().setHSL(hsl.h + a, Math.max(0, Math.min(1, hsl.s + ds)), Math.max(.05, Math.min(.92, hsl.l + dl)));
  // чашка: тясна, оребрена, сивкава в основата; от нея се подава цветчето
  const calyx = tint(lathe([[.012, 0], [.038, .03], [.052, .1], [.05, .17], [.034, .215], [.004, .2]], env.low ? 5 : 7), (q, x, y) => q.setRGB(.62, .68, .6).lerp(new Color(1, 1, 1), step(.02, .13, y)));
  const lobe = leaf(.13, .055, { base: '#ffffff', light: '#ffffff', cup: .3, bend: .7, vein: 0, n: 3, m: 2, tip: 1.2 });
  for (let i = 0; i < 12; i++) {
    const u = .57 + .43 * i / 11 - (i === 0 ? .07 : 0), n = i > 9 ? 6 : 10, s = (1.3 - Math.abs(i - 4.5) * .055) * between(.93, 1.05);
    for (let j = 0; j < n; j++) {
      const p = c.getPoint(Math.min(1, u + between(-.008, .008))), t = c.getTangent(u), a = j / n * 6.28 + i * .63 + between(-.12, .12), out = new Vector3(Math.cos(a), 0, Math.sin(a));
      const dir = out.clone().multiplyScalar(between(.7, 1)).add(t), q = p.addScaledVector(out, .045 * s), z = s * between(.85, 1.12);
      parts.push([place(calyx, q, dir, 0, z), hue(between(-.02, .015), between(-.14, .02), -.12)]);
      if (rnd() < .5 && i < 11) for (let e = 0; e < 3; e++) parts.push([place(lobe, q.clone().addScaledVector(dir.clone().normalize(), .17 * z), dir.clone().multiplyScalar(.55).add(new Vector3(Math.cos(e * 2.1 + a), .2, Math.sin(e * 2.1 + a))), e * 2, between(.8, 1.15)), hue(between(0, .025), between(.06, .2))]);
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = c.getPoint(.06 + i * .08), a = i * 2.4;
    parts.push([place(leaf(1.1, .07, { base: '#7c9a63', light: '#a9c08c', m: 4 }), p, new Vector3(Math.cos(a) * .5, 1, Math.sin(a) * .5), a), null, between(.8, 1.1)]);
  }
  return mesh(parts, budMat());
}

function needles(h, lean, { len = .5, wid = .035, per = 5, rows = 26, base = '#3f6b3a', light = '#86a86a', wood = '#7a5a3a' } = {}) {
  const c = curve([[0, 0, 0], [lean * .2, h * .4, .1], [lean * .6, h * .75, 0], [lean, h, .1]]);
  const parts = [stem(c, .045, wood)], nd = leaf(len, wid, { base, light, cup: .4, n: 4, m: 2 });
  for (let i = 0; i < rows; i++) {
    const u = .08 + .92 * i / (rows - 1), p = c.getPoint(u), t = c.getTangent(u);
    for (let j = 0; j < per; j++) {
      const a = j / per * 6.28 + i * 1.1;
      parts.push([place(nd, p, new Vector3(Math.cos(a), 0, Math.sin(a)).add(t.clone().multiplyScalar(.75)), a, (1.1 - u * .4) * between(.8, 1.15)), null, between(.68, 1.2) + u * .1]);
    }
  }
  return mesh(parts);
}

function conifer(h, lean) {                // иглолистна клонка с разклонения
  const g = new Group(), main = needles(h, lean, { len: .5, wid: .03, per: 6, rows: 30, base: '#28573d', light: '#6f9f78' });
  g.add(main);
  for (let i = 0; i < 4; i++) {
    const s = needles(h * .42, .3, { len: .42, wid: .028, per: 5, rows: 14, base: '#28573d', light: '#6f9f78' });
    s.position.set(lean * (.1 + i * .16), h * (.28 + i * .15), 0);
    s.rotation.z = (i % 2 ? 1 : -1) * .95; s.rotation.y = between(-.4, .4);
    g.add(s);
  }
  return g;
}

/* ---------- цитруси ---------- */
const peel = once(() => sheet(1024, 512, (x, w, h) => {
  cloud(x, w, h, { from: 8, to: 32, mid: 165, amp: 45 });
  for (let i = 0; i < 5200; i++) {
    const X = rt() * w, Y = rt() * h, q = rb(1.6, 4), g = x.createRadialGradient(X, Y, 0, X, Y, q);
    g.addColorStop(0, `rgba(30,30,30,${rb(.35, .8)})`); g.addColorStop(1, 'rgba(120,120,120,0)'); x.fillStyle = g; x.fillRect(X - q, Y - q, q * 2, q * 2);
  }
}, { rx: 2 }));
// цветът на кората: петна, пори и зеленикав оттенък към дръжката
const peelMap = rind => canvasTexture(512, 256, (x, w, h) => {
  cloud(x, w, h, { from: 4, to: 64, mid: 246, amp: 16 });
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(${rt() > .4 ? '120,60,0' : '255,255,220'},${rb(.05, .16)})`; x.beginPath(); x.arc(rt() * w, rt() * h, rb(.6, 1.7), 0, 7); x.fill(); }
  x.globalCompositeOperation = 'multiply'; x.fillStyle = rind; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'source-over';
  let g = x.createLinearGradient(0, 0, 0, h * .2); g.addColorStop(0, 'rgba(96,120,30,.65)'); g.addColorStop(1, 'rgba(120,140,40,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(110,64,20,${rb(.12, .3)})`; x.beginPath(); x.ellipse(rt() * w, rt() * h, rb(1, 5), rb(1, 3), rt() * 3, 0, 7); x.fill(); }
});
function fruitGeo(r, long, a = 0, b = Math.PI) {
  const g = new THREE.SphereGeometry(r, 72, 48, 0, Math.PI * 2, a, b), p = g.attributes.position, s = rnd() * 6;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / r;
    p.setY(i, p.getY(i) * (1 + long * .22) + long * Math.sign(y) * Math.pow(Math.abs(y), 9) * .2 * r);
    // плодът не е идеално кълбо; хлътва леко около дръжката
    const X = p.getX(i), Z = p.getZ(i), an = Math.atan2(Z, X), eq = b < 3 ? step(0, .3, Math.abs(y)) : 1, f = 1 + eq * (.014 * Math.sin(an * 2 + s) * Math.cos(y * 3) + .009 * Math.sin(an * 5 + s * 2 + y * 4));
    p.setX(i, X * f); p.setZ(i, Z * f);
    if (!long && y > .9) p.setY(i, p.getY(i) - r * .06 * step(.9, 1, y));
  }
  g.computeVertexNormals();
  return g;
}
function cutTexture(rind, flesh) {
  const f = new Color(flesh), hex = (to, k) => '#' + f.clone().lerp(new Color(to), k).getHexString(), lite = hex('#fff', .14), deep = hex('#c84a00', .24);
  const paint = bump => (x, S) => {
    const c = S / 2, k = S / 512, seed = [];
    x.fillStyle = bump ? '#888' : rind; x.fillRect(0, 0, S, S);
    const pith = x.createRadialGradient(c, c, 200 * k, c, c, 250 * k); pith.addColorStop(0, bump ? '#b8b8b8' : '#fff7e2'); pith.addColorStop(.72, bump ? '#b0b0b0' : '#fdf0cf'); pith.addColorStop(1, bump ? '#888' : rind);
    x.fillStyle = pith; x.beginPath(); x.arc(c, c, 247 * k, 0, 7); x.fill();
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.283 + .05 + .02 * Math.sin(i * 7), a1 = (i + 1) / n * 6.283 - .05 + .02 * Math.sin(i * 5 + 2), m = (a0 + a1) / 2, at = (a, q) => [c + Math.cos(a) * q * k, c + Math.sin(a) * q * k];
      x.save(); x.beginPath(); x.moveTo(...at(m, 22)); x.lineTo(...at(a0 + .02, 196)); x.quadraticCurveTo(...at(a0 + .02, 217), ...at(a0 + .1, 219)); x.lineTo(...at(m, 221)); x.lineTo(...at(a1 - .1, 219)); x.quadraticCurveTo(...at(a1 - .02, 217), ...at(a1 - .02, 196)); x.closePath();
      const gr = x.createRadialGradient(c, c, 20 * k, c, c, 222 * k);
      if (bump) x.fillStyle = '#707070'; else { gr.addColorStop(0, lite); gr.addColorStop(.3, flesh); gr.addColorStop(.92, deep); gr.addColorStop(1, lite); x.fillStyle = gr; }
      x.fill(); x.clip();
      // сокови торбички: издължени капки, насочени към средата
      for (let j = 0; j < 95; j++) {
        const a = a0 + (a1 - a0) * rt(), q = 40 + 185 * Math.sqrt(rt()), l = rb(16, 40) * k, w = rb(3.5, 7.5) * k, [X, Y] = at(a, q);
        x.save(); x.translate(X, Y); x.rotate(a + rb(-.12, .12));
        const g = x.createLinearGradient(-l, 0, l * .6, 0), al = rb(.25, .6);
        if (bump) { g.addColorStop(0, 'rgba(110,110,110,0)'); g.addColorStop(1, `rgba(235,235,235,${al})`); } else { const v = rt() > .84 ? '255,255,240' : (f.clone().multiplyScalar(.8).getStyle().match(/\d+/g) || []).slice(0, 3).join(); g.addColorStop(0, `rgba(${v},0)`); g.addColorStop(1, `rgba(${v},${al * .7})`); }
        x.fillStyle = g; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(l * .2, -w * 1.5, l * .6, 0); x.quadraticCurveTo(l * .2, w * 1.5, -l, 0); x.fill();
        x.strokeStyle = bump ? 'rgba(30,30,30,.4)' : 'rgba(255,255,255,.2)'; x.lineWidth = k; x.stroke(); x.restore();
      }
      x.restore();
    }
    x.fillStyle = bump ? '#aaa' : '#fff4d8'; x.beginPath(); x.arc(c, c, 13 * k, 0, 7); x.fill();
  };
  const map = canvasTexture(768, 768, paint(false)), bumpMap = canvasTexture(768, 768, paint(true)); bumpMap.colorSpace = THREE.NoColorSpace;
  return { map, bumpMap };
}
export function citrusParts(rind, flesh = rind, long = 0) {
  const skin = () => new MeshPhysicalMaterial({ map: rindMap, roughness: .44, clearcoat: .4, clearcoatRoughness: .3, bumpMap: peel(), bumpScale: 3.2, emissive: rind, emissiveIntensity: .13 }), rindMap = peelMap(rind);
  const cut = alive(new MeshPhysicalMaterial({ ...cutTexture(rind, flesh), bumpScale: 2.4, roughness: .3, clearcoat: .8, clearcoatRoughness: .12, emissive: flesh, emissiveIntensity: .07 }), { back: .5, tint: [1, .9, .5] });
  const whole = new Group();
  whole.add(shadow(new Mesh(fruitGeo(.95, long), skin())));
  const lf = mesh([[place(leaf(1.15, .34, { base: '#2f6b2a', light: '#7fae4f' }), new Vector3(0, .98 + long * .3, 0), new Vector3(.8, .55, .4), .4)],
    [place(leaf(.95, .28, { base: '#2f6b2a', light: '#7fae4f' }), new Vector3(0, .98 + long * .3, 0), new Vector3(-.7, .5, .5), -.4)],
    stem(curve([[0, .9 + long * .25, 0], [.02, 1.1 + long * .3, 0], [.08, 1.28 + long * .3, .02]]), .045, '#6b5a34', 6)]);
  // звездичката около дръжката
  whole.add(mesh(Array.from({ length: 5 }, (_, i) => { const a = i * 1.257; return [ray(leaf(.16, .06, { base: '#5d7a34', light: '#8fa559', n: 4, m: 2 }), new Vector3(0, .9 + long * .3, 0), a, .12)]; })));
  whole.add(lf);
  const half = new Group();
  half.add(shadow(new Mesh(fruitGeo(.95, long, Math.PI / 2, Math.PI / 2), skin())));
  const face = new Mesh(new THREE.CircleGeometry(.95, 56), cut); face.rotation.x = -Math.PI / 2; half.add(face);
  const slice = shadow(new Mesh(new THREE.CylinderGeometry(.9, .9, .14, 72), [skin(), cut, cut]));
  return { whole, half, slice };
}

/* ---------- цветя ---------- */
// роза: венчелистчета, които се обвиват едно около друго
function rose(color) {
  const parts = [], base = new Color(color).multiplyScalar(.7), edge = new Color(color).lerp(new Color('#ff5f80'), .15), c = new Color(), n = 12, m = 14;
  [[5, .78, 1.75, .5, .34], [5, .6, 1.75, .66, .2], [4, .44, 2.1, .78, .11], [3, .29, 2.7, .84, .05], [2, .16, 4, .86, 0]].forEach(([count, R, span, h, flare], k) => {
    for (let q = 0; q < count; q++) {
      const pos = [], col = [], uv = [], idx = [], a0 = q / count * 6.283 + k * .9 + between(-.12, .12), ph = rnd() * 6, hh = h * between(.93, 1.06);
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const u = i / n, v = j / m * 2 - 1, a = a0 + v * span / 2 * (.45 + .55 * Math.sin(Math.min(1, u * 1.35) * 1.571));
        const rr = R * Math.pow(u, .55) * (1 + .07 * v) + flare * Math.pow(u, 5) * (1 + .3 * Math.sin(v * 3 + ph)) + .014 * Math.sin(v * 7 + ph) * u;
        pos.push(Math.cos(a) * rr, hh * u * (1 - .2 * Math.pow(Math.abs(v), 3)) - flare * .35 * Math.pow(u, 7), Math.sin(a) * rr);
        c.copy(base).lerp(edge, .25 + .75 * Math.pow(u, 3)); col.push(c.r, c.g, c.b); uv.push(.015 + .77 * j / m, u);
        if (i < n && j < m) { const t = i * (m + 1) + j; idx.push(t, t + m + 1, t + 1, t + 1, t + m + 1, t + m + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals(); g.userData.leaf = true; parts.push([g, null, between(.9, 1.08) * (1 - k * .06)]);
    }
  });
  const o = mesh(parts, alive(petalMat(), { back: .55, tint: [1, .6, .6], fuzz: .05 })); o.scale.setScalar(.78);
  return o;
}
function blossom(color, { petals = 5, len = .85, wid = .42, rows = 1, heart = '#f0c63a' } = {}) {
  const parts = [], c = new Color(color), l = c.clone().lerp(new Color('#fff'), .4), d = c.clone().multiplyScalar(.95);
  for (let r = 0; r < rows; r++) for (let i = 0; i < petals; i++) {
    const a = i / petals * 6.283 + r * Math.PI / petals + between(-.06, .06);
    parts.push([ray(leaf(len * (1 - r * .16), wid * 1.05 * (1 - r * .1), { base: d, light: l, bend: -.3, cup: -.16, tip: 1.75, vein: 0, n: 18, m: 10, wave: .1 }), new Vector3(0, r * .03, 0), a, .28 + r * .34 + between(-.05, .05)), null, between(.9, 1.06)]);
  }
  for (let i = 0; i < 26; i++) {   // тичинки
    const a = i * 2.4, q = .03 + Math.sqrt(i) * .03, e = new Vector3(Math.cos(a) * q * 1.6, .16 + rnd() * .14, Math.sin(a) * q * 1.6);
    parts.push([new THREE.TubeGeometry(new THREE.LineCurve3(new Vector3(0, .02, 0), e), 1, .007, 4), '#f3e7a8'], [place(new THREE.SphereGeometry(.027, 6, 5).scale(1, 1.5, 1), e, new Vector3(Math.cos(a), 1, Math.sin(a))), heart, between(.8, 1.1)]);
  }
  return mesh(parts, petalMat());
}
function daisy(color, h, lean) {
  const g = new Group(), parts = [], n = 15, c = curve([[0, 0, 0], [lean * .3, h * .5, 0], [lean, h, .15]]);
  const head = [], cc = new Color(color), yellow = color.toLowerCase() === '#f0b91f' || color === '#3f6fc4';
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; head.push([ray(leaf(.5, .1, { base: cc.clone().multiplyScalar(.92), light: cc.clone().lerp(new Color('#fff'), .3), bend: .1, cup: .2, tip: 1.3, n: 6 }), new Vector3(Math.cos(a) * .14, 0, Math.sin(a) * .14), a, between(-.05, .2)), null, between(.9, 1.05)]); }
  // средата е от много малки цветчета, подредени в спирала
  head.push([new THREE.SphereGeometry(.19, 16, 10).scale(1, .55, 1), '#b9780f']);
  const dot = new THREE.SphereGeometry(.026, 5, 4).scale(1, 1.5, 1);
  for (let i = 0; i < 90; i++) { const a = i * 2.4, q = Math.sqrt(i / 90), y = Math.sqrt(1 - q * q * .96); head.push([place(dot, new Vector3(Math.cos(a) * q * .2, y * .115, Math.sin(a) * q * .2), new Vector3(Math.cos(a) * q, y, Math.sin(a) * q)), yellow ? color : '#f2b01e', between(.72, 1.15)]); }
  const hm = mesh(head, petalMat()); hm.position.copy(c.getPoint(1)); hm.rotation.set(1.0, 0, -lean * .3);
  parts.push(stem(c, .03, '#6f9448'));
  for (let i = 0; i < 6; i++) { const u = .15 + i * .11, a = i * 2.4; parts.push([place(leaf(.7, .06, { base: '#5d8a45', light: '#93b86c' }), c.getPoint(u), new Vector3(Math.cos(a), .8, Math.sin(a)), a)]); }
  g.add(mesh(parts), hm);
  return g;
}

/* ---------- смоли, корени, подправки, дърво ---------- */
function lump(r, rough, seed) {
  const g = new THREE.SphereGeometry(r, r < .2 ? 14 : 48, r < .2 ? 10 : 34), p = g.attributes.position, v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) + .5 * Math.sin(v.z * 5.3 + seed * 3) * Math.sin(v.x * 4.7 + seed);
    v.multiplyScalar(r * (1 + rough * n)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
// смолата е полупрозрачна, с бял прашец по издутините
const dust = once(() => sheet(512, 256, (x, w, h) => { cloud(x, w, h, { from: 8, to: 128, mid: 225, amp: 44 }); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,250,235,${rb(.1, .5)})`; x.beginPath(); x.arc(rt() * w, rt() * h, rb(.5, 2.4), 0, 7); x.fill(); } }, { color: true }));
function resin(color, r, seed) {
  return shadow(new Mesh(lump(r, .15, seed), alive(new MeshPhysicalMaterial({ map: dust(), color: color === '#e0a044' ? '#efc47c' : color, roughness: .6, clearcoat: .22, clearcoatRoughness: .4, clearcoatRoughnessMap: noiseTex(), bumpMap: noiseTex(), bumpScale: 2.2, roughnessMap: noiseTex(), emissive: color, emissiveIntensity: .13 }), { back: .9, tint: [1.3, .9, .5], fuzz: .3 })));
}
function ginger(color) {
  const g = new Group(), m = new MeshStandardMaterial({ color, roughness: .82, map: barkMap(), bumpMap: noiseTex(), bumpScale: 4 });
  [[0, 0, 0, .55, 1.5], [.95, .12, .1, .42, 1.2], [-.95, .1, .05, .4, 1.15], [.45, .5, .05, .3, 1.5], [-.5, .45, .1, .28, 1.4], [1.5, .4, .1, .25, 1.4]].forEach(([x, y, z, r, s], i) => {
    const k = shadow(new Mesh(lump(r, .1, i * 2 + 1), m)); k.position.set(x, y, z); i > 2 ? k.scale.set(.9, s, .9) : k.scale.set(s, 1, 1); k.rotation.z = between(-.35, .35); g.add(k);
    for (let j = 0; j < 3; j++) { const t = new Mesh(new THREE.TorusGeometry(r * .97, .016, 5, 40), new MeshStandardMaterial({ color: new Color(color).multiplyScalar(.6), roughness: .9 })); i > 2 ? t.rotation.x = Math.PI / 2 : t.rotation.y = Math.PI / 2; const e = (j - 1) * .4; i > 2 ? t.position.y = e * r : t.position.x = e * r; t.scale.setScalar(Math.sqrt(1 - e * e)); k.add(t); }
  });
  return g;
}
// гладки нормали и при слепени върхове, но с остър ръб при по-голям ъгъл
function smoothNormals(g, limit = .5) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map(), out = new Float32Array(p.count * 3), v = new Vector3(), a = new Vector3(), b = new Vector3();
  const key = i => `${Math.round(p.getX(i) * 1e3)},${Math.round(p.getY(i) * 1e3)},${Math.round(p.getZ(i) * 1e3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(n, i); v.set(0, 0, 0); for (const j of map.get(key(i))) { b.fromBufferAttribute(n, j); if (a.dot(b) > limit) v.add(b); } v.normalize(); out.set([v.x, v.y, v.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}
function cinnamonStick(len) {
  const s = new THREE.Shape(), n = 40, out = [], inn = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * Math.PI * 1.45, r = .23 * (1 - t * .55); out.push([-.2 + r * Math.cos(a), r * Math.sin(a)]); inn.push([-.2 + (r - .045) * Math.cos(a), (r - .045) * Math.sin(a)]); }
  const right = [...out, ...inn.reverse()].map(([x, y]) => [x + .02, y]);
  const make = f => {
    const sh = new THREE.Shape(right.map(([x, y]) => new THREE.Vector2(f * x, y))), g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, steps: 14 }), p = g.attributes.position, uv = g.attributes.uv, k = rnd() * 9;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 1 + .035 * Math.sin(z * 2.3 + k) + .02 * Math.sin(z * 6.1 + k * 2);
      uv.setXY(i, Math.atan2(y, x + f * .2) * .32 + k, z * .22); p.setXYZ(i, x * w, y * w + .02 * Math.sin(z * 1.4 + k), z);
    }
    g.deleteAttribute('normal'); const q = smoothNormals(g); return q;
  };
  return mesh([[make(1).translate(.0, 0, -len / 2), '#b8703c'], [make(-1).translate(0, 0, -len / 2), '#a96231']], barkMat({ side: THREE.DoubleSide }));
}
function starAnise() {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.283, d = new Vector3(Math.cos(a), .12, Math.sin(a));
    parts.push([place(leaf(.62, .15, { base: '#7a3f1c', light: '#b06a35', cup: -1.5, bend: .3 }), new Vector3(), d, Math.PI / 2 - a)]);
    parts.push([place(new THREE.SphereGeometry(.075, 10, 8).scale(1, 1.4, .8), d.clone().multiplyScalar(.32).setY(.09), d), '#c98a3e']);
  }
  return mesh(parts, barkMat({ side: THREE.DoubleSide, roughness: .6 }));
}
function clove() {
  const parts = [[lathe([[0, 0], [.05, .02], [.07, .25], [.11, .5], [.12, .58], [0, .6]], 10), '#5b2e18'], [new THREE.SphereGeometry(.11, 12, 8).translate(0, .69, 0), '#8a4a26']];
  for (let i = 0; i < 4; i++) { const a = i * 1.571; parts.push([place(new THREE.ConeGeometry(.055, .24, 5), new Vector3(Math.cos(a) * .13, .63, Math.sin(a) * .13), new Vector3(Math.cos(a), .8, Math.sin(a))), '#4f2714']); }
  return mesh(parts, barkMat());
}
function logSlice(r, h, px = 512) {
  const rings = canvasTexture(px, px, x => {
    x.scale(px / 512, px / 512);
    x.fillStyle = '#e2bd8a'; x.fillRect(0, 0, 512, 512);
    for (let i = 26; i > 0; i--) { x.strokeStyle = i % 4 ? 'rgba(150,92,45,.38)' : 'rgba(120,66,28,.62)'; x.lineWidth = between(1.5, 5); x.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.283, q = i * 9 + 5 * Math.sin(t * 3 + i * .15) + 3 * Math.sin(t * 5 + 1); x.lineTo(256 + q * Math.cos(t), 256 + q * Math.sin(t)); } x.stroke(); }
    // влакна от сърцевината навън, пукнатини и по-тъмна ивица при кората
    for (let i = 0; i < 900; i++) { const a = rt() * 6.283, q = rb(10, 240), l = rb(6, 26); x.strokeStyle = `rgba(${rt() > .5 ? '110,62,25' : '255,232,190'},${rb(.06, .22)})`; x.lineWidth = 1; x.beginPath(); x.moveTo(256 + q * Math.cos(a), 256 + q * Math.sin(a)); x.lineTo(256 + (q + l) * Math.cos(a), 256 + (q + l) * Math.sin(a)); x.stroke(); }
    for (const [a, q0, q1] of [[.5, 4, 170], [2.6, 10, 120], [4.4, 60, 215], [5.5, 6, 80]]) { x.strokeStyle = 'rgba(62,30,12,.75)'; for (let i = 0; i < 12; i++) { const t = i / 12, q = q0 + (q1 - q0) * t, e = (q1 - q0) / 12; x.lineWidth = 4.5 * (1 - t); x.beginPath(); x.moveTo(256 + q * Math.cos(a + .04 * Math.sin(i)), 256 + q * Math.sin(a + .04 * Math.sin(i))); x.lineTo(256 + (q + e) * Math.cos(a + .04 * Math.sin(i + 1)), 256 + (q + e) * Math.sin(a + .04 * Math.sin(i + 1))); x.stroke(); } }
    x.strokeStyle = 'rgba(92,52,26,.9)'; x.lineWidth = 15; x.beginPath(); x.arc(256, 256, 249, 0, 7); x.stroke();
  });
  const top = new MeshStandardMaterial({ map: rings, bumpMap: rings, bumpScale: 2.5, roughness: .8 }), g = new THREE.CylinderGeometry(r, r, h, 160, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), q = Math.hypot(x, z); if (q < r * .5) continue; const a = Math.atan2(z, x), f = 1 + .025 * Math.sin(a * 3) + .016 * Math.sin(a * 17 + p.getY(i) * 3) + .011 * Math.sin(a * 41 + p.getY(i) * 7); p.setX(i, x * f); p.setZ(i, z * f); }
  g.computeVertexNormals();
  return shadow(new Mesh(g, [new MeshStandardMaterial({ color: '#8a5c3a', roughness: .95, map: huskMap(), bumpMap: huskBump(), bumpScale: 7 }), top, top]));
}

/* ---------- композиция около шишето ---------- */
// Връща група; всяко дете е отделен предмет, който влиза и излиза със собствено закъснение.
export const flora = spec => fixed([...spec].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7) + 1, () => makeFlora(spec));
function makeFlora(spec) {
  const [kind, c1, c2] = spec.split(':'), g = new Group();
  const add = (o, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const h = new Group(); o.rotation.set(rx, ry, rz); o.scale.multiplyScalar(s); h.add(o); h.position.set(x, y, z); g.add(h); return h; };
  const mintLeaf = () => leaf(1.4, .5, { serr: .1, base: '#2b8a3c', light: '#86cf62', cup: .2, bend: .45, n: 26, m: 10, puff: .1 });
  const basilLeaf = () => leaf(1.35, .56, { base: '#3f9432', light: '#98d257', cup: .4, bend: .5, n: 22, m: 10, puff: .13 });
  const roundLeaf = () => leaf(1.05, .5, { base: '#5fa08f', light: '#b4dccb', cup: .3, bend: .2, tip: 1 });
  const greens = make => {
    add(mesh(sprig({ height: 4.6, lean: -1.3, pairs: 9, make })), -.7, 0, -1.1, 0, 0, .12);
    add(mesh(sprig({ height: 4.1, lean: 1.4, pairs: 9, make })), .75, 0, -1.2, 0, 0, -.12);
    add(mesh(sprig({ height: 3, lean: -.9, pairs: 7, make })), -1.35, 0, -.2, 0, .6, .3);
    add(mesh(sprig({ height: 2.7, lean: .9, pairs: 7, make })), 1.4, 0, -.1, 0, -.6, -.35);
    add(mesh([[make()], [make().rotateY(2.2).rotateZ(.9).translate(.2, 0, .1)]]), 1.5, .12, 1.3, -1.25, .5, 0, .8);
    add(mesh([[make()]]), -1.7, .1, 1.35, -1.3, .2, .6, .75);
  };
  switch (kind) {
    case 'citrus': {
      const lemon = c1 === '#fbd62b' ? 1 : c1 === '#7dbb35' ? .45 : 0, k = lemon === .45 ? .8 : lemon ? .9 : 1.08, f = citrusParts(c1, c2 || c1, lemon);
      add(f.whole, -1.95, .92 * k, -.35, .15, .3, lemon ? 1.15 : .22, k);
      add(f.half, 1.8, .9 * k, .3, 1.25, -.25, -.12, k);
      add(f.slice, -1.95, .8 * k, 1.25, 1.3, 0, .42, k * .86);
      const f2 = citrusParts(c1, c2 || c1, lemon);
      add(f2.whole, 1.15, .92 * k, -1.7, 0, 1.2, lemon ? 1.4 : -.3, k);
      add(f2.slice, 1.0, .1, 1.5, .05, 0, 0, k * .72);
      break;
    }
    case 'spike':
      for (let i = 0; i < 13; i += env.low ? 1.5 : 1) { const s = i - 6, x = s * .2; add(spikeSprig(between(4.3, 5.7) - Math.abs(s) * .16, s * .24, c1), x, 0, between(-1.7, -.85), 0, 0, -s * .035); }
      add(spikeSprig(2.7, .2, c1), 3.0, .2, 1.0, 0, .12, 1.42, .82);
      add(spikeSprig(2.5, -.2, c1), 2.75, .2, 1.5, 0, -.05, 1.5, .78);
      break;
    case 'mint': greens(mintLeaf); break;
    case 'basil': greens(basilLeaf); break;
    case 'eucalyptus': greens(roundLeaf); break;
    case 'needle':
      for (let i = 0; i < 7; i++) { const s = i - 3; add(needles(between(3.6, 5), s * .5, { rows: 24 }), s * .36, 0, between(-1.6, -.9), 0, 0, -s * .06); }
      add(needles(1.7, .2, { rows: 12 }), 1.2, .3, 1.2, 0, -.2, -1.42); break;
    case 'grass':
      for (let i = 0; i < 26; i++) { const s = (i / 25 - .5) * 2; add(mesh([[leaf(between(3.6, 5.6), .1, { bend: between(.15, .5), cup: 1, base: '#5f8f35', light: '#b4cf6a', tip: .5, n: 18 })]]), s * 1.3, 0, between(-1.6, -.8), 0, s * 1.3 + between(-.5, .5), -s * .28); } break;
    case 'conifer':
      add(conifer(4.6, -1.2), -.6, 0, -1.2, 0, 0, .28); add(conifer(4.3, 1.2), .7, 0, -1.3, 0, 0, -.3); add(conifer(2.7, -.5), -1.4, .1, -.2, 0, .5, .75, .9); add(conifer(2.5, .5), 1.4, .1, 0, 0, -.5, -.85, .9);
      for (let i = 0; i < 6; i++) { const b = shadow(new Mesh(new THREE.SphereGeometry(.17, 20, 14), alive(new MeshStandardMaterial({ color: '#46538a', roughness: .7, bumpMap: noiseTex(), bumpScale: 2 }), { fuzz: .5 }))); add(b, [1.5, 1.85, 1.6, -1.5, -1.9, -1.2][i], .17, [1.2, 1.35, 1.65, 1.3, 1.15, 1.7][i]); } break;
    case 'log':
      add(logSlice(1.15, .42), -1.85, .21, -.4); add(logSlice(.85, .36), -1.75, .6, -.45, 0, 1); add(logSlice(1.0, .34), 1.85, .98, -.5, 1.3, 0, -.2);
      add(conifer(4.2, 1), .5, 0, -1.5, 0, 0, -.25); add(conifer(4, -1), -.5, 0, -1.6, 0, 0, .22); break;
    case 'flower': {
      const o = c1 === '#d83a5e' ? {} : c1 === '#f2d23c' ? { petals: 6, len: 1.1, wid: .22 } : { petals: 5, rows: 2, len: .85, wid: .44 };
      const lf = () => leaf(1.2, .42, { base: '#2f6b35', light: '#7fae5a' }), flower = c1 === '#d83a5e' ? rose : blossom;
      add(flower(c1, o), -1.75, .75, .3, .9, .3, .35, 1.15); add(flower(c1, o), 1.75, .7, .55, .95, -.3, -.3, 1.05); add(flower(c1, o), -1.25, 2.6, -1.1, .9, 0, .4); add(flower(c1, o), 1.35, 3.3, -1.2, .9, 0, -.4, 1.1); add(flower(c1, o), 2.35, 1.7, -.9, .9, 0, -.5, .85); add(flower(c1, o), -2.4, 1.75, -1, .9, 0, .5, .8);
      add(mesh(sprig({ height: 3.6, lean: 1.2, pairs: 5, make: lf })), .5, 0, -1.5, 0, 0, -.1); add(mesh(sprig({ height: 3, lean: -1.2, pairs: 5, make: lf })), -.5, 0, -1.5, 0, 0, .12); add(mesh([[lf()]]), 1.2, .08, 1.6, -1.4, 0, -.9); break;
    }
    case 'daisy': for (let i = 0; i < 9; i++) { const s = i - 4; add(daisy(c1, between(2.9, 4.9), s * .36), s * .3, 0, between(-1.6, -.7), 0, 0, -s * .06, 1.1); } add(daisy(c1, 1.5, .2), 2.8, .2, 1.1, 0, .2, 1.35, 1.1); break;
    case 'resin':
      [[-1.75, .5, .1, .62], [-1.25, .3, 1.2, .38], [-2.3, .28, .95, .34], [1.7, .55, .2, .66], [2.35, .32, .8, .4], [1.25, .3, 1.35, .36], [1.95, .22, 1.6, .26], [-1.8, .2, 1.75, .24], [-2.6, .42, -.4, .5]].forEach(([x, y, z, r], i) => add(resin(c1, r, i * 1.7 + 1), x, y, z, i, i * 2));
      add(mesh(sprig({ height: 4.2, lean: 1.3, pairs: 8, make: () => leaf(1.15, .27, { base: '#4f7a3c', light: '#9cbb70', cup: .15 }), color: '#7b5a3c', r: .06 })), .5, 0, -1.4, 0, 0, -.1); add(mesh(sprig({ height: 3.8, lean: -1.3, pairs: 7, make: () => leaf(1.15, .27, { base: '#4f7a3c', light: '#9cbb70', cup: .15 }), color: '#7b5a3c', r: .06 })), -.5, 0, -1.4, 0, 0, .12); break;
    case 'ginger': add(ginger(c1), -1.95, .55, -.2, 0, .3, .1, .95); add(ginger(c1), 1.95, .5, .2, 0, -.4, .15, .8); add(mesh(sprig({ height: 4.4, lean: 1, pairs: 6, make: () => leaf(1.7, .24, { base: '#3f7d35', light: '#92c065' }) })), .4, 0, -1.5); add(mesh(sprig({ height: 4, lean: -1, pairs: 6, make: () => leaf(1.6, .24, { base: '#3f7d35', light: '#92c065' }) })), -.4, 0, -1.5); break;
    case 'cinnamon': [[-1.85, .24, .2, .25], [-1.85, .24, -.35, .15], [-1.85, .66, -.07, .2], [1.9, .24, .5, -.35]].forEach(([x, y, z, a]) => add(cinnamonStick(2.5), x, y, z, 0, Math.PI / 2 + a, 0)); [[1.45, .12, 1.55, .9], [-1.35, .12, 1.5, .8], [2.5, .12, 1.1, .65]].forEach(([x, y, z, s]) => add(starAnise(), x, y + .1 * s, z, .45, 0, 0, s)); add(cinnamonStick(4.4), 1.25, 2.1, -1.2, 1.35, .2, 0); add(cinnamonStick(4.8), 1.7, 2.2, -1.5, 1.3, .35, 0); add(cinnamonStick(4.1), -1.3, 2, -1.4, 1.35, -.3, 0); break;
    case 'clove': {
      const f = citrusParts('#f58a1f', '#f9a02c', 0); add(f.whole, -1.95, .98, -.4, .1, .3, .25, 1.03); add(f.slice, 1.75, .85, .1, 1.3, 0, -.25, .98); add(cinnamonStick(2.4), 1.9, .24, .95, 0, 1.3, 0); add(cinnamonStick(5), 1.15, 1.85, -1.4, 1.35, .2, 0, .78); add(cinnamonStick(5.6), 1.65, 2, -1.5, 1.3, .4, 0, .74);
      for (let i = 0; i < 9; i++) add(clove(), -2 + (i % 5) * .32 + between(-.08, .08), .1, 1.1 + (i > 4 ? .45 : 0) + between(-.1, .1), Math.PI / 2, 0, between(0, 6), .8); add(starAnise(), 1.25, .18, 1.75, .45, 0, 0, .75);
      add(conifer(3.8, -1), -.6, 0, -1.6, 0, 0, .15); break;
    }
    case 'pepper': {
      const col = c1 || '#3a2c24', im = new THREE.InstancedMesh(lump(.15, .07, 3), new MeshStandardMaterial({ roughness: .75, bumpMap: noiseTex(), bumpScale: 8 }), 70), m = new THREE.Matrix4(), c = new Color();
      for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1, x = s * between(1.15, 2.9), z = between(-.6, 1.9); m.makeRotationY(i).setPosition(x, .15, z); im.setMatrixAt(i, m); im.setColorAt(i, c.set(col).offsetHSL(0, 0, between(-.03, .09))); }
      add(shadow(im), 0, 0, 0); const mk = () => leaf(1.15, .4, { base: '#2f6e34', light: '#7fb055' });
      add(mesh(sprig({ height: 4.4, lean: 1.4, pairs: 6, make: mk })), .5, 0, -1.4, 0, 0, -.1); add(mesh(sprig({ height: 4, lean: -1.4, pairs: 6, make: mk })), -.5, 0, -1.4, 0, 0, .12); break;
    }
  }
  return g;
}

/* ---------- парче земя и пън: основата, на която стои шишето ---------- */
// Разрез като в обяснителните 3D филмчета: трева, пръст с корени, глина и чакъл.
export const GROUND_H = .95;
const GW = 3.05, GD = 1.95, layerAt = [.13, .5, .75];       // дълбочина, на която започва всеки слой
const layerWave = (u, k) => .022 * Math.sin(u * 5.1 + k * 2) + .014 * Math.sin(u * 13.7 + k * 5) + .008 * Math.sin(u * 31 + k);
const soilSheet = bump => (x, w, h) => {
  const y = (u, k) => (layerAt[k] + layerWave(u, k)) * h, S = w / 16;      // 16 единици обиколка в една фактура
  const band = (k, fill) => { x.beginPath(); x.moveTo(0, h); for (let X = 0; X <= w; X += 4) x.lineTo(X, k < 0 ? 0 : y(X / S, k)); x.lineTo(w, h); x.closePath(); x.fillStyle = fill; x.fill(); };
  if (bump) { cloud(x, w, h, { from: 16, to: 512, mid: 120, amp: 100, sx: 4 }); }
  else {
    band(-1, '#4b7a2a'); band(0, '#4a2a18'); band(1, '#c0622a'); band(2, '#77706a');
    const c = makeCanvas(); c.width = w; c.height = h; cloud(c.getContext('2d'), w, h, { from: 8, to: 256, mid: 150, amp: 95, sx: 4 });
    x.globalCompositeOperation = 'soft-light'; x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-over';
  }
  const blob = (X, Y, a, b, ang, fill) => { x.fillStyle = fill; x.beginPath(); x.ellipse(X, Y, a, b, ang, 0, 7); x.fill(); };
  // бучки в пръстта и глината
  for (let i = 0; i < (env.low ? 2600 : 5200); i++) {
    const u = rt() * 16, k = rt() > .45 ? 0 : 1, X = u * S, Y = y(u, k) + rt() * (y(u, k + 1) - y(u, k)), r = rb(1, 5.5), on = rt() > .5;
    blob(X, Y, r * rb(1, 1.6), r, rt() * 3, bump ? (on ? `rgba(240,240,240,${rb(.15, .5)})` : `rgba(10,10,10,${rb(.2, .6)})`) : k ? (on ? `rgba(236,146,84,${rb(.2, .5)})` : `rgba(110,44,14,${rb(.15, .45)})`) : (on ? `rgba(126,80,48,${rb(.2, .55)})` : `rgba(24,11,5,${rb(.2, .6)})`));
  }
  // речни камъчета, подредени плътно
  for (let i = 0; i < 2600; i++) {
    const u = rt() * 16, X = u * S, y0 = y(u, 2), Y = y0 + 5 + Math.pow(rt(), .9) * (h - y0), r = rb(4, 13), a = rt() * 3, v = rb(105, 205) | 0, warm = rb(-6, 20) | 0;
    blob(X + 1.5, Y + 2.5, r * 1.25 + 1.5, r + 1.5, a, bump ? 'rgba(0,0,0,.75)' : 'rgba(30,22,18,.75)');
    blob(X, Y, r * 1.25, r, a, bump ? '#9a9a9a' : `rgb(${v + warm},${v},${v - warm})`);
    blob(X - r * .25, Y - r * .3, r * .7, r * .45, a, bump ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.2)');
  }
  // тънки корени, които слизат от тревата
  for (let i = 0; i < 110; i++) {
    let X = rt() * w, Y = rb(.1, .2) * h, a = 1.57 + rb(-.5, .5), n = rb(10, 34) | 0, q = rb(1.6, 5);
    for (let j = 0; j < n; j++) { const e = X + Math.cos(a) * 9, f = Y + Math.sin(a) * 9; x.strokeStyle = bump ? 'rgba(255,255,255,.8)' : `rgba(${j % 3 ? '214,184,140' : '176,138,94'},.9)`; x.lineCap = 'round'; x.lineWidth = q * (1 - j / n) + .7; x.beginPath(); x.moveTo(X, Y); x.lineTo(e, f); x.stroke(); X = e; Y = f; a += rb(-.45, .45) + (1.57 - a) * .15; }
  }
  // сянка под тревата и под всеки слой
  if (!bump) for (let k = 0; k < 3; k++) for (let j = 0; j < 7; j++) { x.strokeStyle = 'rgba(20,8,2,.09)'; x.lineWidth = 4 + j * 5; x.beginPath(); for (let X = 0; X <= w; X += 8) x.lineTo(X, y(X / S, k) + 3); x.stroke(); }
};
const soilTex = bump => sheet(env.low ? 2048 : 4096, 512, (x, w) => { x.scale(w / 4096, 1); soilSheet(bump)(x, 4096, 512); }, { color: !bump }), soilMap = once(() => soilTex(false)), soilBump = once(() => soilTex(true));
const turfMap = once(() => sheet(512, 512, (x, w, h) => { cloud(x, w, h, { from: 8, to: 128, mid: 120, amp: 60 }); x.globalCompositeOperation = 'color'; x.fillStyle = '#4d8a2c'; x.fillRect(0, 0, w, h); }, { color: true }));
// контур със заоблени ъгли; предната страна е отрязана равно
function outline(n = 260) {
  const out = [], r = 1.15, sides = [[GW - r, GD - .35, .35, 0], [-GW + r, GD - .35, .35, 1], [-GW + r, -GD + r, r, 2], [GW - r, -GD + r, r, 3]], sh = new THREE.Shape();
  sh.moveTo(GW, 0); sh.lineTo(GW, GD - .35); sh.quadraticCurveTo(GW, GD, GW - .35, GD); sh.lineTo(-GW + .35, GD); sh.quadraticCurveTo(-GW, GD, -GW, GD - .35);
  sh.lineTo(-GW, -GD + r); sh.absarc(-GW + r, -GD + r, r, Math.PI, Math.PI * 1.5); sh.lineTo(GW - r, -GD); sh.absarc(GW - r, -GD + r, r, -Math.PI / 2, 0); sh.lineTo(GW, 0);
  const pts = sh.getSpacedPoints(n), len = sh.getLength();
  pts.forEach((p, i) => out.push([p.x, p.y, i / n * len]));
  return out;
}
export const soil = () => fixed(31, makeSoil);
function makeSoil() {
  const g = new Group(), rim = outline(), n = rim.length - 1, rows = 12, pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const [x, z, l] = rim[i], v = j / rows, u = (i === n ? 0 : l), q = 1 + (j ? .007 * Math.sin(u * 7 + j * 2.1) + .005 * Math.sin(u * 19 + j * 3.3) : 0) - .012 * v;
    pos.push(x * q, -v * GROUND_H, z * q); uv.push(l / 16, 1 - v);
    if (i < n && j < rows) { const k = j * (n + 1) + i; idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wall.setIndex(idx); wall.computeVertexNormals();
  g.add(shadow(new Mesh(wall, new MeshStandardMaterial({ map: soilMap(), bumpMap: soilBump(), bumpScale: 5, roughness: .93, side: THREE.DoubleSide }))));
  const top = new THREE.ShapeGeometry(new THREE.Shape(rim.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z)))).rotateX(Math.PI / 2), t = top.attributes.uv;
  for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * .3, t.getY(i) * .3);
  const turf = new Mesh(top, new MeshStandardMaterial({ map: turfMap(), roughness: .95, side: THREE.DoubleSide })); turf.receiveShadow = true; turf.geometry.attributes.normal.array.forEach((_, i, a) => { a[i] = i % 3 === 1 ? 1 : 0; });
  g.add(turf);
  // трева: ниска около шишето, по ръба се навежда навън
  const blade = tint(leaf(.3, .02, { bend: .5, cup: .5, vein: 0, base: '#ffffff', light: '#ffffff', n: 3, m: 1, tip: .5 }), (c, x, y) => c.setRGB(.6, .62, .5).lerp(new Color(1.05, 1.05, 1), step(0, .24, y))), N = env.low ? 1700 : 4200;
  blade.computeVertexNormals(); blade.attributes.normal.array.forEach((v, i, a) => { a[i] = i % 3 === 1 ? .85 : v * .5; });
  const im = new THREE.InstancedMesh(blade, new MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide }), N), o = new THREE.Object3D(), c = new Color(), greens = ['#4f9a2c', '#6fb83a', '#3c8228', '#92c94a'];
  o.rotation.order = 'YXZ';
  for (let i = 0; i < N; i++) {
    let x, z, out = 0, yaw = rt() * 6.283;
    if (i < N * .3) { const e = rim[(rt() * n) | 0], k = rb(.965, 1.0); x = e[0] * k; z = e[1] * k; out = rb(.3, 1.25); yaw = Math.abs(z) > GD - .15 ? (z > 0 ? 0 : Math.PI) + rb(-.5, .5) : Math.atan2(x, z) + rb(-.5, .5); }
    else do { x = rb(-GW, GW); z = rb(-GD, GD); } while (Math.hypot(Math.max(0, Math.abs(x) - GW + 1.1), Math.max(0, -z - GD + 1.1)) > 1.05);
    const near = Math.hypot(x, z), k = near < 1.02 ? 0 : rb(.55, 1) * (.55 + .45 * step(1, 1.5, near)) * (z > .4 ? .72 : 1);
    o.position.set(x, -.015, z); o.rotation.set(out || rb(-.05, .5), yaw, 0); o.scale.set(1.1, k || .001, k || .001); o.updateMatrix();
    im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(greens[(rt() * 4) | 0]).multiplyScalar(rb(.8, 1.1)));
  }
  im.receiveShadow = true; g.add(im);
  // няколко истински камъчета, които се подават от разреза
  const st = new THREE.InstancedMesh(lump(.075, .08, 2), new MeshStandardMaterial({ roughness: .7, bumpMap: noiseTex(), bumpScale: 1.5 }), 90);
  for (let i = 0; i < 90; i++) {
    const e = rim[(rt() * n) | 0], u = e[2], deep = i < 74, y = deep ? rb(layerAt[2] + layerWave(u, 2) + .06, .97) : rb(.22, .62), s = rb(.5, 1.35) * (deep ? 1 : .6);
    o.position.set(e[0] * .99, -y * GROUND_H, e[1] * .985); o.rotation.set(rt() * 6, rt() * 6, rt() * 6); o.scale.set(s * 1.25, s * .85, s); o.updateMatrix();
    st.setMatrixAt(i, o.matrix); const v = rb(.42, .74); st.setColorAt(i, c.setRGB(v * 1.05, v, v * .92, THREE.SRGBColorSpace));
  }
  g.add(shadow(st));
  return g;
}
// отрязан пън за плодове, смоли и подправки
export const stump = () => fixed(32, makeStump);
function makeStump() {
  const g = logSlice(1, GROUND_H, 1024);
  g.scale.set(GW * 1.02, 1, GD * 1.08); g.position.y = -GROUND_H / 2;
  const w = new Group(); w.add(g); return w;
}
export const groundFor = spec => /^(citrus|resin|ginger|cinnamon|clove|log)/.test(spec) ? 'stump' : 'soil';

/* ---------- разрези: тяло без един резен отпред, с плоски стени ---------- */
const CUT0 = .95, CUT1 = Math.PI * 2 - .42;          // отворът гледа към зрителя и малко надясно
function sliced(profile, mat, faceMat = mat, seg = 96) {
  const g = new Group();
  g.add(shadow(new Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg, CUT0, CUT1 - CUT0), mat)));
  const face = new THREE.ShapeGeometry(new THREE.Shape(profile.map(p => new THREE.Vector2(p[0], p[1]))));
  for (const a of [CUT0, CUT1]) { const m = new Mesh(face, faceMat); m.rotation.y = a - Math.PI / 2; m.receiveShadow = true; g.add(m); }
  return g;
}

/* ---------- дифузер, кокос, чаша ---------- */
export function mist(n = env.low ? 46 : 90) {
  const tex = canvasTexture(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    // малко зърно, за да няма ивици при наслагване
    const d = x.getImageData(0, 0, 64, 64); for (let i = 3; i < d.data.length; i += 4) d.data[i] *= .7 + rnd() * .6; x.putImageData(d, 0, 0); });
  const g = new Group(), ps = Array.from({ length: n }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    s.userData = { o: i / n, a: rnd() * 6.28, r: between(.1, 1), k: between(.8, 1.3) }; g.add(s); return s;
  });
  g.userData.update = (t, amount) => ps.forEach(s => {
    const d = s.userData, q = (t * .13 * d.k + d.o) % 1, w = .1 + q * 1.15 * d.r;
    s.position.set(Math.cos(d.a + q * 2.4) * w + Math.sin(t * .4 + q * 3) * q * .35, q * 3.6, Math.sin(d.a + q * 2.4) * w * .6);
    s.scale.setScalar(.3 + q * 1.9);
    s.material.opacity = amount * Math.min(1, q * 7) * Math.pow(1 - q, 1.2) * .85;
  });
  return g;
}
export function diffuser() {
  const g = new Group();
  const wood = sheet(1024, 256, (x, w, h) => {
    x.fillStyle = '#c08653'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {     // годишни линии
      const y = rt() * h, a = rb(3, 12), k = rt() * 6.28; x.strokeStyle = `rgba(${rt() > .45 ? '104,56,24' : '232,186,134'},${rb(.08, .38)})`; x.lineWidth = rb(.8, 5); x.beginPath();
      for (let X = 0; X <= w; X += 16) x.lineTo(X, y + a * Math.sin(X / w * 6.283 * 2 + k) + a * .4 * Math.sin(X / w * 6.283 * 5 + k * 2)); x.stroke();
    }
    for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(70,34,12,${rb(.12, .45)})`; x.fillRect(rt() * w, rt() * h, rb(5, 26), rb(.6, 1.6)); }   // пори
  }, { color: true, rx: 2 });
  const two = { side: THREE.DoubleSide };
  const woodMat = new MeshPhysicalMaterial({ map: wood, bumpMap: wood, bumpScale: 1.6, roughness: .5, clearcoat: .22, clearcoatRoughness: .35, ...two });
  g.add(sliced([[0, .03], [1.34, .03], [1.37, 0], [1.45, .02], [1.5, .07], [1.52, .14], [1.52, .4], [1.5, .46], [1.46, .5], [0, .5]], woodMat, new MeshStandardMaterial({ color: '#d9a56c', map: barkMap(), roughness: .8, ...two }), 120));
  // куполът е матов порцелан с дебелина; близо до светлината е по-топъл
  const out = [[1.4, .5], [1.45, .53], ...smooth([[1.46, .6], [1.42, 1], [1.2, 1.5], [.8, 1.86], [.4, 2.0]], 44), [.33, 2.025], [.29, 2.02], [.27, 1.99]];
  const inn = [[.27, 1.9], ...smooth([[.4, 1.87], [.76, 1.74], [1.1, 1.42], [1.3, .97], [1.34, .6]], 30), [1.34, .5]];
  const china = alive(new MeshPhysicalMaterial({ color: '#fbf7f0', roughness: .4, clearcoat: .35, clearcoatRoughness: .35, bumpMap: grainTex(), bumpScale: .5, ...two }), { fuzz: .06 });
  const dome = sliced([...out, ...inn], china, new MeshStandardMaterial({ color: '#fffdf8', roughness: .55, ...two }), 120);
  g.add(dome);
  // купичката с вода, дискът, който я раздвижва, и мехурчетата
  const plastic = new MeshPhysicalMaterial({ color: '#e9eef0', roughness: .35, clearcoat: .4, ...two });
  g.add(sliced([[0, .5], [1.2, .5], [1.27, .6], [1.27, 1.2], [1.2, 1.22], [1.18, 1.18], [1.18, .66], [1.12, .6], [0, .6]], plastic, new MeshStandardMaterial({ color: '#cfd8db', roughness: .5, ...two })));
  const water = new MeshPhysicalMaterial({ color: '#58c4ea', roughness: .04, clearcoat: 1, transparent: true, opacity: .55, emissive: '#1c8fc4', emissiveIntensity: .22, ...two });
  const w = sliced([[0, .61], [1.12, .61], [1.17, .67], [1.17, 1.06], [0, 1.06]], water); w.traverse(m => { m.castShadow = m.receiveShadow = false; m.renderOrder = 2; }); g.add(w);
  const disc = new Mesh(lathe([[0, .67], [.24, .67], [.27, .65], [.3, .6], [.36, .6]], 48), new MeshPhysicalMaterial({ color: '#d7b878', metalness: 1, roughness: .25, ...two })); g.add(disc);
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 10, 8), new MeshPhysicalMaterial({ color: '#ffffff', roughness: .05, clearcoat: 1, transparent: true, opacity: .75 }), 26), o3 = new THREE.Object3D();
  bub.userData.seed = Array.from({ length: 26 }, () => [rnd() * 6.283, rnd(), between(.5, 1.25)]); bub.frustumCulled = false; bub.renderOrder = 3; g.add(bub);
  const slit = new Mesh(new THREE.TorusGeometry(1.43, .022, 8, 90, CUT1 - CUT0), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc67a, emissiveIntensity: 1 }));
  slit.rotation.set(Math.PI / 2, 0, Math.PI / 2 - CUT1); slit.position.y = .53;
  g.add(slit);
  const r = ripples(.75); r.position.y = 1.075; g.add(r);
  const m = mist(); m.position.y = 1.95; g.add(m);
  // лека мъгла и вътре, от водата до отвора
  const low = mist(26); low.position.y = 1.02; low.scale.set(.42, .27, .42); g.add(low);
  const live = { update(t, amount) {
    m.userData.update(t, amount); low.userData.update(t * 1.6, amount * .75);
    bub.userData.seed.forEach(([a, k, s], i) => { const q = (t * .5 * s + k) % 1, e = .05 + .2 * k + q * .35 * k; o3.position.set(Math.cos(a) * e, .7 + q * .36, Math.sin(a) * e); o3.scale.setScalar(s * (.4 + q * .6)); o3.updateMatrix(); bub.setMatrixAt(i, o3.matrix); });
    bub.instanceMatrix.needsUpdate = true;
  } };
  g.userData = { mist: { userData: live, children: [...m.children, ...low.children] }, slit, dome, water, ripples: r, top: 1.08 };
  return g;
}
function ripples(r) {
  const g = new Group();
  for (let i = 0; i < 3; i++) { const t = new Mesh(new THREE.TorusGeometry(1, .018, 8, 64), new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, roughness: .1 })); t.rotation.x = Math.PI / 2; g.add(t); }
  g.userData.update = q => g.children.forEach((t, i) => { const k = Math.min(1, Math.max(0, q * 1.5 - i * .22)); t.scale.set(.05 + k * r, .05 + k * r, 1); t.material.opacity = k > 0 ? (1 - k) * .75 : 0; });
  return g;
}
export function coconut() {
  const g = new Group(), n = 128, two = { side: THREE.DoubleSide };
  const outer = smooth([[.5, .03], [1.1, .4], [1.42, 1], [1.45, 1.32]], 30), mid = smooth([[1.34, 1.3], [1.31, 1], [1.02, .5], [.46, .13]], 24), flesh = smooth([[1.17, 1.3], [1.1, .95], [.7, .5], [0, .38]], 24);
  const husk = sliced([[0, 0], ...outer, [1.38, 1.36], ...mid, [0, .1]], alive(new MeshStandardMaterial({ color: '#a06f48', roughness: .92, map: huskMap(), bumpMap: huskBump(), bumpScale: 5, ...two }), { fuzz: .18 }), new MeshStandardMaterial({ color: '#6b3f22', roughness: .85, bumpMap: noiseTex(), bumpScale: 3, ...two }), n);
  const p = husk.children[0].geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + .012 * Math.sin(a * 34 + p.getY(i) * 6) + .01 * Math.sin(a * 13); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
  husk.children[0].geometry.computeVertexNormals();
  const white = alive(new MeshPhysicalMaterial({ color: '#fffaf0', roughness: .5, clearcoat: .35, clearcoatRoughness: .3, bumpMap: noiseTex(), bumpScale: 1.6, ...two }), { back: .25, tint: [1, .95, .85] });
  g.add(husk, sliced([[0, .11], ...mid.slice().reverse(), [1.33, 1.35], [1.2, 1.36], ...flesh], white, white, n));
  // маслото вътре: разрезът показва докъде стига
  const pool = flesh.filter(q => q[1] < 1.1).reverse();
  const oil = new MeshPhysicalMaterial({ color: '#ffd98a', roughness: .05, clearcoat: 1, transparent: true, opacity: .72, emissive: '#e0a030', emissiveIntensity: .16, ...two });
  const o = sliced([...pool.map(([x, y]) => [x * .995, y + .004]), [1.135, 1.1], [0, 1.1]], oil); o.traverse(m => { m.castShadow = m.receiveShadow = false; }); g.add(o);
  const r = ripples(1); r.position.y = 1.115; g.add(r);
  g.userData = { ripples: r, water: oil, top: 1.12 };
  return g;
}
function cube(s) {
  const g = new THREE.BoxGeometry(s, s, s, 6, 6, 6), p = g.attributes.position, v = new Vector3(), c = new Vector3(), k = s / 2 - .07;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(Math.max(-k, Math.min(k, v.x)), Math.max(-k, Math.min(k, v.y)), Math.max(-k, Math.min(k, v.z))); v.sub(c).normalize().multiplyScalar(.07).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return smoothNormals(g);
}
export function tumbler() {
  const g = new Group();
  const water = new Mesh(new THREE.CylinderGeometry(.92, .8, 1.5, 64), new MeshPhysicalMaterial({ color: '#8fdcf2', roughness: .04, clearcoat: 1, transparent: true, opacity: .42, emissive: '#2aa3cf', emissiveIntensity: .12 })); water.position.y = .92;
  const glass = new Mesh(lathe([[0, .02], [.82, 0], [.88, .06], [1.04, 2.1], [1.0, 2.13], [.96, 2.08], [.82, .17], [0, .15]], 72), new MeshPhysicalMaterial({ color: '#ffffff', roughness: .03, clearcoat: 1, transparent: true, opacity: .3, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }));
  glass.castShadow = true;
  const { slice } = citrusParts('#fbd62b', '#fbd62b', 0); slice.scale.setScalar(.62); slice.rotation.set(Math.PI / 2, .0, .0); slice.position.set(.98, 2.15, 0); slice.rotation.z = .25;
  const leafs = mesh([[place(leaf(.8, .28, { serr: .16, base: '#2f7d3b', light: '#86c46a', n: 16 }), new Vector3(-.35, 1.65, .2), new Vector3(-.5, .8, .3), .3)], [place(leaf(.65, .24, { serr: .16, base: '#2f7d3b', light: '#86c46a', n: 16 }), new Vector3(-.35, 1.65, .2), new Vector3(.3, .9, .4), 1)]]);
  const r = ripples(.8); r.position.y = 1.69;
  // лед: заоблени кубчета, полупотопени
  const ice = new MeshPhysicalMaterial({ color: '#eefaff', roughness: .12, clearcoat: 1, transparent: true, opacity: .7, bumpMap: waveTex(), bumpScale: 2, envMapIntensity: 1.8 });
  [[-.3, 1.5, -.25, .3], [.4, 1.52, .3, 1.1], [.02, 1.2, .1, .7]].forEach(([x, y, z, a]) => { const c = new Mesh(cube(.44), ice); c.position.set(x, y, z); c.rotation.set(a * .5, a, a * .3); g.add(c); });
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(.022, 8, 6), new MeshPhysicalMaterial({ color: '#ffffff', roughness: .05, transparent: true, opacity: .8 }), 40), m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, y = between(.25, 1.6), q = i % 2 ? .8 : rnd() * .75, s = between(.5, 1.2); bub.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(Math.cos(a) * q, y, Math.sin(a) * q)); } g.add(bub);
  g.add(water, leafs, slice, r, glass);
  g.userData = { ripples: r, water: water.material, top: 1.68 };
  return g;
}
