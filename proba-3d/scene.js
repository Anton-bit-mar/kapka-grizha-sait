// Сцените: Stage (шишето и историята на капката) и Mixer (дифузерът).
import * as THREE from './lib/three.module.min.js';
import { studioEnv, bottle, rollOn, flora, drop, diffuser, coconut, tumbler, mist, soil, stump, groundFor, GROUND_H } from './models.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const back = x => 1 + 2.3 * Math.pow(x - 1, 3) + 1.3 * Math.pow(x - 1, 2);   // леко прехвърляне при влизане
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const instantly = age => age >= 9 && age < 9.05;
function dispose(o) {
  o.traverse(m => {
    m.geometry?.dispose();
    for (const k of [m.material].flat()) if (k) { for (const t of new Set([k.map, k.bumpMap])) if (t && !t.userData.shared) t.dispose(); k.dispose(); }
  });
}

// тъмното петно там, където предметът опира в масата, и топлото петно от светлина през стъклото
let spot;
function touch(w, d, color, opacity, x = 0, z = 0) {
  spot ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 6, 64, 64, 64); [[0, 1], [.45, .8], [.66, .36], [.85, .08], [1, 0]].forEach(([s, a]) => r.addColorStop(s, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.userData.shared = true; return t; })();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: spot, color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .006, z); m.renderOrder = -1; m.userData.o = opacity;
  return m;
}

class Base {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap   /* с радиус: сянката е мека */;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.scene = new THREE.Scene();
    this.scene.environment = studioEnv(r);
    this.scene.environmentIntensity = .62;
    this.camera = new THREE.PerspectiveCamera(26, 1, 1, 60);
    const key = new THREE.DirectionalLight(0xfff0d8, 3);
    key.position.set(-5.5, 9, 6.5); key.castShadow = true;
    key.shadow.mapSize.setScalar(matchMedia('(max-width: 820px)').matches ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -4, near: 1, far: 26 });
    key.shadow.radius = matchMedia('(max-width: 820px)').matches ? 3.5 : 6; key.shadow.normalBias = .03;
    const fill = new THREE.DirectionalLight(0xffffff, .7); fill.position.set(6, 4, 5);
    // дневна светлина: топло слънце, небе отгоре и отразено от земята
    this.scene.add(key, fill, new THREE.HemisphereLight(0xd6ebff, 0xb99a78, .45));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShadowMaterial({ opacity: .26 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.floor = floor;
    this.scene.add(floor);
    this.visible = false; this.paused = false; this.time = 0; this.slow = 0;
    this.view = { x: .5, y: .5, h: 7 };
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  }
  // x, y: къде в платното стои центърът на сцената (0..1); h: колко единици височина се виждат
  frame(x, y, h, lookY = 2.6) { Object.assign(this.view, { x, y, h, lookY }); this.resize(); }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const v = this.view, c = this.camera;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    c.aspect = w / h;
    const d = v.h / 2 / Math.tan(c.fov * Math.PI / 360);
    c.position.set(0, (v.lookY ?? 2.6) + d * .13, d);
    c.lookAt(0, v.lookY ?? 2.6, 0);
    c.setViewOffset(w, h, (.5 - v.x) * w, (.5 - v.y) * h, w, h);
    this.ready = true;
    if (this.paused || !this.raf) this.draw(0);
  }
  wake() {
    const go = this.visible && !document.hidden && !this.paused;
    if (go && !this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); }
    if (!go && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }
  tick(now) {
    this.raf = requestAnimationFrame(t => this.tick(t));
    const dt = (now - this.last) / 1000; this.last = now;
    // ако устройството се затруднява, намаляваме резолюцията вместо плавността
    if (dt < .5) this.slow = this.slow * .95 + dt * .05;
    if (this.slow > .028 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - .35); this.slow = .016; this.resize(); }
    this.draw(Math.min(dt, .05));
  }
  draw(dt) {
    if (!this.ready) return;
    this.time += dt;
    this.update(dt, this.time);
    this.renderer.render(this.scene, this.camera);
  }
  // за заснемане на отделни кадри
  settle(seconds = 3) { for (let i = 0; i < seconds * 30; i++) { this.time += 1 / 30; this.update(1 / 30, this.time); } this.renderer.render(this.scene, this.camera); }
}

