// Всичко 3D се смята и рисува тук, в отделна нишка. Така страницата се скролва плавно, дори 3D сцената да е тежка.
import { env } from './models.js?v=e19a7f3c';
import { Stage, Mixer } from './scene.js?v=e19a7f3c';
import oils from './oils.js?v=e19a7f3c';

const kinds = { Stage, Mixer }, all = {};
let fonts;
onmessage = async ({ data: { id, op, args } }) => {
  try {
    if (op === 'env') {
      Object.assign(env, args[0]);
      // етикетите на шишетата имат свой шрифт
      fonts = typeof FontFace === 'undefined' || !self.fonts ? Promise.resolve() : Promise.all(args[1].map(([url, range]) => {
        const f = new FontFace('Sofia Sans Semi Condensed', `url(${url})`, { weight: '1 1000', unicodeRange: range }); self.fonts.add(f); return f.load().catch(() => {});
      }));
      return;
    }
    if (op === 'new') {
      const v = all[id] = { ask: [], it: null }, [kind, canvas, dpr, w, h, tale] = args;
      await fonts;
      const it = new kinds[kind](canvas, dpr); it.hold = true; it.tale = tale; it.size(w, h);
      v.ask.forEach(([o, a]) => run(it, o, a)); v.it = it;
      await it.warm();
      postMessage({ id, ok: true }); it.wake();
      return;
    }
    const s = all[id]; if (!s) return;
    if (s.it) run(s.it, op, args); else s.ask.push([op, args]);
  } catch (e) { postMessage({ id, err: String(e && e.message || e) }); }
};
const run = (it, op, args) => it[op](...(op === 'setOil' ? [oils[args[0]]] : args));
