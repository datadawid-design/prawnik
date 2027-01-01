// Składa gotową stronę w dist/: odpowiedzi, podzielone teksty ustaw, indeks przepisów, przegląd tygodnia i pamięć offline.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { fileURLToPath } from "node:url";
import { stem, words, STOP, DEF, shardOf } from "../site/js/engine.js";
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), D = path.join(R, "dist");
const rd = f => JSON.parse(fs.readFileSync(path.join(R, f))), ex = f => fs.existsSync(path.join(R, f));
const wr = (f, o) => { const p = path.join(D, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof o === "string" ? o : JSON.stringify(o)); };
const key = n => n.replace(/\^\{([^}]+)\}/g, "_$1");
fs.rmSync(D, { recursive: true, force: true }); fs.cpSync(path.join(R, "site"), D, { recursive: true });
const Q = ex("data/quality.json") ? rd("data/quality.json") : {}, tune = rd("content/tuning.json"), P = { ...DEF, ...tune.params, ...(Q.tHigh ? { tHigh: Q.tHigh, tLow: Q.tLow } : {}) };
const index = rd("data/acts-index.json"), answers = rd("data/answers.json"), late = ex("data/unmerged.json") ? rd("data/unmerged.json") : {};
const ALIAS = rd("content/aliases.json");
/* teksty ustaw w paczkach po ok. 70 kB */
const post = new Map(), arts = [], meta = []; let total = 0;
for (const [ai, a] of index.entries()) {
  const d = rd(`data/acts/${a.id}.json`), chunks = []; let cur = [], size = 0; const toc = [];
  for (const x of d.arts) {
    const o = { n: key(x.n), d: x.n, t: x.t, ...(x.h ? { h: x.h } : {}), ...(x.pending ? { p: x.pending } : {}) }; const s = JSON.stringify(o).length;
    if (size + s > 70000 && cur.length) { chunks.push(cur); cur = []; size = 0; } toc.push([o.n, chunks.length]); cur.push(o); size += s;
    const w = words(x.t + " " + (Array.isArray(x.h) ? x.h.slice(-1).join(" ") : x.h || "")).filter(t => t.length > 1 && !STOP.has(t)); if (!x.t || x.t.length < 25) continue;
    const tf = new Map(); for (const t of w) { const k = stem(t, P); tf.set(k, (tf.get(k) || 0) + 1); } const id = arts.length; arts.push([ai, o.n, w.length]); total += w.length;
    for (const [k, n] of tf) { if (!post.has(k)) post.set(k, []); post.get(k).push([id, n]); }
  }
  if (cur.length) chunks.push(cur); chunks.forEach((c, i) => wr(`data/akty/${a.id}/${i}.json`, c));
  wr(`data/akty/${a.id}/spis.json`, toc);
  meta.push({ id: a.id, name: a.name, short: a.short, title: a.title, eli: a.eli, url: a.url, pdf: a.pdf, stamp: a.stamp, basis: a.basis, asOf: a.asOf, area: a.area, count: a.alive, pending: a.pending, alias: ALIAS[a.id] || [], late: late[a.id] || [] });
}
const shards = {}; for (const [k, v] of post) { if (v.length > arts.length * .25) continue; const s = shardOf(k); (shards[s] ||= {})[k] = v.flatMap(([id, n], i) => [id - (i ? v[i - 1][0] : 0), Math.min(n, 9)]); }
for (const [s, o] of Object.entries(shards)) wr(`data/idx/${s}.json`, o);
wr("data/idx/meta.json", { N: arts.length, avg: Math.round(total / arts.length), arts, acts: index.map(a => a.id), shards: Object.keys(shards) });
wr("data/akty.json", meta); wr("data/odpowiedzi.json", answers); for (const f of ["areas", "lexicon"]) wr(`data/${f}.json`, rd(`content/${f}.json`));
wr("data/parametry.json", P);
/* przegląd tygodnia, kalendarz, stan */
const W = ex("data/weekly") ? fs.readdirSync(path.join(R, "data/weekly")).filter(f => /^\d{4}-\d\d\.json$/.test(f)).sort().reverse() : [];
W.forEach(f => wr(`data/tydzien/${f}`, rd(`data/weekly/${f}`))); wr("data/tydzien/spis.json", W.map(f => { const w = rd(`data/weekly/${f}`); return { id: w.id, from: w.from, to: w.to, title: w.title, edited: !!w.edited }; }));
if (ex("content/calendar.json")) wr("data/kalendarz.json", rd("content/calendar.json")); if (ex("content/guides.json")) wr("data/pisma.json", rd("content/guides.json"));
const q = ex("data/quality.json") ? rd("data/quality.json") : {};
wr("data/stan.json", { built: new Date().toISOString(), asOf: index[0].asOf, answers: answers.length, sources: answers.reduce((a, r) => a + r.src.length, 0), acts: index.length, articles: arts.length, review: answers.filter(a => a.status !== "ok").length, late: Object.values(late).flat().length, quality: q, tuning: { cycles: tune.cycles, accepted: tune.accepted, dev: q.dev0 || tune.dev, held: q.held || tune.held, log: tune.log } });
/* kanał RSS przeglądu */
const X = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c])), BASE = "https://datadawid-design.github.io/prawnik/";
wr("tydzien.xml", `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Prawnik: przegląd tygodnia</title><link>${BASE}</link><description>Zmiany w prawie, co tydzień</description><language>pl</language>${W.slice(0, 20).map(f => { const w = rd(`data/weekly/${f}`); return `<item><title>${X(w.title)}</title><link>${BASE}#/tydzien/${w.id}</link><guid isPermaLink="false">prawnik-${w.id}</guid><pubDate>${new Date(w.to + "T06:00:00Z").toUTCString()}</pubDate><description>${X((w.top || []).map(t => t.t).join(" · "))}</description></item>`; }).join("")}</channel></rss>`);
/* wersja zasobów i lista do pamięci offline */
const files = []; const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.relative(D, path.join(d, e.name)))); walk(D);
const h = crypto.createHash("sha1"); files.sort().forEach(f => { if (f !== "sw.js") h.update(f).update(fs.readFileSync(path.join(D, f))); }); const v = h.digest("hex").slice(0, 10);
const core = files.filter(f => !/^data\/(akty\/|idx\/|tydzien\/\d)|^sw\.js|\.map$|^404|^tydzien\.xml/.test(f) || f === "data/idx/meta.json");
for (const f of ["sw.js", "index.html"]) { const p = path.join(D, f); if (fs.existsSync(p)) fs.writeFileSync(p, fs.readFileSync(p, "utf8").replaceAll("__V__", v).replace("/*__CORE__*/[]", JSON.stringify(["./", ...core]))); }
const sz = fs.readdirSync(path.join(D, "data/idx")).map(f => [f, fs.statSync(path.join(D, "data/idx", f)).size]).sort((a, b) => b[1] - a[1]);
console.log(`wersja ${v} plików ${files.length} artykułów w indeksie ${arts.length} słów ${post.size} paczek ${sz.length} największe ${sz.slice(0, 4).map(x => x.join(":")).join(" ")}`);
