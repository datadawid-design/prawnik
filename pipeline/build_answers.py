#!/usr/bin/env python3
"""Buduje bazę odpowiedzi z plików content/answers/*.txt i sprawdza każdy cytat słowo w słowo z ustawą.

Pewność (%) liczona jest jawną regułą, nie na wyczucie:
  P przepis wprost 96 | U przepis + utrwalona wykładnia 88 | O zależne od faktów i oceny sądu 76 | S sporne 60
  -4  cytowany przepis ma ogłoszoną zmianę, która wejdzie w życie w ciągu 180 dni
  -2  ogłoszona zmiana późniejsza
  -8  ustawa ma nowelizację nienaniesioną jeszcze przez ISAP na tekst, a już obowiązującą
  -6  artykuł zmieniono po weryfikacji, ale cytowany fragment pozostał bez zmian
  -12 zmieniono artykuł przywołany bez cytatu -> status "do przeglądu"
  -25 cytat przestał zgadzać się z ustawą (przepis zmieniono po weryfikacji) -> status "do przeglądu"
"""
import json, re, sys, datetime as dt, hashlib
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
STRICT = "--strict" in sys.argv
today = next((a for a in sys.argv[1:] if re.match(r"\d{4}-", a)), dt.date.today().isoformat())
BASE = {"P": 96, "U": 88, "O": 76, "S": 60}
key = lambda n: re.sub(r"\^\{([^}]+)\}", r"_\1", n)
norm = lambda s: re.sub(r"\s+", " ", re.sub(r"\^\{([^}]+)\}", r"\1", s)).strip().lower()
idx = {a["id"]: a for a in json.loads((ROOT/"data/acts-index.json").read_text())}
acts = {i: {key(a["n"]): a for a in json.loads((ROOT/f"data/acts/{i}.json").read_text())["arts"]} for i in idx}
AREAS = json.loads((ROOT/"content/areas.json").read_text())
late = json.loads((ROOT/"data/unmerged.json").read_text()) if (ROOT/"data/unmerged.json").exists() else {}
ver = json.loads((ROOT/"content/verified.json").read_text()) if (ROOT/"content/verified.json").exists() else {}
out, errs, soft = [], [], []
for area in AREAS:
    f = ROOT/f"content/answers/{area['id']}.txt"
    if not f.exists(): continue
    for block in re.split(r"(?m)^(?=# )", f.read_text()):
        if not block.strip(): continue
        L = block.strip().split("\n"); i, cls, q = [x.strip() for x in L[0][2:].split(" | ", 2)]
        r = {"id": f"{area['id']}/{i}", "area": area["id"], "cls": cls, "q": q, "v": [], "a": "", "pts": [], "do": [], "dl": [], "dep": [], "src": [], "ext": []}
        for l in L[1:]:
            if not l.strip(): continue
            c, t = l[0], l[2:].strip()
            if c == "~": r["v"] += [x.strip() for x in t.split(";") if x.strip()]
            elif c == "=": r["a"] += (" " if r["a"] else "") + t
            elif c in "->!?": r[{"-": "pts", ">": "do", "!": "dl", "?": "dep"}[c]].append(t)
            elif c == "@":
                m = re.match(r"(\w+) ([\w]+)\s*(?:\| ?(.*))?$", t)
                if not m: errs.append(f"{r['id']}: zły zapis źródła {t}"); continue
                act, n, quote = m[1], m[2], m[3]
                art = acts.get(act, {}).get(n)
                if not art or not art["t"]: errs.append(f"{r['id']}: brak {act} {n}"); continue
                ok = not quote or norm(quote) in norm(art["t"])
                if not ok: soft.append(f"{r['id']}: cytat niezgodny {act} {n}: „{quote}”")
                s = {"act": act, "n": art["n"], "k": n, "quote": quote, "ok": ok}
                fut = sorted(p["from"] for p in art.get("pending", []) if p.get("from"))
                if fut: s["next"] = fut[0]
                h = hashlib.sha1(norm(art["t"]).encode()).hexdigest()[:10]; s["h"] = h
                r["src"].append(s)
            elif c == "%":
                a, u = t.rsplit(" | ", 1); r["ext"].append({"t": a.strip(), "u": u.strip()})
            else: errs.append(f"{r['id']}: nieznany znacznik: {l}")
        why = []; conf = BASE[cls]
        d180 = (dt.date.fromisoformat(today)+dt.timedelta(180)).isoformat()
        nx = sorted(s["next"] for s in r["src"] if s.get("next"))
        if nx and nx[0] <= d180: conf -= 4; why.append(f"cytowany przepis zmieni się {nx[0]}")
        elif nx: conf -= 2; why.append(f"ogłoszona zmiana przepisu od {nx[0]}")
        u = [x for a in {s["act"] for s in r["src"]} for x in late.get(a, []) if x["date"] and x["date"] <= today and (x.get("arts") is None or {s["k"] for s in r["src"] if s["act"] == a} & set(x["arts"]))]
        if u: conf -= 8; why.append("nowelizacja " + u[0]["ref"] + " nie jest jeszcze naniesiona na tekst w ISAP")
        changed = [s for s in r["src"] if not s["ok"]]
        known = ver.get(r["id"])
        diff = [s for s in r["src"] if known and known["h"].get(f"{s['act']} {s['k']}") not in (None, s["h"])]
        quoted = {(s["act"], s["k"]) for s in r["src"] if s["quote"]}; moved = [s for s in diff if (s["act"], s["k"]) not in quoted]
        r["status"] = "ok"
        if changed: conf -= 25; r["status"] = "przeglad"; why.append("cytat nie zgadza się już z ustawą")
        elif moved: conf -= 12; r["status"] = "przeglad"; why.append("przepis zmieniono po weryfikacji odpowiedzi")
        elif diff: conf -= 6; why.append("artykuł zmieniono po sprawdzeniu, ale cytowany fragment jest bez zmian")
        r["conf"] = max(conf, 20); r["why"] = why; r["checked"] = known["date"] if known else today
        if not r["src"] and not r["ext"]: errs.append(f"{r['id']}: brak źródeł")
        if not r["a"]: errs.append(f"{r['id']}: brak odpowiedzi")
        out.append(r)
