// Pytanie z terminala: node pipeline/ask.mjs "szef nie wypłacił pensji"  albo  node pipeline/ask.mjs "art. 188 kodeksu pracy"
import fs from "node:fs"; import { load } from "./eval.mjs"; import { articleRef, urgent } from "../site/js/engine.js";
const rd = p => JSON.parse(fs.readFileSync(new URL("../" + p, import.meta.url))), q = process.argv.slice(2).join(" ").trim();
if (!q) { console.error('Podaj pytanie, np. node pipeline/ask.mjs "ile wynosi zachowek"'); process.exit(1); }
const META = rd("pipeline/acts.json"), AL = rd("content/aliases.json");
const ref = articleRef(q, META.map(a => ({ id: a.id, alias: [].concat(AL[a.id] || [], a.name.toLowerCase(), a.short?.toLowerCase() || []) })));
if (ref?.act) { const a = rd(`data/acts/${ref.act}.json`), x = a.arts.find(x => x.n === ref.n); console.log(x ? `${a.name}, art. ${x.n}, stan tekstu ${a.stamp}\n${a.pdf}\n\n${x.t || "(uchylony albo jeszcze nie obowiązuje)"}` : "Nie ma takiego artykułu."); if (x?.p) console.log("\nNadchodząca zmiana:", JSON.stringify(x.p)); process.exit(0); }
if (urgent(q)) console.log("PILNE:", urgent(q), "- najpierw numery pomocowe.\n");
const R = load().rank(q).slice(0, 3); const none = !R.length || R[0].p < .27; if (none) console.log("Brak pasującego tematu w bazie. Najbliższe:");
R.forEach(({ r, p }, i) => { console.log(`${i + 1}. [${Math.round(p * 100)}% dopasowania] ${r.q} (${r.id}, pewność ${r.conf}%)`); if (i || none) return; console.log("   " + r.a); for (const [n, k] of [["Informacje", "pts"], ["Kroki", "do"], ["Terminy", "dl"], ["Wyjątki", "dep"]]) if (r[k]?.length) console.log(`   ${n}:\n` + r[k].map(x => "    - " + x).join("\n")); console.log("   Podstawa:\n" + r.src.map(s => `    - art. ${s.n} ${s.act}: „${s.quote || ""}”`).join("\n")); });
