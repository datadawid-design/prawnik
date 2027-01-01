// Wyszukiwarka odpowiedzi. Działa w całości w przeglądarce: bez serwera, bez modelu językowego, bez kluczy.
// Kolejność: wskazany artykuł -> sytuacja pilna -> sprawdzona odpowiedź -> przepisy -> "nie wiem".
export const fold = s => String(s).toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const SUP = { "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁰": "0" };
const NUM = { jeden: 1, jedna: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, piec: 5, szesc: 6, siedem: 7, osiem: 8, dziewiec: 9, dziesiec: 10, czternascie: 14 };

// Zamiana zapisów potocznych i dyktowanych na jedną postać, zanim tekst zostanie podzielony na słowa.
const PRE = [
  [/\b(el|l)[\s-]*(cztery|4)\b/g, " l4 "], [/\bb\s*(2|two|tu)\s*b\b|\bbi tu bi\b/g, " b2b "], [/\bocee?\b|\bo\.\s*c\.\b/g, " oc "],
  [/\bsp(olka)?\.?\s*z\.?\s*o\.?\s*o\b\.?|\bzoo\b/g, " spolka zoo "], [/\bksef\w*\b|\bk s e f\b/g, " ksef "], [/\bvatowi?e?c\w*\b/g, " vat "],
  [/\bna gebe\b|\bna slowo\b/g, " bez umowy ustnie "], [/\bna czarno\b/g, " bez umowy czarno "], [/\bpo pijaku\b|\bpijan\w*\b|\bnachlan\w*\b/g, " alkohol nietrzezwy "],
  [/\bprawk\w*\b|\bprawojazdy\b/g, " prawo jazdy "], [/\bnajnizsz\w* krajow\w*\b|\bminimaln\w* krajow\w*\b/g, " placa minimalna "], [/\bsor\w{0,2}\b/g, " szpital sor "],
];
export const STOP = new Set(("a aby ale albo ani az bardzo bede bedzie beda bez bo by byc byl byla bylo byly bym bys chce chcialbym chcialabym chcialem chyba ci cie co czy czyli da dla do gdy gdzie go i ich ile im ja jak jaka jaki jakie jakies jakis jako jego jej jemu jest jestem jesli jezeli juz kiedy kto ktora ktore ktory ktorego ktorych ktos ku lub ma maja mam mamy mi mial miala miec mna mnie moge mogl moj moja moje mojego mojej mozna moze mu my na nad nam nas nasz nic nich nie niego niej niem nim no o od ode on ona one oni ono oraz pan pani po pod podobno ponad poniewaz potem prosze przed przez przy raz sa se siebie sie skoro soba sobie sa ta tak taka taki takie tam te tego tej temat tematu ten teraz tez to tobie toba tu twoj ty tych tylko tym tymi u w we wiec wiem wlasnie wszystko z za zawsze ze zeby zostac znaczy zrobic mozliwe mozliwosc nalezy pytanie pytan kilka prosba pomoc jeszcze wczoraj dzis dzisiaj jutra niby takiego wogole ogole ciagle mowi powiedzial").split(" "));

const SUF = "owaniami owaniach owaniem owania owaniu owanie owanych owanymi owanego owanej owany owana owane owalem owalam owala owali owal ujacych ujacego ujacy ujaca ujace eniami eniach eniem enia eniu enie aniami aniach aniem ania aniu anie osciami osciach oscia osci osc iwszy ajacego ajacych ajacy ajaca ajace owego owych owymi owej owym owy owa owe owi nego nych nymi nej nym ny na ne ni iego iej iemu alem alam alas ales ala ali aly ilem ilam ila ili ily il al icie ecie iemy amy emy imy asz esz isz acie aja uja eja iami iach iom ami ach ego emu ymi imi ych ich iem em om ow ym im ej iu ia ie ic ac ec yc aj a e i o u y".split(" ").sort((a, b) => b.length - a.length);
export function stem(t, P = DEF) {
  if (/\d/.test(t) || t.length <= 3) return t;
  let s = t;
  for (const x of SUF) if (s.length - x.length >= P.minStem && s.endsWith(x)) { s = s.slice(0, -x.length); break; }
  s = s.replace(/(dz|rz|sz|cz|[szc])i?$/, m => ({ dz: "d", rz: "r", sz: "s", cz: "k", s: "s", z: "z", c: "c" }[m.replace("i", "")] ?? m)).replace(/i$/, "");
  return s.slice(0, P.maxStem);
}
export function words(text) {
  let s = " " + fold(text).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, c => SUP[c]) + " ";
  for (const [a, b] of PRE) s = s.replace(a, b);
  return s.match(/[a-z]+\d*[a-z]*\d*|\d+/g) || [];
}

