#!/usr/bin/env python3
"""Niezależna kontrola parsera: porównanie z tekstem odczytanym innym programem (pdftotext)."""
import json, re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
W = re.compile(r"[a-ząćęłńóśźż]+|\d+", re.I)
KNOWN = {"op": {"20zh", "20zi"}}  # artykuły w tabeli, sprawdzone ręcznie
bad = []; rep = []
for a in json.loads((ROOT/"data/acts-index.json").read_text()):
    if not (ROOT/f".cache/raw/{a['id']}.pdf").exists(): continue
    d = json.loads((ROOT/f"data/acts/{a['id']}.json").read_text())
    txt = subprocess.run(["pdftotext", str(ROOT/f".cache/raw/{a['id']}.pdf"), "-"], capture_output=True, text=True).stdout
    ref = W.findall(txt.lower()); n = 3
    grams = set(zip(*[ref[i:] for i in range(n)]))
    tot = hit = 0; worst = []
    for x in d["arts"]:
        t = re.sub(r"\^\{([^}]*)\}", r" \1 ", x["t"]).lower()
        for par in t.split("\n"):
            w = W.findall(par); g = list(zip(*[w[i:] for i in range(n)]))
            h = sum(q in grams for q in g); tot += len(g); hit += h
            if g and h/len(g) < .6 and len(g) > 8: worst.append((x["n"], round(h/len(g), 2)))
    # kompletność: czy każdy numer artykułu z PDF jest w wyniku
    have = {re.sub(r"[\^{}]", "", x["n"]) for x in d["arts"]}
    lay = subprocess.run(["pdftotext", "-layout", str(ROOT/f".cache/raw/{a['id']}.pdf"), "-"], capture_output=True, text=True).stdout
    want = set(re.findall(r"^ {0,12}[\[<]?Art\. (\d+[a-z]*)\. ?(?=[^\s–-])", lay, re.M))
    lost = sorted(want - have - KNOWN.get(a["id"], set()))
    nums = [int(re.match(r"\d+", x["n"])[0]) for x in d["arts"]]
    gaps = sorted(set(range(1, max(nums)+1)) - set(nums))
    back = sum(b < c for c, b in zip(nums, nums[1:]))
    s = hit/max(tot, 1); rep.append({"act": a["id"], "match": round(s, 4), "gaps": len(gaps), "backsteps": back, "weak": len(worst), "lost": lost})
    print(f"{a['id']:5} zgodność={s:.4f} luki={gaps[:8]} cofnięcia={back} słabe={worst[:4]} ZGUBIONE={lost[:9]}")
    if s < .97 or lost: bad.append(a["id"])
m = sum(r["match"] for r in rep)/len(rep)
(ROOT/"data/parse-report.json").write_text(json.dumps({"mean": round(m, 4), "acts": rep}, ensure_ascii=False))
print("średnia zgodność", round(m, 4)); 
if bad and "--revert" in sys.argv:  # ustawa, która nie przeszła kontroli, wraca do wersji z repozytorium
    I = ROOT/"data/acts-index.json"; show = lambda p: subprocess.run(["git", "show", "HEAD:"+p], capture_output=True, text=True, cwd=ROOT, check=True).stdout
    old = {a["id"]: a for a in json.loads(show("data/acts-index.json"))}
    for i in bad: (ROOT/f"data/acts/{i}.json").write_text(show(f"data/acts/{i}.json"))
    I.write_text(json.dumps([old[a["id"]] if a["id"] in bad else a for a in json.loads(I.read_text())], ensure_ascii=False, indent=1)); print("przywrócono poprzednie wersje:", bad); bad = []
sys.exit(1 if bad else 0)
