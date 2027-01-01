#!/usr/bin/env python3
"""Wykrywa nowelizacje ogłoszone w Dzienniku Ustaw, których ISAP nie naniósł jeszcze na tekst ujednolicony.
Dla każdej pobiera tekst aktu i wypisuje zmieniane artykuły. Gdy nie da się ich ustalić, arts = null
i ostrzeżenie dotyczy całej ustawy (ostrożniej, nigdy odwrotnie)."""
import json, re, sys, datetime as dt
from pathlib import Path
import pymupdf
sys.path.insert(0, str(Path(__file__).parent)); from fetch import get, RAW, R, E
UST = re.compile(r"(?m)^\s*Art\. ?(\d+[a-z]*)\. ")
def text_of(eli):
    f = RAW/("late-"+eli.replace("/", "-")+".pdf")
    if not f.exists() and not get(f"{E}/{eli}/text.pdf", f, 120): return None
    return "\n".join(p.get_text() for p in pymupdf.open(f))
def arts_of(txt, act, tj):
    """Fragment aktu zmieniającego, który dotyczy danej ustawy -> lista artykułów."""
    if not txt: return None
    name = re.sub(r"^Ustawa z dnia ", "ustawie z dnia ", act["title"]).rstrip(".")
    d = re.search(r"z dnia (\d+ \w+ \d{4}) r\.", act["title"])[1]
    flat = re.sub(r"-\n(?=[a-ząćęłńóśźż])", "", txt); cuts = [m.start() for m in UST.finditer(flat)]+[len(flat)]
    out = []
    for a, b in zip(cuts, cuts[1:]):
        seg = flat[a:b]; s1 = re.sub(r"\s+", " ", seg)
        head = s1[:420]
        if not re.search(r"Art\. ?\d+[a-z]*\. (?:\d\. )?W ustawie z dnia "+re.escape(d), head): continue
        if not (str(tj) in head or act["short_title"] in head): continue
        body = re.sub(r"„.*?”", " ", s1)                              # brzmienie nowych przepisów pomijamy
        found = re.findall(r"(?:w|po|uchyla się|dodaje się|skreśla się) art\. (\d+[a-z]*(?: ?\^?\d+)?)", body)
        found += re.findall(r"art\. (\d+[a-z]*) (?:otrzymuje|uchyla)", body)+re.findall(r"dodaje się art\. (\d+[a-z]*)", body)
        out += found
    return sorted(set(x.replace(" ", "") for x in out), key=lambda x: (int(re.match(r"\d+", x)[0]), x)) or None
def main():
    res, n = {}, 0
    for a in json.loads((R/"data/acts-index.json").read_text()):
        f = RAW/f"{a['id']}.refs.json"
        if not f.exists(): continue
        m = re.findall(r"z (\d{4}) r\. poz\. ([\d, i]+)", a["basis"]); inb = {(int(y), int(p)) for y, ps in m for p in re.findall(r"\d+", ps)}
        if not inb: continue
        first = re.search(r"z (\d{4}) r\. poz\. (\d+)", a["basis"]); tj = (int(first[1]), int(first[2]))
        a["short_title"] = re.sub(r"^Ustawa z dnia \d+ \w+ \d{4} r\.\s*[-–]?\s*", "", a["title"]).rstrip(".")
        for x in json.loads(f.read_text()).get("Akty zmieniające", []):
            c = x["act"]; k = (c["year"], c["pos"])
            if k <= tj or k in inb: continue
            arts = arts_of(text_of(c["ELI"]), a, tj[1]); n += 1
            res.setdefault(a["id"], []).append({"ref": c["displayAddress"], "eli": c["ELI"], "title": c["title"], "date": x.get("date"), "arts": arts})
    (R/"data/unmerged.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    print("nienaniesione nowelizacje:", n)
    for i, v in res.items():
        for x in v: print(" ", i, x["ref"], x["date"], x["arts"])
if __name__ == "__main__": main()
