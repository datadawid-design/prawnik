// 230 automatycznych cykli: zmień parametr -> policz wynik na zbiorze roboczym -> zachowaj tylko poprawę.
// Zbiór kontrolny liczony jest dopiero po zakończeniu i niczego nie zmienia.
import fs from "node:fs"; import { DEF } from "../site/js/engine.js"; import { load, golden, measure } from "./eval.mjs";
const N = +(process.argv[2] || 230), OUT = process.argv.includes("--save");
let seed = 20270101; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const G = golden(), dev = G.filter(x => !x.held), held = G.filter(x => x.held);
const KEYS = { k1: [.3, 2.5], b: [0, 1], wQ: [1, 9], wV: [1, 9], wA: [.2, 4], wB: [.05, 2], wArea: [0, 2], syn: [0, 1], fuzzy: [0, 1], aBm: [0, 2.5], aVar: [0, 2.5], aCov: [0, 1.5], aCore: [0, 2], wId: [0, 8], aId: [0, 2], kBm: [1, 30], minStem: [3, 4], maxStem: [8, 10] };
const INT = new Set(["minStem", "maxStem"]);
const soft = E => { // gładka miara: log-prawdopodobieństwo poprawnej odpowiedzi + trafność
  let L = 0, n = 0; const m = measure(E, dev);
  for (const r of m.rows) { if (!r.x.g.length) continue; n++; const R = E.rank(r.x.q, 12); const Z = R.map(a => Math.exp(a.score / .12)); const z = Z.reduce((a, b) => a + b, 0); const g = R.reduce((a, x, i) => a + (r.x.g.includes(x.r.id) ? Z[i] : 0), 0); L += Math.log(Math.max(g / z, 1e-4)); }
  return { obj: L / n * .25 + m.mrr + .5 * m.top1, top1: m.top1, top3: m.top3, mrr: m.mrr };
};
let P = { ...DEF }; delete P.cal; let E = load(P), best = soft(E); const log = [{ cykl: 0, zmiana: "start", ...best, ok: true }];
const names = Object.keys(KEYS), gain = Object.fromEntries(names.map(k => [k, 1]));
for (let i = 1; i <= N; i++) {
  const Q = { ...P }, ch = []; const c = rnd() < .7 ? 1 : 2;
  for (let j = 0; j < c; j++) { const tot = names.reduce((a, k) => a + gain[k], 0); let r = rnd() * tot, k = names[0]; for (const x of names) { r -= gain[x]; if (r <= 0) { k = x; break; } }
    const [lo, hi] = KEYS[k]; let v = INT.has(k) ? Math.round(Q[k] + (rnd() < .5 ? -1 : 1)) : Q[k] * Math.exp((rnd() - .5) * 1.2) + (Q[k] < .05 ? rnd() * .2 : 0); v = Math.min(hi, Math.max(lo, v)); Q[k] = INT.has(k) ? v : +v.toFixed(3); ch.push(`${k} ${P[k]}→${Q[k]}`); gain[k] = Math.max(.35, gain[k] * .93); var last = k; }
  const s = soft(load(Q)); const ok = s.obj > best.obj + 1e-5; log.push({ cykl: i, zmiana: ch.join(", "), ...s, ok });
  if (ok) { P = Q; best = s; gain[last] *= 1.8; }
}
E = load(P); const h = s => measure(E, held.filter(x => !s || x.set === s));
// kalibracja: regresja logistyczna na parach (pytanie, kandydat) ze zbioru roboczego
const X = [], Y = []; for (const x of dev) { const R = E.rank(x.q, 12); const all = R; for (let i = 0; i < 3; i++) { X.push(E.feats(R[i], all, i)); Y.push(x.g.includes(R[i].r.id) ? 1 : 0); } }
const w = new Array(X[0].length).fill(0); for (let t = 0; t < 30000; t++) { const g = new Array(w.length).fill(0); for (let i = 0; i < X.length; i++) { const p = 1 / (1 + Math.exp(-X[i].reduce((a, v, k) => a + v * w[k], 0))); for (let k = 0; k < w.length; k++) g[k] += (p - Y[i]) * X[i][k]; } for (let k = 0; k < w.length; k++) w[k] -= .6 * (g[k] / X.length + (k ? .002 * w[k] : 0)); }
P.cal = w.map(v => +v.toFixed(3)); E = load(P);
const acc = log.filter(l => l.ok && l.cykl).length;
const H = { all: h(), real: h("real"), dictated: h("dictated") }; const f = m => ({ n: m.n, top1: +m.top1.toFixed(4), top3: +m.top3.toFixed(4), mrr: +m.mrr.toFixed(4) });
console.log("cykle:", N, "przyjęte:", acc, "robocze", f(log.filter(l => l.ok).at(-1).top1 ? measure(E, dev) : {}), "\nkontrolne", f(H.all), "\n  forum", f(H.real), "\n  dyktowane", f(H.dictated)); console.log(JSON.stringify(P));
if (OUT) fs.writeFileSync(new URL("../content/tuning.json", import.meta.url), JSON.stringify({ params: P, cycles: N, accepted: acc, dev: f(measure(E, dev)), held: { all: f(H.all), real: f(H.real), dictated: f(H.dictated) }, log: log.map(l => ({ c: l.cykl, z: l.zmiana, o: +l.obj.toFixed(4), t: +l.top1.toFixed(4), k: l.ok ? 1 : 0 })) }, null, 0));
