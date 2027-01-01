// Jakość mierzona na zbiorze kontrolnym.
import fs from "node:fs"; import { performance } from "node:perf_hooks"; import { load, golden, measure } from "./eval.mjs"; import { Statutes, nearActs } from "../site/js/engine.js";
const R = new URL("../", import.meta.url), E = load(), G = golden(), M = f => measure(E, G.filter(f)).rows;
const dev = M(x => !x.held), held = M(x => x.held);
const at = (rows, hi) => { const s = rows.filter(r => r.R[0]?.p >= hi); return { precision: s.filter(r => r.pos === 0).length / (s.length || 1), share: s.length / rows.length, n: s.length }; };
// Progi są stałe i opierają się na skalibrowanej szansie: odpowiedź od razu od 60%, wybór tematu od 27%, niżej „nie wiem”.
const tHigh = .6, tLow = .27;
const mid = rows => { const s = rows.filter(r => r.R[0]?.p >= tLow && r.R[0].p < tHigh), c = s.filter(r => r.x.g.length); return { share: s.length / rows.length, inList: c.filter(r => r.pos >= 0 && r.pos < 5).length / (c.length || 1) }; };
const none = rows => ({ share: rows.filter(r => !(r.R[0]?.p >= tLow)).length / rows.length, uncovered: rows.filter(r => !r.x.g.length).length, refused: rows.filter(r => !r.x.g.length && !(r.R[0]?.p >= tLow)).length, wrongShown: rows.filter(r => !r.x.g.length && r.R[0]?.p >= tHigh).length });
const T = []; for (const x of G) { const a = performance.now(); E.rank(x.q, 6); T.push(performance.now() - a); } T.sort((a, b) => a - b);
const bins = [0, .2, .4, .6, .8, 1.01].slice(0, -1).map((lo, i, a) => { const hi = a[i + 1] ?? 1.01, s = held.filter(r => r.R[0]?.p >= lo && r.R[0].p < hi); return { lo, hi: Math.min(hi, 1), n: s.length, p: s.length ? +(s.reduce((u, r) => u + r.R[0].p, 0) / s.length).toFixed(3) : null, hit: s.length ? +(s.filter(r => r.pos === 0).length / s.length).toFixed(3) : null }; });
let law = null; if (fs.existsSync(new URL("dist/data/idx/meta.json", R))) { const rd = f => JSON.parse(fs.readFileSync(new URL("dist/data/idx/" + f + ".json", R))), L = new Statutes(rd("meta"), async k => rd(k)); let n = 0, t5 = 0;
  for (const r of held.filter(r => r.x.g.length)) { const src = new Set(r.x.g.flatMap(i => E.list.find(a => a.id === i)?.src.map(s => s.act + s.k) || [])); const o = await L.rank(new Map(E.query(r.x.q).m), 14, { near: nearActs(r.R) }); n++; if (o.slice(0, 5).some(x => src.has(x.act + x.n))) t5++; } law = { n, top5: +(t5 / n).toFixed(3) }; }
const sum = (f) => { const m = measure(E, G.filter(f)); return { n: m.n, top1: +m.top1.toFixed(4), top3: +m.top3.toFixed(4) }; };
const q = { dev0: sum(x => !x.held), held: { all: sum(x => x.held), real: sum(x => x.held && x.set === "real"), dictated: sum(x => x.held && x.set === "dictated") }, tHigh, tLow, shown: at(held, tHigh), choose: mid(held), none: none(held), dev: { shown: at(dev, tHigh), none: none(dev) }, bins, law, p50: +T[T.length >> 1].toFixed(1), p95: +T[Math.floor(T.length * .95)].toFixed(1) };
fs.writeFileSync(new URL("data/quality.json", R), JSON.stringify(q, null, 1)); console.log(JSON.stringify(q));
