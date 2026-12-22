// 3D моделите на сайта. Всичко се строи с код: няма външни 3D файлове.
import * as THREE from './lib/three.module.min.js';

const { Vector3, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial } = THREE;
const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(20261222);
const between = (a, b) => a + (b - a) * rnd();

/* ---------- помощни ---------- */

// Слива геометрии в една, като всяка носи своя цвят (или вече има цветове по върховете)
function merge(parts) {
  const pos = [], nor = [], col = [];
  const c = new Color();
  for (const [geo, color] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array, own = g.attributes.color;
    if (color) c.set(color);
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) {
      if (own) col.push(own.array[i * 3] * (color ? c.r : 1), own.array[i * 3 + 1] * (color ? c.g : 1), own.array[i * 3 + 2] * (color ? c.b : 1));
      else col.push(c.r, c.g, c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const matte = (o = {}) => new MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide, ...o });
const shadow = m => { m.castShadow = true; m.receiveShadow = true; return m; };
const place = (geo, p, dir, roll = 0, s = 1) => {
  const q = new THREE.Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), roll));
  return geo.clone().applyMatrix4(new THREE.Matrix4().compose(p, q, new Vector3(s, s, s)));
};
const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new Vector3(...p)));

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------- студийно осветление за отраженията ---------- */
export function studioEnv(renderer) {
  const s = new THREE.Scene();
  s.background = new Color(0x8d8a86);
  const panel = (w, h, x, y, z, k) => {
    const m = new Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(3, 11, -8, 2, 5, 9);      // висок софтбокс вляво: дългият блясък по стъклото
  panel(1.4, 9, 9, 2, 3, 7);
  panel(12, 12, 0, 11, 0, 4);
  panel(20, 20, 0, -9, 0, .55);
  panel(5, 6, 5, 3, -9, 3);
  panel(5, 6, -6, 3, -9, 3);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(s, .02).texture;
  pm.dispose();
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
    const mid = W / 2, base = kids ? '#fbfaf7' : '#1c0d07', on = kids ? '#2b2320' : '#fff';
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
    vert(p.s.replace(' рол-он', ''), (R + E) / 2 + 30, 46, 500, on, 200, 'right');
    // гръб: две половини около шева
    const back = document.createElement('canvas'); back.width = 760; back.height = H;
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

const glassMat = () => new MeshPhysicalMaterial({ vertexColors: true, roughness: .07, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.15 });
const capMat = (white) => new MeshPhysicalMaterial({ color: white ? 0xf4f2ee : 0x0d0c0c, roughness: .34, clearcoat: .5, clearcoatRoughness: .25 });

function lathe(pts, seg = 96) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); }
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

function ribbed(r, y0, y1, ribs, depth, seg) {
  const g = lathe([[0, y0], [r, y0], [r, y0 + .04], [r, y1 - .1], [r - .03, y1 - .03], [r - .1, y1], [0, y1]], seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), rr = Math.hypot(x, z);
    if (rr < r - .02 || y > y1 - .06) continue;
    const s = Math.sin(Math.atan2(z, x) * ribs), f = 1 - depth * step(-.2, .5, s) / rr;
    p.setX(i, x * f); p.setZ(i, z * f);
  }
  g.computeVertexNormals();
  return g;
}

export function bottle(p) {
  const g = new Group(), amber = new Color('#b3590c'), dark = new Color('#160803'), rim = new Color('#7a3606');
  const body = tint(lathe([[0, .06], [.6, .05], ...smooth([[.78, 0], [.93, .05], [1, .2]], 10), ...Array.from({ length: 14 }, (_, i) => [1, .3 + i * .215]),
    ...smooth([[1, 3.15], [.985, 3.32], [.88, 3.5], [.7, 3.62], [.56, 3.72]], 24), [.55, 4.18], [.48, 4.22], [0, 4.22]]),
    (c, x, y) => { c.copy(dark); c.lerp(amber, step(2.98, 3.06, y) * (1 - .55 * step(3.3, 3.65, y))); c.lerp(rim, .7 * (1 - step(.02, .3, y))); });
  g.add(shadow(new Mesh(body, glassMat())));
  const label = new Mesh(new THREE.CylinderGeometry(LABEL_R, LABEL_R, LABEL_H, 96, 1, true, -Math.PI, Math.PI * 2),
    new MeshPhysicalMaterial({ map: labelTexture(p, 2 * Math.PI * LABEL_R, LABEL_H), roughness: .42, clearcoat: .55, clearcoatRoughness: .16 }));
  label.position.y = .42 + LABEL_H / 2;
  g.add(label);
  const ring = new Mesh(lathe([[.56, 3.66], [.76, 3.66], [.79, 3.7], [.79, 3.92], [.75, 3.97], [.56, 3.97]], 72), capMat());
  g.add(shadow(ring));
  const cap = new Group();
  cap.add(shadow(new Mesh(ribbed(.75, 4.0, 5.06, 30, .045, 240), capMat())));
  g.add(cap);
  Object.assign(g.userData, { cap, label, mouth: 4.22, height: 5.06 });
  return g;
}

