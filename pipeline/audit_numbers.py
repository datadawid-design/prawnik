#!/usr/bin/env python3
"""Wypisuje liczby z odpowiedzi, których nie ma w treści cytowanych artykułów ani w content/number_sources.json.
Każda taka liczba wymaga ręcznego potwierdzenia i wpisu z powodem. Użycie: audit_numbers.py [--strict]"""
import json, re, sys
from pathlib import Path
R = Path(__file__).resolve().parents[1]
k = lambda n: re.sub(r"\^\{([^}]+)\}", r"_\1", n)
acts = {p.stem: {k(a["n"]): a["t"] for a in json.loads(p.read_text())["arts"]} for p in (R/"data/acts").glob("*.json")}
W = {1:"jed[ne]\\w*|rok[u]?\\b|miesiąc|tydzień|tygodniowym|tygodnia\\b", 2:"dw[aóuo]\\w*|drug\\w*", 3:"trz[yae]\\w*|trzec\\w*", 4:"czter\\w*", 5:"pię[cć]\\w*", 6:"sze[śs][cć]\\w*", 7:"siedmi\\w*|siedem", 8:"osiem|ośmi\\w*", 10:"dziesię\\w*", 14:"czterna\\w*|dwutygodniow\\w*|dwa tygodnie|dwóch tygodni", 15:"piętna\\w*", 20:"dwudziest\\w*|dwadzieścia", 21:"dwudziest\\w* jeden|trzy tygodnie", 30:"trzydzie\\w*", 36:"trzydzieści sześć", 84:"osiemdziesiąt cztery", 60:"sześćdziesi\\w*", 1000:"tysiąc\\b", 20000:"dwudziestu tysięcy"}
ok = json.loads((R/"content/number_sources.json").read_text()) if (R/"content/number_sources.json").exists() else {}
bad = []
for a in json.loads((R/"data/answers.json").read_text()):
    src = " ".join(acts[s["act"]].get(s["k"], "") for s in a["src"]); low = src.lower(); flat = re.sub(r"(?<=\d)[ \u00a0](?=\d{3}\b)", "", src)
    nums = set(re.findall(r"(?<![\d,.])\d+(?:,\d+)?(?![\d])", flat))
    txt = " \n ".join([a["a"], *a["pts"], *a["do"], *a["dl"], *a["dep"]])
    t = re.sub(r"(?<=\d)[ \u00a0](?=\d{3}\b)", "", txt)
    t = re.sub(r"\b\d{1,2} (stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)( \d{4} r\.)?|\b20\d\d\b|\b1/(\d)\b", " ", t)
    for n in dict.fromkeys(re.findall(r"(?<![\d,.])\d+(?:,\d+)?(?![\d])", t)):
        if n in nums or n in ok.get(a["id"], {}) : continue
        v = int(n) if n.isdigit() else None
        if v in W and re.search(W[v], low): continue
        c = re.search(r".{0,45}(?<!\d)" + re.escape(n) + r"(?!\d).{0,35}", t); bad.append((a["id"], n, c.group(0) if c else ""))
for b in bad: print(" | ".join(b))
print(f"liczby bez pokrycia w cytowanych artykułach: {len(bad)}")
sys.exit(1 if bad and "--strict" in sys.argv else 0)
