import test from "node:test"; import assert from "node:assert/strict"; import { urgent, articleRef, fold, stem } from "../site/js/engine.js"; import { load, golden, measure } from "../pipeline/eval.mjs";
test("sytuacje pilne są rozpoznawane", () => {
  for (const q of ["nie chce mi się żyć, chcę się zabić", "nie chcę już żyć", "chcę ze sobą skończyć, samobójstwo", "mam myśli samobójcze", "zabiję się przez te długi", "chcę umrzeć"]) assert.equal(urgent(q), "zycie", q);
  for (const q of ["mąż mnie bije", "partner mnie dusił", "ojciec znęca się nad matką", "boję się wrócić do domu", "on grozi że mnie zabije", "zostałam zgwałcona", "syn mnie pobił"]) assert.equal(urgent(q), "przemoc", q);
  for (const q of ["policja zatrzymała męża", "zatrzymali mnie policjanci"]) assert.equal(urgent(q), "zatrzymanie", q);
  for (const q of ["policja zatrzymała mi prawo jazdy", "ile wynosi zachowek", "szef grozi mi zwolnieniem", "ojciec popełnił samobójstwo, kto dziedziczy", "bije się z myślami czy podpisać umowę", "sprzedawca nie chce się zgodzić na zwrot", "pobicie na imprezie"]) assert.equal(urgent(q), null, q);
});
test("artykuł wskazany wprost", () => {
  const A = [{ id: "kc", alias: ["kc", "k c", "kodeks cywilny", "kodeksu cywilnego"] }, { id: "kp", alias: ["kp", "k p", "kodeks pracy", "kodeksu pracy"] }];
  assert.deepEqual(articleRef("art. 188 kodeksu pracy", A), { n: "188", act: "kp" }); assert.deepEqual(articleRef("art 415 kc", A), { n: "415", act: "kc" }); assert.deepEqual(articleRef("art. 151^1 k.p.", A), { n: "151_1", act: "kp" }); assert.deepEqual(articleRef("art. 94³ kp", A), { n: "94_3", act: "kp" }); assert.equal(articleRef("kodeks pracy urlop", A), null);
});
test("zapis bez polskich znaków daje ten sam wynik", () => { assert.equal(fold("Żółć ŁÓDŹ"), "zolc lodz"); assert.equal(stem("umowy"), stem("umowa")); const E = load(); for (const q of ["szef nie wypłacił mi pensji", "żona wzięła kredyt bez mojej zgody", "dostałem nakaz zapłaty"]) assert.equal(E.rank(q)[0].r.id, E.rank(fold(q))[0].r.id, q); });
test("trafność nie spada poniżej progu", () => { const E = load(), G = golden(), m = measure(E, G.filter(x => x.held)), d = measure(E, G.filter(x => !x.held)); assert.ok(m.top3 >= .88 && m.top1 >= .76, `kontrolne ${m.top1} ${m.top3}`); assert.ok(d.top3 >= .88, `robocze ${d.top3}`); });
test("szybkość", () => { const E = load(); const t = performance.now(); for (let i = 0; i < 200; i++) E.rank("szef nie wypłacił mi pensji za grudzień i nadgodzin"); assert.ok((performance.now() - t) / 200 < 25); });
test("dziwne dane nie psują wyszukiwania", () => { const E = load(); for (const q of ["", " ", "???", "a", "🙂", "<script>", "%", "x".repeat(5000), "1 2 3"]) assert.ok(Array.isArray(E.rank(q))); });