export function rollOn(p) {
  const g = new Group(), kids = p.m === 'kids', dark = new Color('#1a0a04'), amber = new Color('#a9550f');
  const r = .62;
  const body = tint(lathe([[0, .05], [.4, .04], ...smooth([[.5, 0], [.58, .04], [r, .16]], 8), ...Array.from({ length: 14 }, (_, i) => [r, .22 + i * .25]),
    ...smooth([[r, 3.5], [.6, 3.6], [.52, 3.68], [.46, 3.72]], 10), [.45, 3.95], [0, 3.95]], 72),
    (c, x, y) => c.copy(dark).lerp(amber, step(3.3, 3.42, y)));
  g.add(shadow(new Mesh(body, glassMat())));
  const lh = 3.0, label = new Mesh(new THREE.CylinderGeometry(r + .01, r + .01, lh, 72, 1, true, -Math.PI, Math.PI * 2),
    new MeshPhysicalMaterial({ map: labelTexture(p, 2 * Math.PI * r, lh, kids), roughness: .42, clearcoat: .5, clearcoatRoughness: .16 }));
  label.position.y = .24 + lh / 2;
  g.add(label);
  const ball = new Mesh(new THREE.SphereGeometry(.36, 32, 24), new MeshPhysicalMaterial({ color: 0xd8dde0, metalness: 1, roughness: .12 }));
  ball.position.y = 4.05; g.add(ball);
  const cap = new Group();
  cap.add(shadow(new Mesh(lathe([[0, 3.74], [.6, 3.74], [.615, 3.77], [.615, 5.2], [.59, 5.26], [.5, 5.29], [0, 5.29]], 72), capMat(kids))));
  g.add(cap);
  Object.assign(g.userData, { cap, label, mouth: 4.4, height: 5.29 });
  return g;
}

/* ---------- капка ---------- */
export function drop() {
  const pts = Array.from({ length: 41 }, (_, i) => { const t = i / 40 * Math.PI; return [.2 * Math.sin(t) * Math.pow(Math.sin(t / 2), 1.6), -.27 * Math.cos(t) * -1]; });
  const m = new Mesh(lathe(pts.reverse(), 40), new MeshPhysicalMaterial({ color: 0xf2a53a, roughness: .04, clearcoat: 1, transparent: true, opacity: .93, emissive: 0x9a4a00, emissiveIntensity: .35, side: THREE.DoubleSide }));
  m.castShadow = true;
  return m;
}

