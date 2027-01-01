// Obliczenia bez wyświetlania: łatwe do sprawdzenia testami (tests/calc.test.mjs).
const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
export const parse = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); if (!m) return null; const d = D(+m[1], +m[2], +m[3]); return d.getUTCMonth() + 1 === +m[2] ? d : null; };
export const iso = d => d.toISOString().slice(0, 10);
export const add = (d, n) => new Date(d.getTime() + n * 864e5);
export const addMonths = (d, n) => { const y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))); };
export function easter(y) { const a = y % 19, b = y / 100 | 0, c = y % 100, d = b / 4 | 0, e = b % 4, f = (b + 8) / 25 | 0, g = (b - f + 1) / 3 | 0, h = (19 * a + b - d - g + 15) % 30, i = c / 4 | 0, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114; return D(y, n / 31 | 0, n % 31 + 1); }
const hol = {};
export function holidays(y) { if (hol[y]) return hol[y]; const e = easter(y); const s = new Set(["01-01", "01-06", "05-01", "05-03", "08-15", "11-01", "11-11", "12-25", "12-26", ...(y >= 2025 ? ["12-24"] : [])].map(x => `${y}-${x}`)); for (const n of [0, 1, 49, 60]) s.add(iso(add(e, n))); return hol[y] = s; }
export const isFree = d => d.getUTCDay() === 0 || holidays(d.getUTCFullYear()).has(iso(d));
// Koniec terminu w sobotę lub dzień wolny przesuwa się na najbliższy dzień roboczy (art. 115 k.c.).
export function deadline(from, n, unit) {
  let e = unit === "d" ? add(from, n) : unit === "w" ? add(from, 7 * n) : unit === "m" ? addMonths(from, n) : addMonths(from, 12 * n); const raw = e;
  while (e.getUTCDay() === 6 || isFree(e)) e = add(e, 1); return { raw, end: e, moved: +raw !== +e };
}
/* stopa referencyjna NBP: nbp.pl, archiwum podstawowych stóp procentowych */
export const NBP = [["2015-03-05", 1.5], ["2020-03-18", 1], ["2020-04-09", .5], ["2020-05-29", .1], ["2021-10-07", .5], ["2021-11-04", 1.25], ["2021-12-09", 1.75], ["2022-01-05", 2.25], ["2022-02-09", 2.75], ["2022-03-09", 3.5], ["2022-04-07", 4.5], ["2022-05-06", 5.25], ["2022-06-09", 6], ["2022-07-08", 6.5], ["2022-09-08", 6.75], ["2023-09-07", 6], ["2023-10-05", 5.75], ["2025-05-08", 5.25], ["2025-07-03", 5], ["2025-09-04", 4.75], ["2025-10-09", 4.5], ["2025-11-06", 4.25], ["2025-12-04", 4], ["2026-03-05", 3.75]];
export const RATES_UNTIL = "2027-06-30"; // do tej daty znane są odsetki handlowe; dla pozostałych przyjmujemy ostatnią ogłoszoną stopę
const refOn = d => { const s = iso(d); let r = NBP[0][1]; for (const [x, v] of NBP) if (x <= s) r = v; return r; };
export function rateOn(d, kind) { // kind: op (opóźnienie), kap (kapitałowe), han (handlowe), med (dłużnik: podmiot leczniczy)
  if (kind === "op") return refOn(d) + 5.5; if (kind === "kap") return refOn(d) + 3.5;
  const y = d.getUTCFullYear(), ref = refOn(d.getUTCMonth() < 6 ? D(y, 1, 1) : D(y, 7, 1)); return ref + (kind === "med" ? 8 : 10);
}
export function interest(amount, from, to, kind) { // from: pierwszy dzień opóźnienia; to: dzień zapłaty włącznie
  const rows = []; let cur = null, sum = 0;
  for (let d = from; d <= to; d = add(d, 1)) { const r = rateOn(d, kind); if (cur && cur.r === r) { cur.to = d; cur.n++; } else { cur = { from: d, to: d, n: 1, r }; rows.push(cur); } }
  for (const x of rows) { x.v = amount * x.r / 100 * x.n / 365; sum += x.v; } return { rows, sum: Math.round(sum * 100) / 100, days: rows.reduce((a, x) => a + x.n, 0) };
}
export const lumpEur = a => a <= 5000 ? 40 : a < 50000 ? 70 : 100;
export function courtFee(w) { w = Math.ceil(w); for (const [lim, f] of [[500, 30], [1500, 100], [4000, 200], [7500, 400], [10000, 500], [15000, 750], [20000, 1000]]) if (w <= lim) return f; return Math.min(100000, Math.ceil(w * .05)); }
export function notice(type, months, given, trial) { // type: staly | proba
  const sat = w => { let d = given; while (d.getUTCDay() !== 6) d = add(d, 1); return add(d, 7 * w); };
  const eom = m => { const y = given.getUTCFullYear(), k = given.getUTCMonth(); return new Date(Date.UTC(y, k + m + 1, 0)); };
  if (type === "proba") { if (trial === "3m") return { label: "2 tygodnie", end: sat(2), art: "34" }; if (trial === ">2t") return { label: "1 tydzień", end: sat(1), art: "34" }; let d = given, n = 0; while (n < 3) { d = add(d, 1); if (!isFree(d)) n++; } return { label: "3 dni robocze", end: d, art: "34" }; }
  if (months < 6) return { label: "2 tygodnie", end: sat(2), art: "36" }; if (months < 36) return { label: "1 miesiąc", end: eom(1), art: "36" }; return { label: "3 miesiące", end: eom(3), art: "36" };
}
export function leave(senior, etat, months) { const base = senior ? 26 : 20, full = Math.min(base, Math.ceil(+(base * etat).toFixed(6))); return { base, full, part: Math.min(full, Math.ceil(+(full * Math.min(12, months) / 12).toFixed(6))) }; }
export const LIMIT = { ogolne: [6, 1, "118"], okresowe: [3, 1, "118"], firma: [3, 1, "118"], sprzedaz: [2, 1, "554"], pracownicze: [3, 0, "291"] };
export function limitation(due, kind) { const [y, eoy, art] = LIMIT[kind]; let e = addMonths(due, 12 * y); if (eoy) e = D(e.getUTCFullYear(), 12, 31); return { end: e, years: y, art, eoy: !!eoy }; }
export function reserved({ estate, gifts, spouse, children, who, strong, got }) { // zachowek
  const sp = spouse ? (children ? Math.max(.25, 1 / (children + 1)) : .5) : 0, share = who === "malzonek" ? sp : (1 - sp) / children; const k = strong ? 2 / 3 : 1 / 2;
  const base = estate + gifts, v = base * share * k; return { share, k, base, v, due: Math.max(0, Math.round((v - got) * 100) / 100) };
}
export function ics({ title, date, note, days = [3, 1] }) {
  const esc = s => String(s).replace(/[\\;,]/g, c => "\\" + c).replace(/\n/g, "\\n"), d = iso(date).replace(/-/g, ""), n = iso(add(date, 1)).replace(/-/g, "");
  const fold = l => { const o = []; let c = ""; let b = 0; for (const ch of l) { const k = new TextEncoder().encode(ch).length; if (b + k > 73) { o.push(c); c = " "; b = 1; } c += ch; b += k; } o.push(c); return o.join("\r\n"); };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Prawnik//PL", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:${d}-${Math.abs([...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7))}@prawnik`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${n}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note || "")}`, ...days.flatMap(x => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, `TRIGGER:-P${x}DT0H0M0S`, "END:VALARM"]), "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
/* najmniejszy poprawny plik .docx: archiwum ZIP bez kompresji */
export function docx(text) {
  const X = s => s.replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c])), te = new TextEncoder();
  const body = text.split("\n").map(l => { const r = l.startsWith("\t\t"), h = l.startsWith("# "), t = l.replace(/^\t\t|^# /, ""); return `<w:p><w:pPr><w:spacing w:after="${t ? 120 : 60}"/>${r ? '<w:jc w:val="right"/>' : h ? '<w:jc w:val="center"/>' : ""}</w:pPr><w:r><w:rPr>${h ? "<w:b/>" : ""}<w:sz w:val="${h ? 26 : 23}"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r></w:p>`; }).join("");
  const F = [["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`]].map(([n, s]) => [te.encode(n), te.encode(s)]);
  const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const out = [], cen = []; let off = 0; const u = (...a) => new Uint8Array(a.flatMap(([v, n]) => Array.from({ length: n }, (_, i) => (v >>> (8 * i)) & 255)));
  for (const [n, b] of F) { const c = crc(b), h = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x5821, 2], [c, 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]]; out.push(u([0x04034b50, 4], ...h), n, b); cen.push(u([0x02014b50, 4], [20, 2], ...h, [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]), n); off += 30 + n.length + b.length; }
  const cs = cen.reduce((a, x) => a + x.length, 0); return new Blob([...out, ...cen, u([0x06054b50, 4], [0, 2], [0, 2], [F.length, 2], [F.length, 2], [cs, 4], [off, 4], [0, 2])], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