export class Stage extends Base {
  constructor(canvas) {
    super(canvas);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.oil = null; this.t = 0; this.shown = 0;
    this.yaw = 0; this.vel = 0; this.goal = 0; this.idle = 9; this.px = 0; this.py = 0;
    this.leaving = [];
    this.vessels = null; this.allow = [true, true, true];
    this.grounds = {}; this.gk = 0;
    this.under = touch(3, 3, '#2a1408', .62); this.glow = touch(3.4, 1.5, '#ff9a2e', .2, 2.0, -1.15); this.glow.rotation.z = .55; this.scene.add(this.under, this.glow);
    this.base = touch(8.2, 5.6, '#2a1408', .6); this.scene.add(this.base);
    this.drop = drop(); this.drop.visible = false; this.scene.add(this.drop);
    this.bindDrag();
  }
  bindDrag() {
    const c = this.canvas; let x0 = null;
    c.addEventListener('pointerdown', e => { x0 = e.clientX; this.vel = 0; this.drag = true; c.setPointerCapture(e.pointerId); c.classList.add('grab'); });
    c.addEventListener('pointermove', e => {
      const b = c.getBoundingClientRect();
      if (e.pointerType === 'mouse') { this.px = (e.clientX - b.left) / b.width - .5; this.py = (e.clientY - b.top) / b.height - .5; }
      if (x0 === null) return;
      const d = (e.clientX - x0) * .011; x0 = e.clientX; this.yaw += d; this.vel = d * 60; this.idle = 0;
    });
    const up = () => { x0 = null; this.drag = false; c.classList.remove('grab'); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }
  flip() { this.goal = this.goal ? 0 : Math.PI; this.vel = 0; this.idle = 99; return !!this.goal; }
  setOil(p, instant) {
    if (this.oil === p) return;
    this.oil = p; this.floor.material.color.set(p.pal.deep).multiplyScalar(.45);
    const k = p.m === 'bottle' ? 1 : .66; this.under.scale.setScalar(k); this.glow.scale.setScalar(k);
    this.tone = new THREE.Color(p.pal.c); this.gkind = groundFor(p.pl);
    if (!this.grounds[this.gkind]) { const g = this.grounds[this.gkind] = this.gkind === 'soil' ? soil() : stump(); g.userData.k = 0; this.scene.add(g); }
    this.allow = ['A', 'T', 'K'].map(k => p.o.u.includes(k));
    if (this.item) this.leaving.push({ item: this.item, plants: this.plants, a: this.age });
    this.item = p.m === 'bottle' ? bottle(p) : rollOn(p);
    this.plants = flora(p.pl);
    this.plants.children.forEach((h, i) => { h.userData = { home: h.position.clone(), delay: .12 + i * .045 }; });
    this.root.add(this.item, this.plants);
    this.age = instant || calm ? 9 : 0;
    this.goal = 0; this.yaw = instant || calm ? 0 : -2.4; this.vel = 0; this.idle = 9;
    if (!this.raf) this.draw(0);
  }
  setStory(t) { this.t = t; if (t > 0 && !this.vessels) this.makeVessels(); if (!this.raf && this.ready && this.visible) this.draw(0); }
  makeVessels() {
    this.vessels = [diffuser(), coconut(), tumbler()];
    this.vessels.forEach((v, i) => { v.visible = false; v.add(touch([4.5, 3.4, 2.9][i], [4.5, 3.4, 2.9][i], '#2a1408', .55)); this.scene.add(v); });
  }
  // след капката водата или маслото в съда поема цвета на етикета
  dye(u, hit) {
    if (!u.water) return;
    u.pure ||= [u.water.color.clone(), u.water.emissive.clone()];
    u.water.color.copy(u.pure[0]).lerp(this.tone, hit * .6); u.water.emissive.copy(u.pure[1]).lerp(this.tone, hit * .6);
  }
  // k: 0 = прибрано, 1 = на място
  pose(plants, age, out) {
    plants.children.forEach(h => {
      const { home, delay } = h.userData, a = clamp((age - delay) / .75), k = (a < 1 ? Math.max(0, back(a)) : 1) * (1 - out);
      h.visible = k > .05;
      h.scale.setScalar(Math.max(.001, k));
      h.position.copy(home); h.position.x *= 1 + out * 1.6; h.position.y -= out * .8;
      h.rotation.z = (1 - k) * .35 * Math.sign(home.x || 1) + (calm ? 0 : Math.sin(this.time * .8 + home.x * 2) * .008);
    });
  }
  update(dt, time) {
    if (!this.item) return;
    this.age += dt;
    this.shown = dt ? lerp(this.shown, this.t, 1 - Math.exp(-dt * 11)) : this.t;
    const t = this.shown, open = smooth(.05, .24, t), it = this.item, u = it.userData;
    // въртене
    this.idle += dt;
    if (!this.drag) {
      this.yaw += this.vel * dt; this.vel *= Math.exp(-dt * 2.6);
      if (this.idle > 2.2 || open > .1) { const full = Math.PI * 2, g = this.goal + Math.round((this.yaw - this.goal) / full) * full; this.yaw = lerp(this.yaw, g, 1 - Math.exp(-dt * 4)); }
    }
    const enter = clamp(this.age / .9), sway = calm ? 0 : Math.sin(time * .55) * .09 * (1 - open);
    // накланяне: гърлото остава над съда, тялото се вдига надясно
    const a = 2.25 * open, s = lerp(1, .74, open), my = u.mouth * s, lift = smooth(0, .5, open);
    const mx = 0, mTop = lerp(my, 3.75, lift);
    it.rotation.set(0, 0, a); it.scale.setScalar(s * (enter < 1 ? Math.max(.01, back(enter)) : 1));
    it.position.set(mx + Math.sin(a) * my, mTop - Math.cos(a) * my, 0);
    it.rotateY(this.yaw * (1 - open) + sway + this.px * .35 * (1 - open));
    const c = smooth(0, .42, open);
    u.cap.position.set(-c * 1.5, c * 2.4, 0); u.cap.rotation.set(0, c * 9, c * .7); u.cap.scale.setScalar(Math.max(.001, 1 - smooth(.55, 1, c))); u.cap.visible = c < .99;
    // основата: при смяна на маслото се сменя, при разказа потъва и подът се вдига на нейно място
    const sink = smooth(.0, .16, t); let k = 0;
    for (const [n, g] of Object.entries(this.grounds)) {
      const want = n === this.gkind ? 1 : 0, u = g.userData;
      u.k = instantly(this.age) ? want : clamp(u.k + (want ? dt : -dt) * 2.6);
      const q = (u.k < 1 && want ? Math.max(0, back(u.k)) : u.k) * (1 - sink);
      g.visible = q > .02; g.scale.setScalar(Math.max(.001, q)); k = Math.max(k, Math.min(1, u.k) * (1 - sink));
    }
    this.floor.position.y = -GROUND_H * (1 - sink); this.base.position.y = this.floor.position.y + .006;
    this.base.material.opacity = this.base.userData.o * k;
    for (const s of [this.under, this.glow]) s.material.opacity = s.userData.o * (1 - smooth(0, .06, t)) * clamp(enter);
    this.pose(this.plants, this.age, smooth(.02, .17, t));
    // старото масло си тръгва
    this.leaving = this.leaving.filter(l => {
      l.k = (l.k || 0) + dt * 3.2;
      const k = 1 - smooth(0, 1, l.k);
      l.item.scale.setScalar(Math.max(.001, k)); l.item.rotation.y += dt * 9;
      this.pose(l.plants, 9, 1 - k);
      if (l.k < 1 && dt) return true;
      this.root.remove(l.item, l.plants); dispose(l.item); dispose(l.plants); return false;
    });
    // трите употреби
    this.drop.visible = false;
    if (this.vessels) {
      const A = .26, W = .235, idx = smooth(A + W * .82, A + W * 1.12, t) + smooth(A + W * 1.82, A + W * 2.12, t), rise = smooth(.13, .27, t);
      this.vessels.forEach((v, i) => {
        const x = (i - idx) * 7;
        v.visible = rise > .01 && Math.abs(x) < 6.9;
        v.position.set(x, (rise - 1) * 5, 0); v.rotation.y = x * .35 + (i === 2 ? -.5 : 0);
        const q = clamp((t - (A + W * i)) / W), grow = smooth(.08, .3, q), ok = this.allow[i], fall = clamp((q - .32) / .2), hit = ok ? clamp((q - .52) / .3) : 0, y0 = 3.42, y1 = v.userData.top;
        v.userData.ripples?.userData.update(hit); this.dye(v.userData, hit);
        if (v.userData.mist) { v.userData.mist.userData.update(time, ok ? smooth(.5, .72, q) : 0); v.userData.slit.material.emissiveIntensity = .3 + hit * 1.6; }
        if (ok && q > .08 && q < .53 && Math.abs(x) < .4) {
          this.drop.visible = true;
          this.drop.position.set(0, lerp(y0, y1 - .4, fall * fall), 0);
          this.drop.scale.set(grow, grow * (1 + fall * .35), grow).multiplyScalar(1.1);
        }
      });
    }
    this.camera.position.x = lerp(this.camera.position.x, this.px * .5, .06);
    this.camera.lookAt(0, this.view.lookY ?? 2.6, 0);
  }
}

export class Mixer extends Base {
  constructor(canvas) {
    super(canvas);
    this.dif = diffuser(); this.dif.add(touch(4.5, 4.5, '#2a1408', .55)); this.scene.add(this.dif);
    this.color = new THREE.Color('#fff'); this.target = new THREE.Color('#fff');
    this.amount = 0; this.want = 0; this.falling = []; this.glow = 0;
  }
  // colors: цветовете на избраните масла; added: цветът на току-що добавеното
  set(colors, added) {
    const m = new THREE.Color(0, 0, 0);
    colors.forEach(c => m.add(new THREE.Color(c)));
    this.dyeTo ||= new THREE.Color('#58c4ea'); this.dyeTo.set('#58c4ea');
    if (colors.length) { m.multiplyScalar(1 / colors.length); this.dyeTo.lerp(m, .8); this.target.copy(m).lerp(new THREE.Color('#fff'), .45); }
    this.want = colors.length ? .6 + colors.length * .16 : 0;
    if (added) { const d = drop(); d.material.color.set(added); d.material.emissive.set(added); d.position.set(0, 6.2, 0); d.scale.setScalar(1.5); this.scene.add(d); this.falling.push(d); }
    if (!this.raf) this.draw(0);
  }
  update(dt, time) {
    const k = 1 - Math.exp(-dt * 1.8);
    this.color.lerp(this.target, k); this.amount = lerp(this.amount, this.want, k); this.glow = lerp(this.glow, 0, k);
    const u = this.dif.userData;
    u.mist.userData.update(time, this.amount);
    u.mist.children.forEach(s => s.material.color.copy(this.color));
    if (this.dyeTo) u.water.color.lerp(this.dyeTo, k); u.water.emissive.copy(u.water.color); u.ripples.userData.update(this.hit = Math.min(1, (this.hit ?? 1) + dt * .9));
    u.slit.material.emissive.copy(this.color); u.slit.material.color.copy(this.color); u.slit.material.emissiveIntensity = .25 + this.amount * .8 + this.glow * 2;
    this.dif.rotation.y = calm ? 0 : Math.sin(time * .3) * .25;
    this.falling = this.falling.filter(d => {
      d.userData.v = (d.userData.v || 0) + dt * 14; d.position.y -= d.userData.v * dt; d.scale.y = 1.5 + d.userData.v * .05;
      if (d.position.y > u.top) return true;
      this.glow = 1; this.hit = 0; this.scene.remove(d); dispose(d); return false;
    });
  }
}