/* ---------- листа и клонки ---------- */
function leaf(len, wid, { bend = .25, cup = .25, serr = 0, tip = 1, vein = .8, base = '#4f8a35', light = '#8fbf5c', n = 12 } = {}) {
  const m = 6, pos = [], col = [], idx = [], a = new Color(base), b = new Color(light), c = new Color();
  for (let i = 0; i <= n; i++) {
    const u = i / n, w = wid * Math.pow(Math.sin(Math.PI * Math.pow(u, tip === 1 ? .8 : tip)), .85) * (1 + serr * ((i % 2) - .5));
    for (let j = 0; j <= m; j++) {
      const v = j / m * 2 - 1;
      pos.push(v * w, u * len * (1 - bend * bend * .3 * u), bend * len * u * u * .6 - cup * w * v * v + .02 * Math.cos(u * 40) * Math.abs(v) * wid);
      c.copy(a).lerp(b, Math.max(0, 1 - Math.abs(v) * 7) * vein + Math.abs(v) * .28 + u * .15);
      col.push(c.r, c.g, c.b);
      if (i < n && j < m) { const k = i * (m + 1) + j; idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const stem = (c, r, color, seg = 24) => [new THREE.TubeGeometry(c, seg, r, 7), color];

// клонка: стъбло и листа по него
function sprig({ height = 4, lean = .5, pairs = 7, make, from = .12, spread = .95, cross = true, r = .035, color = '#6d8f43', size = u => 1 - u * .55, single = false }) {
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
      parts.push([g]);
    }
  }
  return parts;
}
const mesh = (parts, mat = matte()) => shadow(new Mesh(merge(parts), mat));

function spikeSprig(h, lean, color) {      // лавандула, градински чай
  const c = curve([[0, 0, 0], [lean * .15, h * .4, 0], [lean * .5, h * .75, .05], [lean, h, 0]]);
  const parts = [stem(c, .028, '#7d9a55')], bud = new THREE.SphereGeometry(1, 7, 6).scale(.085, .15, .085), k = new Color(color);
  for (let i = 0; i < 11; i++) {
    const u = .6 + .4 * i / 10 - (i === 0 ? .07 : 0), p = c.getPoint(u), t = c.getTangent(u), n = i > 8 ? 5 : 8, s = 1.12 - Math.abs(i - 4) * .055;
    for (let j = 0; j < n; j++) {
      const a = j / n * 6.28 + i * .5, out = new Vector3(Math.cos(a), 0, Math.sin(a));
      const q = p.clone().addScaledVector(out, .13 * s), hsl = k.getHSL({});
      parts.push([place(bud, q, out.multiplyScalar(.6).add(t), 0, s), new Color().setHSL(hsl.h + between(-.015, .015), hsl.s, Math.min(.9, hsl.l + between(-.07, .1)))]);
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = c.getPoint(.06 + i * .08), a = i * 2.4;
    parts.push([place(leaf(1.1, .07, { base: '#7c9a63', light: '#a9c08c' }), p, new Vector3(Math.cos(a) * .5, 1, Math.sin(a) * .5), a)]);
  }
  return mesh(parts);
}

function needles(h, lean, { len = .5, wid = .035, per = 5, rows = 26, base = '#3f6b3a', light = '#86a86a', wood = '#7a5a3a' } = {}) {
  const c = curve([[0, 0, 0], [lean * .2, h * .4, .1], [lean * .6, h * .75, 0], [lean, h, .1]]);
  const parts = [stem(c, .045, wood)], nd = leaf(len, wid, { base, light, cup: .4, n: 4 });
  for (let i = 0; i < rows; i++) {
    const u = .08 + .92 * i / (rows - 1), p = c.getPoint(u), t = c.getTangent(u);
    for (let j = 0; j < per; j++) {
      const a = j / per * 6.28 + i * 1.1;
      parts.push([place(nd, p, new Vector3(Math.cos(a), 0, Math.sin(a)).add(t.clone().multiplyScalar(.75)), a, (1.1 - u * .4) * between(.85, 1.1))]);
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
let peelBump;
const peel = () => peelBump ||= (() => {
  const t = canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#999'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { x.fillStyle = i % 3 ? '#6a6a6a' : '#b8b8b8'; x.beginPath(); x.arc(rnd() * w, rnd() * h, between(.8, 2.1), 0, 7); x.fill(); }
  });
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
})();
function fruitGeo(r, long, a = 0, b = Math.PI) {
  const g = new THREE.SphereGeometry(r, 56, 36, 0, Math.PI * 2, a, b), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / r;
    p.setY(i, p.getY(i) * (1 + long * .22) + long * Math.sign(y) * Math.pow(Math.abs(y), 9) * .2 * r);
  }
  g.computeVertexNormals();
  return g;
}
function cutTexture(rind, flesh) {
  return canvasTexture(512, 512, x => {
    const c = 256, f = new Color(flesh), lite = '#' + f.clone().lerp(new Color('#fff'), .45).getHexString();
    x.fillStyle = rind; x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#fff6dd'; x.beginPath(); x.arc(c, c, 240, 0, 7); x.fill();
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.283 + .055, a1 = (i + 1) / n * 6.283 - .055, m = (a0 + a1) / 2;
      const gr = x.createRadialGradient(c, c, 20, c, c, 218); gr.addColorStop(0, lite); gr.addColorStop(.35, flesh); gr.addColorStop(1, flesh);
      x.fillStyle = gr; x.beginPath();
      x.moveTo(c + Math.cos(m) * 24, c + Math.sin(m) * 24); x.lineTo(c + Math.cos(a0) * 205, c + Math.sin(a0) * 205);
      x.arc(c, c, 216, a0 + .05, a1 - .05); x.lineTo(c + Math.cos(a1) * 205, c + Math.sin(a1) * 205); x.closePath(); x.fill();
      x.save(); x.clip(); x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = 2;
      for (let k = 0; k < 16; k++) { const a = between(a0, a1), r0 = between(50, 160), r1 = r0 + between(20, 55); x.beginPath(); x.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); x.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); x.stroke(); }
      x.restore();
    }
    x.fillStyle = '#fff6dd'; x.beginPath(); x.arc(c, c, 15, 0, 7); x.fill();
  });
}
export function citrusParts(rind, flesh = rind, long = 0) {
  const skin = () => new MeshPhysicalMaterial({ color: rind, roughness: .42, clearcoat: .35, clearcoatRoughness: .4, bumpMap: peel(), bumpScale: 1.3 });
  const cut = new MeshPhysicalMaterial({ map: cutTexture(rind, flesh), roughness: .28, clearcoat: .6, clearcoatRoughness: .2 });
  const whole = new Group();
  whole.add(shadow(new Mesh(fruitGeo(.95, long), skin())));
  const lf = mesh([[place(leaf(1.15, .34, { base: '#2f6b2a', light: '#7fae4f' }), new Vector3(0, .98 + long * .3, 0), new Vector3(.8, .55, .4), .4)],
    [place(leaf(.95, .28, { base: '#2f6b2a', light: '#7fae4f' }), new Vector3(0, .98 + long * .3, 0), new Vector3(-.7, .5, .5), -.4)],
    stem(curve([[0, .9 + long * .25, 0], [.02, 1.1 + long * .3, 0], [.08, 1.28 + long * .3, .02]]), .045, '#6b5a34', 6)]);
  whole.add(lf);
  const half = new Group();
  half.add(shadow(new Mesh(fruitGeo(.95, long, Math.PI / 2, Math.PI / 2), skin())));
  const face = new Mesh(new THREE.CircleGeometry(.95, 56), cut); face.rotation.x = -Math.PI / 2; half.add(face);
  const slice = shadow(new Mesh(new THREE.CylinderGeometry(.9, .9, .14, 56), [skin(), cut, cut]));
  return { whole, half, slice };
}

