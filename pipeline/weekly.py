#!/usr/bin/env python3
"""Składa przegląd tygodnia z urzędowych źródeł. Nie pisze komentarzy: opisy pochodzą z Sejmu.
Gdy istnieje content/weekly/RRRR-NN.json, jego część redakcyjna (tytuł i najważniejsze) zostaje, a listy się odświeżają."""
import json, re, sys, html, datetime as dt, urllib.request
from pathlib import Path
R = Path(__file__).resolve().parents[1]; RAW = R/".cache/raw"; PG = RAW/"pages"; PG.mkdir(parents=True, exist_ok=True)
rd = lambda p, d=None: json.loads((R/p).read_text()) if (R/p).exists() else d
MON = "stycznia lutego marca kwietnia maja czerwca lipca sierpnia września października listopada grudnia".split()
today = dt.date.fromisoformat(next((a for a in sys.argv[1:] if re.match(r"\d{4}-", a)), dt.date.today().isoformat()))
y, w, _ = (today-dt.timedelta(2)).isocalendar(); a = dt.date.fromisocalendar(y, w, 1); b = a+dt.timedelta(6); ID = f"{y}-{w:02d}"
A, B, C = a.isoformat(), b.isoformat(), (b+dt.timedelta(7)).isoformat()
ACTS = json.loads((R/"pipeline/acts.json").read_text()); ELI = {x["eli"]: x for x in ACTS}; KNOWN = {x["id"] for x in rd("content/areas.json")}
KEY = [("praca", r"kodeks pracy|minimaln\w+ wynagrodz|pracownik|zatrudni|związk\w+ zawodow|inspekcji pracy|urlop|bezpieczeństwa i higieny pracy|umów zleceni"), ("drogowe", r"ruchu drogow|kierujący\w* pojazd|transporcie drogow|drogach publicznych|ubezpieczeni\w+ obowiązkow"),
  ("rodzinne", r"rodzinny i opiekuńcz|aliment|świadczeni\w+ rodzinn|przemocy domow|pieczy zastępcz|wychowaniu dzieci"), ("spadkowe", r"spadk|darowizn|fundacji rodzinn"), ("medyczne", r"praw\w* pacjent|zawod\w+ lekarz|działalności lecznicz|refundacj|świadczeni\w+ opieki zdrowotn|zdrowia psychiczn|farmaceutycz"),
  ("konsumenckie", r"konsument|usługami? turystyczn|kredyc?ie? konsumenck|nabywc\w+ lokalu|hotelarsk"), ("gospodarcze", r"spółek handlow|prawo przedsiębiorc|podatk|ubezpiecze\w+ społeczn|krajow\w+ rejestr\w* sądow|upadłości|restrukturyz|rachunkowoś|działalności gospodarcz|praniu pieniędzy|zamówień publicz"),
  ("karne", r"kodeks karn|postępowania karn|narkoman|o policji|wykroczeń|wykroczeni"), ("cywilne", r"kodeks cywiln|postępowania cywiln|lokator|własności lokali|ksiąg wieczyst|komornik|kosztach sądow|mieszkaniow|prawo budowlan|właściwości sąd"), ("administracyjne", r"postępowania administrac|danych osobow|ewidencji ludności|pomocy społeczn|doręczeniach|pomocy prawn")]
SKIP = re.compile(r"ratyfikacj|jednolitego tekstu|orderu|obszaru? natura|parku narodow|siłach zbrojn|żołnierz|policjant|uczelni|dotacj|statut|wzor\w+ legitymac|rolnicz|rybołów", re.I)
def areas(title, refs=()):
    o = [k for k, p in KEY if re.search(p, title, re.I)]
    for r in refs: o += {"kw": ["karne"], "kpw": ["karne"], "op": ["gospodarcze"], "uel": ["administracyjne"]}.get(ELI[r]["id"], ELI[r]["area"]) if r in ELI else []
    return [z for z in dict.fromkeys(o) if z in KNOWN][:2]
amended = lambda x: [r["id"] for k, v in (x.get("references") or {}).items() if k == "Akty zmienione" for r in v]
def short(t):
    t = re.sub(r"^(Rządowy|Poselski|Senacki|Komisyjny|Obywatelski|Prezydencki|Przedstawiony przez \w+) projekt ustawy ", "Ustawa ", t)
    m = re.match(r"(Ustawa|Rozporządzenie) .*?z dnia \d+ \w+ \d{4} r\.\s*", t)
    if m: t = m[1]+" "+t[m.end():]
    t = re.sub(r"^Rozporządzenie (zmieniające rozporządzenie|w sprawie zmiany rozporządzenia)( zmieniającego rozporządzenie)?", "Zmiana rozporządzenia", t)
    t = re.sub(r"^Ustawa (o zmianie|zmieniająca ustawę o zmianie)", "Zmiana", t); t = re.sub(r"^Zmiana ustawy\s+-\s+", "Zmiana ustawy: ", t)
    t = re.sub(r",? oraz niektórych innych ustaw$", " i innych ustaw", t); return re.sub(r"\s+", " ", re.sub(r"\s+-\s+", " – ", t)).strip()