// Parametry dobrane automatycznie na zbiorze roboczym (pipeline/tune.mjs). Zbiór kontrolny nie brał udziału w strojeniu.
export const DEF = {
  minStem: 3, maxStem: 8, k1: 1.2, b: .55, wQ: 4, wV: 3, wA: 1.2, wB: .5, wArea: .6,
  syn: .55, fuzzy: .6, aBm: .9, aVar: 1.1, aSem: 1.0, aDoc: .35, aCov: .35, kBm: 7, semPow: 1.4, sif: .25, big: .15,
};

/* ---------- wektory słów (model2vec, licencja MIT), zapisane jako mała tabela bez modelu ---------- */
export class Vectors {
  constructor(vocab, dim, data) { // vocab: [[token, logprob], ...]; data: Int8Array
    this.dim = dim; this.data = data; this.id = new Map(vocab.map((v, i) => [v[0], i])); this.lp = vocab.map(v => v[1]);
    this.max = Math.max(...vocab.map(v => v[0].length)); this.cache = new Map();
  }
  split(w) { // podział Viterbiego na cząstki słowa
    const s = "▁" + w, n = s.length, best = Array(n + 1).fill(-1e9), back = Array(n + 1).fill(-1); best[0] = 0;
    for (let i = 0; i < n; i++) { if (best[i] <= -1e9) continue;
      for (let j = i + 1; j <= Math.min(n, i + this.max); j++) { const k = this.id.get(s.slice(i, j));
        const sc = k === undefined ? (j === i + 1 ? best[i] - 22 : -1e9) : best[i] + this.lp[k];
        if (sc > best[j]) { best[j] = sc; back[j] = k === undefined ? [i, -1] : [i, k]; } } }
    const out = []; for (let j = n; j > 0;) { const [i, k] = back[j]; if (k >= 0) out.push(k); j = i; } return out;
  }
  embed(text, weight) {
    const v = new Float32Array(this.dim); let any = 0;
    for (const w of String(text).toLowerCase().match(/[\p{L}]+|\d+/gu) || []) {
      let ids = this.cache.get(w); if (!ids) { ids = this.split(w); this.cache.set(w, ids); }
      const g = weight(w); if (!g) continue;
      for (const k of ids) { any = 1; const o = k * this.dim; for (let d = 0; d < this.dim; d++) v[d] += g * this.data[o + d]; }
    }
    if (!any) return null; let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; for (let d = 0; d < v.length; d++) v[d] /= n; return v;
  }
}
const cos = (a, b) => { if (!a || !b) return 0; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

function near(a, b) { // odległość edycyjna ograniczona do 2
  if (Math.abs(a.length - b.length) > 2) return 3; let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; let m = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); m = Math.min(m, c[j]); } if (m > 2) return 3; p = c; }
  return p[b.length];
}