/* ---------- цветя ---------- */
function flower(color, { petals = 5, len = .85, wid = .42, rows = 1, heart = '#f0c63a' } = {}) {
  const parts = [], c = new Color(color), l = c.clone().lerp(new Color('#fff'), rows > 2 ? .12 : .4), d = c.clone().multiplyScalar(rows > 2 ? .8 : .95);
  for (let r = 0; r < rows; r++) for (let i = 0; i < petals; i++) {
    const a = i / petals * 6.283 + r * .6, open = 1 - r * .32;
    parts.push([place(leaf(len * (1 - r * .17), wid * (1 - r * .1), { base: d, light: l, bend: rows > 2 ? .5 : -.3, cup: rows > 2 ? .45 : -.12, tip: 1.5, vein: 0, n: 14 }), new Vector3(0, r * .05, 0), new Vector3(Math.cos(a) * open, .32 + r * .55, Math.sin(a) * open), Math.PI / 2 - a)]);
  }
  if (rows < 3) for (let i = 0; i < 16; i++) { const a = i * 2.4, q = Math.sqrt(i) * .035; parts.push([place(new THREE.SphereGeometry(.05, 6, 5), new Vector3(Math.cos(a) * q, .14, Math.sin(a) * q), new Vector3(0, 1, 0)), heart]); }
  return mesh(parts, matte({ roughness: .55 }));
}
function daisy(color, h, lean) {
  const g = new Group(), parts = [], n = 15, c = curve([[0, 0, 0], [lean * .3, h * .5, 0], [lean, h, .15]]);
  const head = [], cc = new Color(color), yellow = color.toLowerCase() === '#f0b91f' || color === '#3f6fc4';
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; head.push([place(leaf(.5, .1, { base: cc.clone().multiplyScalar(.92), light: cc.clone().lerp(new Color('#fff'), .3), bend: .1, cup: .2, tip: 1.3, n: 6 }), new Vector3(Math.cos(a) * .14, 0, Math.sin(a) * .14), new Vector3(Math.cos(a), .1, Math.sin(a)), Math.PI / 2 - a)]); }
  head.push([new THREE.SphereGeometry(.21, 18, 10).scale(1, .6, 1), yellow ? color : '#f0b323']);
  const hm = mesh(head); hm.position.copy(c.getPoint(1)); hm.rotation.set(1.0, 0, -lean * .3);
  parts.push(stem(c, .03, '#6f9448'));
  for (let i = 0; i < 6; i++) { const u = .15 + i * .11, a = i * 2.4; parts.push([place(leaf(.7, .06, { base: '#5d8a45', light: '#93b86c' }), c.getPoint(u), new Vector3(Math.cos(a), .8, Math.sin(a)), a)]); }
  g.add(mesh(parts), hm);
  return g;
}

