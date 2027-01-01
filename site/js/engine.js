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
const NIE = /^nie(letn|ruchom|bezpiecz|miec|dziel|stety|bies|pelno|ktor|rejestr|wazn|zdoln|uczciw|odplat|dozwol|naleznie)/;
export function stem(t, P = DEF) {
  if (/\d/.test(t) || t.length <= 3) return t;
  let s = t.length > 7 && t.startsWith("nie") && !NIE.test(t) ? t.slice(3) : t;
  if (/[^aeiouy]ek$/.test(s) && s.length > 4) s = s.slice(0, -2) + "k"; else if (/[^aeiouy]iec$/.test(s) && s.length > 5) s = s.slice(0, -3) + "c";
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
  syn: .55, fuzzy: .6, aBm: .9, aVar: 1.1, aId: .3, aCov: .35, aCore: .6, wId: 2, kBm: 7,
};

function near(a, b) { // odległość edycyjna ograniczona do 2
  if (Math.abs(a.length - b.length) > 2) return 3; let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; let m = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); m = Math.min(m, c[j]); } if (m > 2) return 3; p = c; }
  return p[b.length];
}

// Słowa-tematy: gdy padają w pytaniu, odpowiedź bez nich traci punkty. Lista powstaje z identyfikatorów odpowiedzi.
const CORE_OFF = "brak zmiana jak czesc prywatna osoba bliska pilne termin terminy ustawowe liczenie wysokosc okres opozniona opoznienie wyjatki zgoda informacja odmowa kara szkoda dziecko auto praca umowa decyzja odwolanie start ochrona formalne nabycie dzial odpowiedzialnosc pomoc wymiar prywatny firma firmy zus pracownika malzonka rodzic usluga wady zwrot rejestracja prawa jazdy 14 50".split(" ");
const CORE_ON = "alimenty mobbing zachowek testament urlop nadgodziny l4 rozwod intercyza komornik kaucja eksmisja mandat punkty alkohol fotoradar spadek darowizna ciaza macierzynski ksef upadlosc faktura reklamacja gwarancja kradziez pobicie oszustwo rodo wspolnota dps meldunek czynsz sluzebnosc zasiedzenie hulajnoga porod dokumentacja swiadectwo odprawa dyscyplinarka kontakty ojcostwo separacja stalking swiadek narkotyki biletu zadatek zaliczka przedawnienie odsetki apelacja pozew wypadek b2b konkurencja monitoring staz".split(" ");
export class Answers {
  constructor(list, areas, lexicon = [], P = {}) {
    this.P = P = { ...DEF, ...P }; this.list = list; const st = this.st = new Map();
    this.stem = w => { let s = st.get(w); if (s === undefined) { s = stem(w, P); st.set(w, s); } return s; };
    const A = Object.fromEntries(areas.map(a => [a.id, a])); this.df = new Map();
    this.docs = list.map(r => {
      const F = [[r.id.split("/")[1].replace(/-/g, " "), P.wId], [r.q, P.wQ], [r.v.join(" . "), P.wV], [r.a, P.wA], [[...r.pts, ...r.do, ...r.dep, ...r.dl].join(" "), P.wB], [A[r.area] ? A[r.area].name + " " + A[r.area].lead : "", P.wArea]];
      const tf = new Map(); let len = 0;
      for (const [t, w] of F) for (const s of this.toks(t)) { tf.set(s, (tf.get(s) || 0) + w); len += w; }
      for (const s of tf.keys()) this.df.set(s, (this.df.get(s) || 0) + 1);
      return { r, tf, len, id: [...new Set(this.toks(r.id.split("/")[1].replace(/-/g, " ")))], vars: [r.q, ...r.v].map(t => ({ t, s: new Set(this.toks(t)) })) };
    });
    this.core = new Set(list.flatMap(r => this.toks(r.id.split("/")[1].replace(/-/g, " "))).filter(s => s.length > 1)); for (const s of CORE_OFF) this.core.delete(this.stem(s)); for (const s of CORE_ON) this.core.add(this.stem(s));
    const N = this.docs.length; this.avg = this.docs.reduce((a, d) => a + d.len, 0) / N;
    this.idf = s => Math.log(1 + (N - (this.df.get(s) || 0) + .5) / ((this.df.get(s) || 0) + .5));
    this.vocab = [...this.df.keys()].filter(s => s.length > 3);
    this.lex = lexicon.map(g => ({ to: g.to.map(t => this.toks(t)).flat(), from: g.from.map(f => this.toks(f)).filter(f => f.length) }));
    for (const d of this.docs) { d.vars.forEach(v => { v.n = Math.sqrt([...v.s].reduce((a, s) => a + this.idf(s) ** 2, 0)) || 1; }); }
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
    const P = this.P, { base, m } = this.query(q);
    const tot = [...m].reduce((a, [s, w]) => a + w * (this.df.has(s) || w === 1 ? this.idf(s) : 0), 0) || 1;
    const qc = base.filter(s => this.core.has(s)), qcT = qc.reduce((a, s) => a + this.idf(s), 0);
    const qn = Math.sqrt([...m].reduce((a, [s, w]) => a + (w * this.idf(s)) ** 2, 0)) || 1;
    const R = this.docs.map(d => {
      let bm = 0, cov = 0; for (const [s, w] of m) { const f = d.tf.get(s); if (!f) continue; const i = this.idf(s); cov += w * i; bm += w * i * f * (P.k1 + 1) / (f + P.k1 * (1 - P.b + P.b * d.len / this.avg)); }
      let cm = 0; for (const s of qc) if (!d.tf.has(s)) cm += this.idf(s); if (qcT) cm /= qcT;
      let va = 0; for (const v of d.vars) { let x = 0; for (const s of v.s) { const w = m.get(s); if (w) x += w * this.idf(s) ** 2; } x /= v.n * qn; if (x > va) va = x; }
      let id = 0, it = 0; for (const s of d.id) { const i = this.idf(s); it += i; const w = m.get(s); if (w) id += w * i; } id = it ? id / it : 0; cov /= tot;
      const score = P.aBm * bm / (bm + P.kBm) + P.aVar * va + P.aId * id + P.aCov * cov - P.aCore * cm;
      return { r: d.r, score, f: { bm, va, id, cov, cm } };
    }).sort((a, b) => b.score - a.score);
    const t = R.slice(0, top); t.forEach((x, i) => x.p = this.prob(x, R, i)); return t;
  }
  // Prawdopodobieństwo, że to właściwy temat. Współczynniki dopasowane regresją logistyczną na zbiorze roboczym.
  feats(x, R, i) { const o = R[i === 0 ? 1 : 0]; return [1, x.score, x.score - o.score, x.f.cov, x.f.id, x.f.va]; }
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
  { id: "zycie", re: /(?<!popelnil\w? )samoboj|(zabic|zabije|powiesic|powiesze|otruc|podciac) (sie|sobie)|\b(sie|sobie) (zabic|zabije|powiesic|powiesze|otruc|podciac)|(odebrac|odbiore) sobie zycie|nie chce( mi)?( sie)?( juz)? zyc|(skonczyc|skoncze) ze soba|chce umrzec|samookalecz|nie widze sensu zycia/ },
  { id: "przemoc", re: /(maz|zona|partner\w*|ojciec|ojczym|syn|konkubent|chlopak|dziewczyna|matka|macocha|brat|tesc\w*)\W+(\w+\W+){0,3}(bije|uderzyl|pobil|dusi|znec|grozi|zabije|katuje|kopie)|(bije|dusi|katuje|uderzyl\w*) mnie|(grozi|powiedzial)\W+(\w+\W+){0,3}(ze mnie|ze nas) zabije|boje sie (wracac|wrocic|o zycie)|przemoc\w* (domow|w rodzin|seksual)|zgwalc|gwalt|molestow/ },
  { id: "zatrzymanie", re: /(zatrzymal\w*|aresztowa\w*|zakul\w*)\W+(\w+\W+){0,2}(policja|policji|mnie|meza|syna|brata)|policja\W+(\w+\W+){0,2}(zatrzymal|aresztowa|zabral\w* (mnie|syna|meza|brata))/ },
];
export const urgent = q => { const s = fold(q); if (/prawo jazdy|prawka|dowod rejestr/.test(s) && !/bije|samoboj/.test(s)) return null; return URGENT.find(u => u.re.test(s))?.id || null; };