export class Answers {
  constructor(list, areas, lexicon = [], vectors = null, P = {}) {
    this.P = P = { ...DEF, ...P }; this.list = list; this.vec = vectors; const st = this.st = new Map();
    this.stem = w => { let s = st.get(w); if (s === undefined) { s = stem(w, P); st.set(w, s); } return s; };
    const A = Object.fromEntries(areas.map(a => [a.id, a])); this.df = new Map();
    this.docs = list.map(r => {
      const F = [[r.q, P.wQ], [r.v.join(" . "), P.wV], [r.a, P.wA], [[...r.pts, ...r.do, ...r.dep, ...r.dl].join(" "), P.wB], [A[r.area] ? A[r.area].name + " " + A[r.area].lead : "", P.wArea]];
      const tf = new Map(); let len = 0;
      for (const [t, w] of F) for (const s of this.toks(t)) { tf.set(s, (tf.get(s) || 0) + w); len += w; }
      for (const s of tf.keys()) this.df.set(s, (this.df.get(s) || 0) + 1);
      return { r, tf, len, vars: [r.q, ...r.v].map(t => ({ t, s: new Set(this.toks(t)) })) };
    });
    const N = this.docs.length; this.avg = this.docs.reduce((a, d) => a + d.len, 0) / N;
    this.idf = s => Math.log(1 + (N - (this.df.get(s) || 0) + .5) / ((this.df.get(s) || 0) + .5));
    this.vocab = [...this.df.keys()].filter(s => s.length > 3);
    this.lex = lexicon.map(g => ({ to: g.to.map(t => this.toks(t)).flat(), from: g.from.map(f => this.toks(f)).filter(f => f.length) }));
    for (const d of this.docs) { d.vars.forEach(v => { v.n = Math.sqrt([...v.s].reduce((a, s) => a + this.idf(s) ** 2, 0)) || 1; }); d.emb = null; }
    this.semw = w => { const f = fold(w); if (STOP.has(f)) return .08; const i = this.idf(this.stem(f)); return this.P.sif + Math.min(i, 5) / 5; };
  }
  toks(t) { return words(t).filter(w => !STOP.has(w) && (w.length > 1)).map(w => this.stem(w)); }
  query(q) {
    const base = this.toks(q), m = new Map(); base.forEach(s => m.set(s, 1)); const P = this.P, known = new Map();
    for (const s of [...m.keys()]) if (!this.df.has(s) && s.length > 4 && !/\d/.test(s)) { // literówki i błędy dyktowania
      let b = null, bd = 3; for (const v of this.vocab) { if (v[0] !== s[0] || v.length < 4) continue; const d = near(s, v); if (d < bd || (d === bd && b && this.df.get(v) > this.df.get(b))) { bd = d; b = v; } }
      if (b && bd <= (s.length > 6 ? 2 : 1)) { m.set(b, Math.max(m.get(b) || 0, P.fuzzy / bd)); known.set(s, b); }
    }
    const have = new Set(m.keys());
    for (const g of this.lex) if (g.from.some(f => f.every(s => have.has(s)))) for (const s of g.to) if (!have.has(s)) m.set(s, Math.max(m.get(s) || 0, P.syn));
    return { base, m };
  }
  rank(q, top = 6) {
    const P = this.P, { base, m } = this.query(q); const e = this.vec ? this.vec.embed(q, this.semw) : null;
    if (e && !this.docs[0].emb) for (const d of this.docs) { d.vars.forEach(v => v.e = this.vec.embed(v.t, this.semw)); d.emb = this.vec.embed([d.r.q, ...d.r.v, d.r.a].join(" "), this.semw); }
    const tot = [...m].reduce((a, [s, w]) => a + w * (this.df.has(s) || w === 1 ? this.idf(s) : 0), 0) || 1;
    const qn = Math.sqrt([...m].reduce((a, [s, w]) => a + (w * this.idf(s)) ** 2, 0)) || 1;
    const R = this.docs.map(d => {
      let bm = 0, cov = 0; for (const [s, w] of m) { const f = d.tf.get(s); if (!f) continue; const i = this.idf(s); cov += w * i; bm += w * i * f * (P.k1 + 1) / (f + P.k1 * (1 - P.b + P.b * d.len / this.avg)); }
      let va = 0, se = 0; for (const v of d.vars) { let x = 0; for (const s of v.s) { const w = m.get(s); if (w) x += w * this.idf(s) ** 2; } x /= v.n * qn; if (x > va) va = x; if (e) { const c = cos(e, v.e); if (c > se) se = c; } }
      const sd = e ? cos(e, d.emb) : 0; cov /= tot;
      const score = P.aBm * bm / (bm + P.kBm) + P.aVar * va + P.aSem * Math.max(0, se) ** P.semPow + P.aDoc * Math.max(0, sd) + P.aCov * cov;
      return { r: d.r, score, f: { bm, va, se, sd, cov } };
    }).sort((a, b) => b.score - a.score);
    const t = R.slice(0, top); t.forEach((x, i) => x.p = this.prob(x, R, i)); return t;
  }
  // Prawdopodobieństwo, że to właściwy temat. Współczynniki dopasowane regresją logistyczną na zbiorze roboczym.
  feats(x, R, i) { const o = R[i === 0 ? 1 : 0]; return [1, x.score, x.score - o.score, x.f.cov, x.f.se, x.f.va]; }
  prob(x, R, i) { const c = this.P.cal; if (!c) return 0; const f = this.feats(x, R, i); const z = f.reduce((a, v, k) => a + v * c[k], 0); return 1 / (1 + Math.exp(-z)); }
}