/* ---------- смоли, корени, подправки, дърво ---------- */
function lump(r, rough, seed) {
  const g = new THREE.SphereGeometry(r, 36, 26), p = g.attributes.position, v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) + .5 * Math.sin(v.z * 5.3 + seed * 3) * Math.sin(v.x * 4.7 + seed);
    v.multiplyScalar(r * (1 + rough * n)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function resin(color, r, seed) {
  return shadow(new Mesh(lump(r, .24, seed), new MeshPhysicalMaterial({ color, roughness: .5, clearcoat: .35, clearcoatRoughness: .35, emissive: color, emissiveIntensity: .16 })));
}
function ginger(color) {
  const g = new Group(), m = new MeshStandardMaterial({ color, roughness: .78 });
  [[0, 0, 0, .55, 1.5], [.95, .12, .1, .42, 1.2], [-.95, .1, .05, .4, 1.15], [.45, .5, .05, .3, 1.5], [-.5, .45, .1, .28, 1.4], [1.5, .4, .1, .25, 1.4]].forEach(([x, y, z, r, s], i) => {
    const k = shadow(new Mesh(lump(r, .1, i * 2 + 1), m)); k.position.set(x, y, z); i > 2 ? k.scale.set(.9, s, .9) : k.scale.set(s, 1, 1); k.rotation.z = between(-.35, .35); g.add(k);
    for (let j = 0; j < 3; j++) { const t = new Mesh(new THREE.TorusGeometry(r * .97, .016, 5, 40), new MeshStandardMaterial({ color: new Color(color).multiplyScalar(.6), roughness: .9 })); i > 2 ? t.rotation.x = Math.PI / 2 : t.rotation.y = Math.PI / 2; const e = (j - 1) * .4; i > 2 ? t.position.y = e * r : t.position.x = e * r; t.scale.setScalar(Math.sqrt(1 - e * e)); k.add(t); }
  });
  return g;
}
function cinnamonStick(len) {
  const s = new THREE.Shape(), n = 40, out = [], inn = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * Math.PI * 1.45, r = .23 * (1 - t * .55); out.push([-.2 + r * Math.cos(a), r * Math.sin(a)]); inn.push([-.2 + (r - .045) * Math.cos(a), (r - .045) * Math.sin(a)]); }
  const right = [...out, ...inn.reverse()].map(([x, y]) => [x + .02, y]);
  const make = f => { const sh = new THREE.Shape(right.map(([x, y]) => new THREE.Vector2(f * x, y))); return new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, steps: 1 }); };
  return mesh([[make(1).translate(.0, 0, -len / 2), '#a4602f'], [make(-1).translate(0, 0, -len / 2), '#985528']], matte({ roughness: .8, flatShading: false }));
}
function starAnise() {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.283, d = new Vector3(Math.cos(a), .12, Math.sin(a));
    parts.push([place(leaf(.62, .15, { base: '#7a3f1c', light: '#b06a35', cup: -1.5, bend: .3 }), new Vector3(), d, Math.PI / 2 - a)]);
    parts.push([place(new THREE.SphereGeometry(.075, 10, 8).scale(1, 1.4, .8), d.clone().multiplyScalar(.32).setY(.09), d), '#c98a3e']);
  }
  return mesh(parts, matte({ roughness: .5 }));
}
function clove() {
  const parts = [[lathe([[0, 0], [.05, .02], [.07, .25], [.11, .5], [.12, .58], [0, .6]], 10), '#5b2e18'], [new THREE.SphereGeometry(.11, 12, 8).translate(0, .69, 0), '#8a4a26']];
  for (let i = 0; i < 4; i++) { const a = i * 1.571; parts.push([place(new THREE.ConeGeometry(.055, .24, 5), new Vector3(Math.cos(a) * .13, .63, Math.sin(a) * .13), new Vector3(Math.cos(a), .8, Math.sin(a))), '#4f2714']); }
  return mesh(parts);
}
function logSlice(r, h) {
  const rings = canvasTexture(512, 512, x => {
    x.fillStyle = '#e2bd8a'; x.fillRect(0, 0, 512, 512);
    for (let i = 26; i > 0; i--) { x.strokeStyle = i % 4 ? 'rgba(150,92,45,.38)' : 'rgba(120,66,28,.62)'; x.lineWidth = between(1.5, 5); x.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.283, q = i * 9 + 5 * Math.sin(t * 3 + i * .15) + 3 * Math.sin(t * 5 + 1); x.lineTo(256 + q * Math.cos(t), 256 + q * Math.sin(t)); } x.stroke(); }
    x.strokeStyle = 'rgba(100,55,25,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(256, 256); x.lineTo(390, 330); x.stroke();
  });
  const top = new MeshStandardMaterial({ map: rings, roughness: .75 }), g = new THREE.CylinderGeometry(r, r, h, 90, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), q = Math.hypot(x, z); if (q < r * .5) continue; const a = Math.atan2(z, x), f = 1 + .025 * Math.sin(a * 3) + .02 * Math.sin(a * 17 + p.getY(i) * 3); p.setX(i, x * f); p.setZ(i, z * f); }
  g.computeVertexNormals();
  return shadow(new Mesh(g, [new MeshStandardMaterial({ color: '#6b4328', roughness: .95 }), top, top]));
}