def cut(t, n=420):
    t = re.sub(r"\s\?\s", " – ", re.sub(r"\s+", " ", t or "")).strip(); t = t[:1].upper()+t[1:]
    t = re.sub(r"\s*Nowe przepisy realizują działania deregulacyjne rządu\.?", "", t)
    if len(t) <= n: return t
    s = t[:n]; i = max([m.start() for m in re.finditer(r"(?<!m\.in)(?<!\bnp)(?<!\btj)(?<!\btzw)(?<!\bart)(?<!\bust)(?<!\br)\. (?=[A-ZŁŚŻŹĆ])|; ", s)] or [0])
    return s[:i]+"." if i > 120 else re.sub(r"[\s,;:(–-]+$", "", s.rsplit(" ", 1)[0])+"…"
isap = lambda x: "https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id="+x["address"]
du = json.loads((RAW/"du.json").read_text()); du = du.get("items", du); pr = json.loads((RAW/"processes.json").read_text()); pr = pr.get("items", pr) if isinstance(pr, dict) else pr
desc = {p["ELI"]: p for p in pr if p.get("ELI")}; bare = lambda t: re.sub(r"\W+", " ", re.sub(r"^.*?(?= o | zmieniając| - )", "", re.sub(r"^.*?(projekt ustawy|\d{4} r\.)", "", t))).strip().lower()
from collections import Counter
cnt = Counter(bare(p["title"]) for p in pr); byname = {bare(p["title"]): p for p in pr if p.get("passed") and not p.get("ELI") and p["documentType"] == "projekt ustawy" and cnt[bare(p["title"])] == 1}
about = lambda x: desc.get(f"DU/{x['year']}/{x['pos']}") or byname.get(bare(x["title"]))
DRY = re.compile(r"cen transferowych|deklarac|tonażow|portach|poboru zryczałtowan|okręgów podatkowych|zezna\w+|znaku informując|średniej wartości|akcyz|przydział mobilizac|strefie|stref ekonom|wspieraniu nowych inwestycji|wykonywane przez|właściwości organów|obniżonych stawek|siedzib i obszarów|przekazania niektórym sądom|kosztów, których", re.I)
def item(x):
    p = about(x); return {"t": short(x["title"]), **({"s": re.sub("^Projekt dotyczy:?", "Ustawa dotyczy", cut(p["description"], 240))} if p and p.get("description") else {}), "u": isap(x), "ref": x["displayAddress"], "from": x.get("entryIntoForce"), "areas": areas(x["title"], amended(x))}
pick = lambda f: sorted([x for x in du if x["type"] in ("Ustawa", "Rozporządzenie") and f(x) and not SKIP.search(x["title"]) and not (DRY.search(x["title"]) and x["type"] != "Ustawa") and areas(x["title"], amended(x))], key=lambda x: (x["type"] != "Ustawa", -sum(r in ELI for r in amended(x)), x["pos"]))
acts = pick(lambda x: A <= (x.get("promulgation") or "") <= B)
entering = pick(lambda x: A <= (x.get("entryIntoForce") or "") <= C and x not in acts)
# przepisy z naszych ustaw, których nowe brzmienie zaczyna obowiązywać w tym oknie
ours = []
for m in rd("data/acts-index.json"):
    d = {}
    for z in rd(f"data/acts/{m['id']}.json")["arts"]:
        for c in z.get("pending") or []:
            if c.get("from") and A <= c["from"] <= C: d.setdefault(c["from"], []).append(z["n"])
    for f, l in d.items():
        l = list(dict.fromkeys(l)); ours.append({"t": f"{m['name']}: {'art. '+', '.join(l[:8])+(' i kolejne' if len(l) > 8 else '')}", "u": f"#/ustawy/{m['id']}/"+re.sub(r"\^\{([^}]+)\}", r"_\1", l[0]), "ref": "Nowe brzmienie", "from": f, "areas": [z for z in m["area"] if z in KNOWN]})
sejm = []
for p in sorted(pr, key=lambda p: p["changeDate"], reverse=True):
    if p["documentType"] != "projekt ustawy" or not A <= p["changeDate"][:10] <= B or p.get("ELI"): continue
    t = p["title"]; z = areas(t)
    if not z or SKIP.search(t): continue
    sejm.append({"t": short(t), "u": f"https://www.sejm.gov.pl/sejm{p.get('term', 10)}.nsf/PrzebiegProc.xsp?nr={p['number']}", "s": ("Uchwalony przez Sejm. " if p.get("passed") else "Projekt, druk nr "+p["number"]+". ")+cut(p.get("description"), 300)})
# wiadomości urzędów
def page(n, u):
    f = PG/f"{n}.html"
    if "--offline" not in sys.argv:
        try: f.write_bytes(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) prawnik-aktualizacja/1.0"}), timeout=40).read())
        except Exception as e: print("brak źródła", n, e); f.unlink(missing_ok=True)
    return f.read_text(errors="ignore") if f.exists() else ""