# potoczne sformułowania pytań (content/variants.txt) pomagają tylko wyszukiwarce
VAR = {l.split(":", 1)[0].strip(): [v.strip() for v in l.split(":", 1)[1].split(";") if v.strip()] for l in (ROOT/"content/variants.txt").read_text().splitlines() if ":" in l}
errs += [f"warianty dla nieistniejącej odpowiedzi: {k}" for k in VAR if k not in {r["id"] for r in out}]
for r in out: r["v"] = list(dict.fromkeys(r["v"]+VAR.get(r["id"], [])))
ids = [r["id"] for r in out]; errs += [f"duplikat {i}" for i in set(ids) if ids.count(i) > 1]
# graf: powiązania przez wspólne przepisy
by = {}
for r in out:
    for s in r["src"]: by.setdefault((s["act"], s["k"]), set()).add(r["id"])
for r in out:
    c = {}
    for s in r["src"]:
        for o in by[(s["act"], s["k"])]-{r["id"]}: c[o] = c.get(o, 0)+1
    r["rel"] = sorted(c, key=lambda x: (-c[x], x))[:4]
(ROOT/"data/answers.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
if "--verify" in sys.argv and not errs and not soft:
    (ROOT/"content/verified.json").write_text(json.dumps({r["id"]: {"date": today, "h": {f"{s['act']} {s['k']}": s["h"] for s in r["src"]}} for r in out}, ensure_ascii=False, indent=0))
print(f"odpowiedzi={len(out)} źródła={sum(len(r['src']) for r in out)} błędy={len(errs)} cytaty niezgodne={len(soft)}")
for e in errs+soft: print("  ", e)
sys.exit(1 if errs or (STRICT and soft) else 0)