/* ---------- композиция около шишето ---------- */
// Връща група; всяко дете е отделен предмет, който влиза и излиза със собствено закъснение.
export function flora(spec) {
  const [kind, c1, c2] = spec.split(':'), g = new Group();
  const add = (o, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const h = new Group(); o.rotation.set(rx, ry, rz); o.scale.multiplyScalar(s); h.add(o); h.position.set(x, y, z); g.add(h); return h; };
  const mintLeaf = () => leaf(1.35, .46, { serr: .13, base: '#2a7a3a', light: '#7cc063', cup: .22, bend: .4, n: 20 });
  const basilLeaf = () => leaf(1.3, .5, { base: '#3a8530', light: '#8cc455', cup: .35, bend: .45 });
  const roundLeaf = () => leaf(1.0, .46, { base: '#5f9488', light: '#a9cdbd', cup: .3, bend: .2, tip: 1 });
  const greens = make => {
    add(mesh(sprig({ height: 4.6, lean: -1.3, pairs: 7, make })), -.7, 0, -1.1, 0, 0, .12);
    add(mesh(sprig({ height: 4.1, lean: 1.4, pairs: 7, make })), .75, 0, -1.2, 0, 0, -.12);
    add(mesh(sprig({ height: 3, lean: -.9, pairs: 5, make })), -1.35, 0, -.2, 0, .6, .3);
    add(mesh(sprig({ height: 2.7, lean: .9, pairs: 5, make })), 1.4, 0, -.1, 0, -.6, -.35);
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
      add(f2.slice, .95, .1, 1.95, .05, 0, 0, k * .72);
      break;
    }
    case 'spike':
      for (let i = 0; i < 13; i++) { const s = i - 6, x = s * .2; add(spikeSprig(between(4.3, 5.7) - Math.abs(s) * .16, s * .24, c1), x, 0, between(-1.7, -.85), 0, 0, -s * .035); }
      add(spikeSprig(3.3, .2, c1), 4.1, .16, .9, 0, .12, 1.42, .95);
      add(spikeSprig(3, -.2, c1), 3.75, .16, 1.5, 0, -.05, 1.5, .9);
      break;
    case 'mint': greens(mintLeaf); break;
    case 'basil': greens(basilLeaf); break;
    case 'eucalyptus': greens(roundLeaf); break;
    case 'needle':
      for (let i = 0; i < 7; i++) { const s = i - 3; add(needles(between(3.6, 5), s * .5, { rows: 24 }), s * .36, 0, between(-1.6, -.9), 0, 0, -s * .06); }
      add(needles(2.6, .2, { rows: 16 }), 2.6, .3, 1.1, 0, .3, 1.4); break;
    case 'grass':
      for (let i = 0; i < 26; i++) { const s = (i / 25 - .5) * 2; add(mesh([[leaf(between(3.6, 5.6), .1, { bend: between(.15, .5), cup: 1, base: '#5f8f35', light: '#b4cf6a', tip: .5, n: 18 })]]), s * 1.3, 0, between(-1.6, -.8), 0, s * 1.3 + between(-.5, .5), -s * .28); } break;
    case 'conifer':
      add(conifer(4.6, -1.2), -.6, 0, -1.2, 0, 0, .28); add(conifer(4.3, 1.2), .7, 0, -1.3, 0, 0, -.3); add(conifer(2.7, -.5), -1.4, .1, -.2, 0, .5, .75, .9); add(conifer(2.5, .5), 1.4, .1, 0, 0, -.5, -.85, .9);
      for (let i = 0; i < 6; i++) { const b = shadow(new Mesh(new THREE.SphereGeometry(.17, 20, 14), new MeshStandardMaterial({ color: '#4a5788', roughness: .55 }))); add(b, [1.5, 1.85, 1.6, -1.5, -1.9, -1.2][i], .17, [1.2, 1.35, 1.65, 1.3, 1.15, 1.7][i]); } break;
    case 'log':
      add(logSlice(1.15, .42), -1.85, .21, -.4); add(logSlice(.85, .36), -1.75, .6, -.45, 0, 1); add(logSlice(1.0, .34), 1.85, .98, -.5, 1.3, 0, -.2);
      add(conifer(4.2, 1), .5, 0, -1.5, 0, 0, -.25); add(conifer(4, -1), -.5, 0, -1.6, 0, 0, .22); break;
    case 'flower': {
      const o = c1 === '#d83a5e' ? { petals: 7, rows: 3, len: .8, wid: .5 } : c1 === '#f2d23c' ? { petals: 6, len: 1.1, wid: .22 } : { petals: 5, rows: 2, len: .85, wid: .44 };
      const lf = () => leaf(1.2, .42, { base: '#2f6b35', light: '#7fae5a' });
      add(flower(c1, o), -1.75, .75, .3, .9, .3, .35, 1.15); add(flower(c1, o), 1.75, .7, .55, .95, -.3, -.3, 1.05); add(flower(c1, o), -1.25, 2.6, -1.1, .9, 0, .4); add(flower(c1, o), 1.35, 3.3, -1.2, .9, 0, -.4, 1.1); add(flower(c1, o), 2.35, 1.7, -.9, .9, 0, -.5, .85); add(flower(c1, o), -2.4, 1.75, -1, .9, 0, .5, .8);
      add(mesh(sprig({ height: 3.6, lean: 1.2, pairs: 5, make: lf })), .5, 0, -1.5, 0, 0, -.1); add(mesh(sprig({ height: 3, lean: -1.2, pairs: 5, make: lf })), -.5, 0, -1.5, 0, 0, .12); add(mesh([[lf()]]), 1.2, .08, 1.6, -1.4, 0, -.9); break;
    }
    case 'daisy': for (let i = 0; i < 9; i++) { const s = i - 4; add(daisy(c1, between(2.9, 4.9), s * .36), s * .3, 0, between(-1.6, -.7), 0, 0, -s * .06, 1.1); } add(daisy(c1, 1.9, .2), 3.75, .15, .9, 0, .2, 1.35, 1.1); break;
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
      const col = c1 || '#3a2c24', im = new THREE.InstancedMesh(lump(.15, .07, 3), new MeshStandardMaterial({ roughness: .7 }), 70), m = new THREE.Matrix4(), c = new Color();
      for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1, x = s * between(1.15, 2.9), z = between(-.6, 1.9); m.makeRotationY(i).setPosition(x, .15, z); im.setMatrixAt(i, m); im.setColorAt(i, c.set(col).offsetHSL(0, 0, between(-.03, .09))); }
      add(shadow(im), 0, 0, 0); const mk = () => leaf(1.15, .4, { base: '#2f6e34', light: '#7fb055' });
      add(mesh(sprig({ height: 4.4, lean: 1.4, pairs: 6, make: mk })), .5, 0, -1.4, 0, 0, -.1); add(mesh(sprig({ height: 4, lean: -1.4, pairs: 6, make: mk })), -.5, 0, -1.4, 0, 0, .12); break;
    }
  }
  return g;
}