/* ---------- przepisy: indeks podzielony na małe pliki, pobierane tylko dla słów z pytania ---------- */
export const shardOf = s => { const c = s.slice(0, 2).replace(/[^a-z0-9]/g, "_"); return /^\d/.test(c) ? "0" : c; };
export const nearActs = R => { const m = new Map(); R.slice(0, 3).forEach(r => r.r.src.forEach(s => m.set(s.act, Math.max(m.get(s.act) || 0, r.p)))); return m; };
export class Statutes {
  constructor(meta, load) { this.m = meta; this.load = load; this.c = new Map(); } // meta: {N, avg, acts:[id], arts:[[nr aktu, artykuł, długość]], shards:[...]}
  async shard(k) { if (!this.m.shards.includes(k)) return {}; if (!this.c.has(k)) this.c.set(k, this.load(k).catch(e => { this.c.delete(k); throw e; })); return this.c.get(k); }
  async rank(weights, top = 8, opt = {}) { // weights: Map(stem -> waga), near: Map(ustawa -> szansa); liczby dobrane na zbiorze roboczym
    const sc = new Map(), hit = new Map(); let tot = 0;
    await Promise.all([...weights].map(async ([s, w]) => {
      const post = (await this.shard(shardOf(s)))[s]; if (!post) { return; }
      const n = post.length / 2, idf = Math.log(1 + (this.m.N - n + .5) / (n + .5)) ** 1.3 * w; tot += idf; let id = 0;
      for (let i = 0; i < post.length; i += 2) { id += post[i]; const tf = post[i + 1], L = this.m.arts[id][2]; const v = idf * tf * 1.4 / (tf + .4 * (.6 + .4 * L / this.m.avg)); sc.set(id, (sc.get(id) || 0) + v); hit.set(id, (hit.get(id) || 0) + idf); }
    }));
    const A = id => this.m.acts[this.m.arts[id][0]];
    return [...sc].map(([id, v]) => ({ act: A(id), n: this.m.arts[id][1], score: v * (.8 + .2 * hit.get(id) / (tot || 1)) * (1 + 3 * (opt.near?.get(A(id)) || 0)), cov: hit.get(id) / (tot || 1) })).sort((a, b) => b.score - a.score).slice(0, top);
  }
}
