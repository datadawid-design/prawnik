// Pomiar trafności na pytaniach, których system nie widział przy układaniu odpowiedzi.
import fs from "node:fs"; import crypto from "node:crypto"; import { pathToFileURL } from "node:url";
import { Answers, Vectors, DEF, stem, words, STOP } from "../site/js/engine.js";
const rd = f => JSON.parse(fs.readFileSync(new URL("../" + f, import.meta.url)));
export const load = (P = {}, useVec = true) => { let v = null; if (useVec) { const m = rd("site/data/vec.json"); v = new Vectors(m.vocab, m.dim, new Int8Array(fs.readFileSync(new URL("../site/data/vec.bin", import.meta.url)))); }
  return new Answers(rd("data/answers.json"), rd("content/areas.json"), rd("content/lexicon.json"), v, P); };
export const golden = () => ["real", "dictated"].flatMap(k => fs.readFileSync(new URL(`../tests/golden/${k}.tsv`, import.meta.url), "utf8").trim().split("\n").map(l => { const [q, g] = l.split("\t"); const h = crypto.createHash("sha1").update(q).digest()[0]; return { q, g: g === "-" ? [] : g.split(","), set: k, held: h % 2 === 1 }; }));
export function measure(E, G) {
  let n = 0, t1 = 0, t3 = 0, mrr = 0; const miss = [], rows = []; const ids = new Set(E.list.map(a => a.id));
  for (const x of G) { const g = x.g.filter(i => ids.has(i)); const R = E.rank(x.q, 6); const pos = R.findIndex(r => x.g.includes(r.r.id)); rows.push({ x, R, pos, cov: g.length > 0 });
    if (!x.g.length) continue; n++; if (pos === 0) t1++; if (pos >= 0 && pos < 3) t3++; if (pos >= 0) mrr += 1 / (pos + 1); if (pos !== 0) miss.push([x.q, x.g, R.slice(0, 3).map(r => r.r.id + " " + r.score.toFixed(2)), pos]); }
  return { n, top1: t1 / n, top3: t3 / n, mrr: mrr / n, miss, rows };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const G = golden(), E = load({}, !process.argv.includes("--novec")); const show = process.argv.includes("--miss");
  for (const [nm, f] of [["robocze", x => !x.held], ["kontrolne", x => x.held]]) for (const s of ["real", "dictated"]) { const m = measure(E, G.filter(x => f(x) && x.set === s)); console.log(nm.padEnd(10), s.padEnd(9), "n=" + m.n, "trafne 1.:", (m.top1 * 100).toFixed(1) + "%", "w 3:", (m.top3 * 100).toFixed(1) + "%", "MRR", m.mrr.toFixed(3)); if (show && nm === "robocze") m.miss.forEach(x => console.log("   ", x[3], x[0].slice(0, 80), "=>", x[1].join(","), "|", x[2].join(" ; "))); }
}