/* ---------- дифузер, кокос, чаша ---------- */
export function mist(n = 90) {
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
  const wood = canvasTexture(512, 128, (x, w, h) => { x.fillStyle = '#c48a55'; x.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(${i % 2 ? '110,62,28' : '226,176,122'},${between(.12, .4)})`; x.lineWidth = between(1, 4); const y = rnd() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w / 3, y + between(-9, 9), w * .66, y + between(-9, 9), w, y); x.stroke(); } });
  const base = shadow(new Mesh(lathe([[0, 0], [1.42, 0], [1.5, .05], [1.52, .12], [1.52, .42], [1.48, .5], [0, .5]], 80), new MeshPhysicalMaterial({ map: wood, roughness: .5, clearcoat: .25 })));
  const dome = shadow(new Mesh(lathe([[1.4, .5], [1.45, .53], ...smooth([[1.46, .6], [1.42, 1], [1.2, 1.5], [.8, 1.86], [.36, 2.0]], 40), [.28, 2.0], [.24, 1.93], [0, 1.9]], 80), new MeshPhysicalMaterial({ color: 0xfaf7f2, roughness: .38, clearcoat: .3, clearcoatRoughness: .4 })));
  const slit = new Mesh(new THREE.TorusGeometry(1.43, .022, 8, 90), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc67a, emissiveIntensity: 1 }));
  slit.rotation.x = Math.PI / 2; slit.position.y = .53;
  g.add(base, dome, slit);
  const m = mist(); m.position.y = 1.95; g.add(m);
  g.userData = { mist: m, slit, dome, top: 1.98 };
  return g;
}
function ripples(r) {
  const g = new Group();
  for (let i = 0; i < 3; i++) { const t = new Mesh(new THREE.TorusGeometry(1, .018, 8, 64), new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, roughness: .1 })); t.rotation.x = Math.PI / 2; g.add(t); }
  g.userData.update = q => g.children.forEach((t, i) => { const k = Math.min(1, Math.max(0, q * 1.5 - i * .22)); t.scale.set(.05 + k * r, .05 + k * r, 1); t.material.opacity = k > 0 ? (1 - k) * .75 : 0; });
  return g;
}
export function coconut() {
  const g = new Group(), n = 72;
  const shell = lathe([[0, 0], ...smooth([[.5, .03], [1.1, .4], [1.42, 1], [1.45, 1.32]], 30), [1.38, 1.36]], n), p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + .012 * Math.sin(a * 34 + p.getY(i) * 6) + .01 * Math.sin(a * 13); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
  shell.computeVertexNormals();
  g.add(shadow(new Mesh(shell, new MeshStandardMaterial({ color: '#6a4227', roughness: .92, side: THREE.DoubleSide }))));
  g.add(shadow(new Mesh(lathe([[1.38, 1.36], [1.2, 1.36], ...smooth([[1.17, 1.3], [1.1, .95], [.7, .5], [0, .38]], 24)], n), new MeshStandardMaterial({ color: '#fffaf0', roughness: .5, side: THREE.DoubleSide }))));
  const oil = new Mesh(new THREE.CircleGeometry(1.14, 64), new MeshPhysicalMaterial({ color: '#fff3d2', roughness: .06, clearcoat: 1, transparent: true, opacity: .85 })); oil.rotation.x = -Math.PI / 2; oil.position.y = 1.1; g.add(oil);
  const r = ripples(1); r.position.y = 1.115; g.add(r);
  g.userData = { ripples: r, top: 1.12 };
  return g;
}
export function tumbler() {
  const g = new Group();
  const water = new Mesh(new THREE.CylinderGeometry(.92, .8, 1.5, 64), new MeshPhysicalMaterial({ color: '#dff1f5', roughness: .04, clearcoat: 1, transparent: true, opacity: .3 })); water.position.y = .92;
  const glass = new Mesh(lathe([[0, .02], [.82, 0], [.88, .06], [1.04, 2.1], [1.0, 2.13], [.96, 2.08], [.82, .17], [0, .15]], 72), new MeshPhysicalMaterial({ color: '#ffffff', roughness: .03, clearcoat: 1, transparent: true, opacity: .3, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }));
  glass.castShadow = true;
  const { slice } = citrusParts('#fbd62b', '#fbd62b', 0); slice.scale.setScalar(.62); slice.rotation.set(Math.PI / 2, .0, .0); slice.position.set(.98, 2.15, 0); slice.rotation.z = .25;
  const leafs = mesh([[place(leaf(.8, .28, { serr: .16, base: '#2f7d3b', light: '#86c46a', n: 16 }), new Vector3(-.35, 1.65, .2), new Vector3(-.5, .8, .3), .3)], [place(leaf(.65, .24, { serr: .16, base: '#2f7d3b', light: '#86c46a', n: 16 }), new Vector3(-.35, 1.65, .2), new Vector3(.3, .9, .4), 1)]]);
  const r = ripples(.8); r.position.y = 1.69;
  g.add(water, leafs, slice, r, glass);
  g.userData = { ripples: r, top: 1.68 };
  return g;
}