/* ---------- wskazany wprost artykuł ---------- */
export function articleRef(q, acts) {
  const s = " " + fold(String(q).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+/g, m => "_" + [...m].map(c => SUP[c]).join(""))) + " ";
  const m = s.match(/(?:\bart(?:ykul\w*)?\b\.?|§|\bparagraf\w*)\s*(\d+[a-z]{0,3}?)(?:\s*(?:\^|_|\(|\[|prim|z indeksem)\s*(\d+[a-z]?)[)\]]?)?(?![\da-z])/);
  let act = null, bl = 0;
  const t = s.replace(/[^a-z0-9]+/g, " "), sq = " " + t.replace(/\b([a-z]) (?=[a-z]\b)/g, "$1") + " ";
  for (const a of acts) for (const al of a.alias) { const k = " " + al + " "; if ((t.includes(k) || sq.includes(k)) && al.length > bl) { act = a; bl = al.length; } }
  if (!act) return m ? { n: m[1] + (m[2] ? "_" + m[2] : ""), act: null } : null;
  if (!m) { const k = s.match(/^\s*(\d+[a-z]{0,2})(?:[\^_](\d+))?\s+(k\.?\s?[a-z]|kodeks)/); if (!k) return null; return { n: k[1] + (k[2] ? "_" + k[2] : ""), act: act.id }; }
  return { n: m[1] + (m[2] ? "_" + m[2] : ""), act: act.id };
}

/* ---------- sytuacje pilne ---------- */
const URGENT = [
  { id: "zycie", re: /samoboj|zabic sie|odebrac sobie zycie|nie chce (juz )?zyc|skoncze ze soba/ },
  { id: "przemoc", re: /(maz|zona|partner\w*|ojciec|ojczym|syn|konkubent|chlopak)\W+(\w+\W+){0,3}(bije|uderzyl|pobil|dusil|znec|grozi)|boje sie (wracac|wrocic|o zycie)|przemoc\w* (domow|w rodzin|seksual)|zgwalc|gwalt|molestow/ },
  { id: "zatrzymanie", re: /(zatrzymal\w*|aresztowa\w*|zakul\w*)\W+(\w+\W+){0,2}(policja|policji|mnie|meza|syna|brata)|policja\W+(\w+\W+){0,2}(zatrzymal|aresztowa|zabral\w* (mnie|syna|meza|brata))/ },
];
export const urgent = q => { const s = fold(q); if (/prawo jazdy|prawka|dowod rejestr/.test(s) && !/bije|samoboj/.test(s)) return null; return URGENT.find(u => u.re.test(s))?.id || null; };

/* ---------- przepisy: indeks podzielony na małe pliki, pobierane tylko dla słów z pytania ---------- */
export const shardOf = s => { const c = s.slice(0, 2).replace(/[^a-z0-9]/g, "_"); return /^\d/.test(c) ? "0" : c; };
export class Statutes {
  constructor(meta, load) { this.m = meta; this.load = load; this.c = new Map(); } // meta: {N, avg, arts:[[act,n,len,head]], shards:[...]}
  async shard(k) { if (!this.m.shards.includes(k)) return {}; if (!this.c.has(k)) this.c.set(k, this.load(k).catch(e => { this.c.delete(k); throw e; })); return this.c.get(k); }
  async rank(weights, top = 8, opt = {}) { // weights: Map(stem -> waga)
    const sc = new Map(), hit = new Map(); let tot = 0;
    await Promise.all([...weights].map(async ([s, w]) => {
      const post = (await this.shard(shardOf(s)))[s]; if (!post) { return; }
      const n = post.length / 2, idf = Math.log(1 + (this.m.N - n + .5) / (n + .5)) * w; tot += idf; let id = 0;
      for (let i = 0; i < post.length; i += 2) { id += post[i]; const tf = post[i + 1], L = this.m.arts[id][2]; const v = idf * tf * 2.2 / (tf + 1.2 * (.35 + .65 * L / this.m.avg)); sc.set(id, (sc.get(id) || 0) + v); hit.set(id, (hit.get(id) || 0) + idf); }
    }));
    return [...sc].map(([id, v]) => ({ act: this.m.arts[id][0], n: this.m.arts[id][1], h: this.m.arts[id][3], score: v * (.4 + .6 * hit.get(id) / (tot || 1)) * (opt.boost?.(this.m.arts[id][0]) ?? 1), cov: hit.get(id) / (tot || 1) })).sort((a, b) => b.score - a.score).slice(0, top);
  }
}