iso = lambda s: "-".join(reversed(s.split("."))); clean = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip(); news = []
for d, u, t in re.findall(r'post_date">\s*(\d\d\.\d\d\.\d{4})\s*</div>.*?<h2><a href="([^"]+)"[^>]*>(.*?)</a>', page("uokik", "https://uokik.gov.pl/aktualnosci"), re.S): news.append({"t": clean(t), "u": u, "s": "UOKiK", "d": iso(d)})
for u, t, d in re.findall(r'<h2[^>]*><a href="(/aktualnosci/[^"]+)">(.*?)</a></h2>.*?small-text">\s*(\d\d\.\d\d\.\d{4})', page("podatki", "https://www.podatki.gov.pl/aktualnosci/"), re.S): news.append({"t": clean(t), "u": "https://www.podatki.gov.pl"+u, "s": "Administracja skarbowa", "d": iso(d)})
for it in re.findall(r"<item>(.*?)</item>", page("rpo", "https://bip.brpo.gov.pl/rss.xml"), re.S):
    t, u = re.search(r"<title>(.*?)</title>", it, re.S), re.search(r"<link>(.*?)</link>", it, re.S); d = re.search(r"datetime=(?:&quot;|\")(\d{4}-\d\d-\d\d)", it)
    if t and u and d: news.append({"t": clean(html.unescape(t[1])), "u": u[1].strip().replace("http://", "https://"), "s": "Rzecznik Praw Obywatelskich", "d": d[1]})
news = [n for n in {n["u"]: n for n in news}.values() if A <= n["d"] <= B and not re.search(r"horoskop|życzenia|konkurs|kończy pracę|dni otwarte", n["t"], re.I)]; news.sort(key=lambda n: n["d"], reverse=True)
ans = rd("data/answers.json"); hot = {(m["id"], re.sub(r"\^\{([^}]+)\}", r"_\1", z["n"])) for m in rd("data/acts-index.json") for z in rd(f"data/acts/{m['id']}.json")["arts"] if any(c.get("from") and A <= c["from"] <= C for c in z.get("pending") or [])}
late = rd("data/unmerged.json", {}); hot |= {(k, n) for k, v in late.items() for l in v if l.get("date") and A <= l["date"] <= C for n in (l.get("arts") or [])}
affected = [x["id"] for x in ans if x["status"] != "ok" or any((s["act"], s["k"]) in hot for s in x["src"])]
old = rd(f"data/weekly/{ID}.json", {}); texts = old.get("texts", [])
prev = rd("data/weekly/stamps.json", {}); now = {m["id"]: m["stamp"] for m in rd("data/acts-index.json")}
texts = sorted(set(texts) | {m["name"] for m in rd("data/acts-index.json") if prev.get(m["id"]) and prev[m["id"]] != m["stamp"]})
ed = rd(f"content/weekly/{ID}.json")
if ed: top, title, edited = ed["top"], ed["title"], True
else:
    top, seen = [], set()
    for x in acts+entering:
        if x["type"] != "Ustawa" or x["displayAddress"] in seen: continue
        n = [ELI[r]["name"] for r in amended(x) if r in ELI]; p = about(x); i = item(x)
        if not n and not p: continue
        f = x.get("entryIntoForce"); D = dt.date.fromisoformat(f) if f else None
        seen.add(x["displayAddress"]); txt = re.sub("^Projekt dotyczy:?", "Ustawa dotyczy", cut(p.get("description"), 420)).strip() if p and p.get("description") else ("Zmienia także: "+", ".join(n[:3]) if n else "")
        if txt and txt[-1] not in ".…!?": txt = re.sub(r"[,;:\s]+$", "", txt)+"."
        top.append({"t": i["t"], "p": txt, "d": x.get("promulgation"), **({"from": D.isoformat()} if D else {}), "area": (i["areas"] or [None])[0], "links": [{"t": x["displayAddress"], "u": isap(x)}], "rel": []})
        if len(top) == 6: break
    title = f"Przegląd tygodnia: {a.day}{' '+MON[a.month-1] if a.month != b.month else ''} – {b.day} {MON[b.month-1]} {b.year}"; edited = False
    if not top: top = [{"t": "Spokojny tydzień", "p": "W Dzienniku Ustaw nie pojawiła się żadna ustawa, która zmienia akty z tej bazy. Niżej są nowe rozporządzenia i projekty w Sejmie.", "d": B, "links": []}]
o = {"id": ID, "from": A, "to": B, "title": title, "edited": edited, "top": top, "entering": ours+[item(x) for x in entering], "acts": [item(x) for x in acts], "sejm": sejm, "news": news, "texts": texts, "affected": affected}
D = R/"data/weekly"; D.mkdir(exist_ok=True); (D/f"{ID}.json").write_text(json.dumps(o, ensure_ascii=False, indent=1)); (D/"stamps.json").write_text(json.dumps(now, indent=0))
print(ID, A, B, {k: len(v) for k, v in o.items() if isinstance(v, list)}, "redakcja" if edited else "automat")
