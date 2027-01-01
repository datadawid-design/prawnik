#!/usr/bin/env python3
"""Rozbiór tekstów ujednoliconych ISAP (PDF) na artykuły.

Zasady, których trzyma się parser:
 - treść ustawy (12 pkt) jest oddzielana od przypisów (10 pkt) i notatek marginesowych,
 - [tekst] = brzmienie, które zostanie zastąpione; <tekst> = brzmienie oczekujące,
 - notatka z datą nie późniejszą niż dzień przebiegu powoduje zastosowanie nowego brzmienia,
 - notatka z datą przyszłą zostawia brzmienie obecne i trafia do pola "pending",
 - brak jednoznacznej daty = brzmienie obecne + znacznik niepewności. Niczego nie zgadujemy.
"""
import json, re, sys, datetime as dt
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / ".cache/raw"
OUT = ROOT / "data/acts"
ACTS = json.loads((ROOT / "pipeline/acts.json").read_text())
L, G = "\u0001", "\u0002"          # [ ... ]  brzmienie zastępowane
LN, GN = "\u0003", "\u0004"        # < ... >  brzmienie nowe
DATE = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4})")
ART = re.compile(r"^Art\. (\d+[a-z]*(?:\^\{[^}]+\})?[a-z]*)\.\s?")
HEAD = re.compile(r"^(KSIĘGA|CZĘŚĆ|TYTUŁ|Tytuł|DZIAŁ|Dział|ROZDZIAŁ|Rozdział|ODDZIAŁ|Oddział)\b")
PARA = re.compile(r"^(§ \d+[a-z]*(?:\^\{[^}]+\})?[a-z]*\. |\d+[a-z]*(?:\^\{[^}]+\})?[a-z]*\. |\d+[a-z]*(?:\^\{[^}]+\})?[a-z]*\) |[a-z]{1,2}\) |– |— )")


def lines_of(page):
    """Zwraca (body, margin, notes) jako listy linii w kolejności czytania."""
    body, margin, notes = [], [], []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            spans = [s for s in l["spans"] if s["text"]]
            if not "".join(s["text"] for s in spans).strip():
                continue
            x0, y0, x1, y1 = l["bbox"]
            big = max(s["size"] for s in spans if s["text"].strip())
            if y0 < 54 or (y0 > 774 and big < 11):     # nagłówek i stopka strony
                continue
            if x0 > 470 and big < 11:
                margin.append((y0, x0, "".join(s["text"] for s in spans).strip()))
                continue
            txt, bold = "", True
            for s in spans:
                t = s["text"]
                if s["size"] < big - 2 and big > 9 and t.strip():
                    m = re.fullmatch(r"\[?([0-9a-zA-Z]+)\]?", t.strip())
                    if re.fullmatch(r"\d+\)|\*\)|\)", t.strip()):
                        continue                       # odsyłacz do przypisu
                    if m:
                        txt += "^{" + m.group(1) + "}" + (" " if t.endswith(" ") else "")
                        continue
                if t.strip() and not (s["flags"] & 16):
                    bold = False
                if big >= 11:
                    t = t.replace("[", L).replace("]", G).replace("<", LN).replace(">", GN)
                txt += t
            rec = (y0, x0, txt, bold, x1)
            (body if big >= 11 else notes).append(rec)
    return body, margin, notes


def merge_rows(body):
    """Łączy fragmenty leżące w jednym wierszu; kolejność wyznacza położenie poziome."""
    clusters = []
    for rec in sorted(body, key=lambda r: r[0]):
        if clusters and rec[0] - clusters[-1][0][0] < 7:
            clusters[-1].append(rec)
        else:
            clusters.append([rec])
    rows = []
    for c in clusters:
        c.sort(key=lambda r: r[1])
        t = ""
        for y, x, part, b, x1 in c:
            glue = not t or t.endswith(" ") or part.startswith((" ", "^{", ".", ",", ";"))
            t += part if glue else " " + part
        rows.append({"y": min(r[0] for r in c), "x": c[0][1], "t": re.sub(r"[ \u00a0]+", " ", t).strip(),
                     "b": all(r[3] for r in c if r[2].strip()), "x1": max(r[4] for r in c)})
    return rows


def group_margin(margin, pno):
    margin.sort()
    groups = []
    for y, x, t in margin:
        if groups and y - groups[-1]["y1"] < 16:
            groups[-1]["t"] += " " + t; groups[-1]["y1"] = y
        else:
            groups.append({"p": pno, "y0": y, "y1": y, "t": t})
    out = []
    for g in groups:                       # rozdziel sklejone notatki
        parts = re.split(r"(?<=\)\.)\s+(?=[A-ZŻ])", g["t"])
        h = (g["y1"] - g["y0"] + 12) / len(parts)
        for i, p in enumerate(parts):
            out.append({"p": pno, "y0": g["y0"] + i * h, "y1": g["y0"] + (i + 1) * h - 12, "t": p.strip()})
    return out


def note_date(t):
    m = DATE.search(t.split("(Dz.")[0])
    return dt.date(int(m[3]), int(m[2]), int(m[1])).isoformat() if m else None


def parse(act, today):
    doc = pymupdf.open(RAW / f"{act['id']}.pdf")
    stamp = None
    stream, notes_m, foot = [], [], []
    for pno, page in enumerate(doc):
        if stamp is None:
            m = re.search(r"(20\d\d-\d\d-\d\d)", page.get_text("text", clip=(380, 770, 595, 842)))
            stamp = m and m.group(1)
        body, margin, notes = lines_of(page)
        for r in merge_rows(body):
            r["p"] = pno; stream.append(r)
        notes_m += group_margin(margin, pno)
        foot += [(pno, n[2].strip()) for n in notes]
    basis = next((n["t"] for n in notes_m if "Opracowano" in n["t"]), "")
    basis = re.sub(r"\s+", " ", basis)
    amend_notes = [n for n in notes_m if "życie" in n["t"] or "moc" in n["t"] or "obowiąz" in n["t"]]

    # 1. podział na artykuły
    arts, cur, path, pend_head = [], None, {}, None
    lvl = {"KSIĘGA": 0, "CZĘŚĆ": 0, "TYTUŁ": 1, "DZIAŁ": 2, "ROZDZIAŁ": 3, "ODDZIAŁ": 4}
    for r in stream:
        t = r["t"]
        bare = t.lstrip(L + LN).strip()
        m = ART.match(bare)
        if m and r["x"] < 130:
            lead = t[: len(t) - len(t.lstrip(L + LN))]
            new = {"n": m.group(1), "p": r["p"], "y": r["y"], "rows": [dict(r, t=lead + bare[m.end():])],
                   "path": [path[k] for k in sorted(path)], "lead": lead}
            arts.append(new); cur = new; pend_head = None
            continue
        if re.match(r"^Art\. \d+[a-z]*(?:\^\{[^}]+\})?[a-z]*\s?[–-]\s?\d+", bare) and r["x"] < 130 and r["b"] is not None and len(bare) < 60:
            cur = None                                 # zakres artykułów uchylonych
            continue
        h = HEAD.match(bare)
        if h and r["x"] > 130 or (h and len(bare) < 40 and r["b"]):
            k = lvl[h.group(1).upper()]
            for j in [j for j in path if j >= k]:
                path.pop(j)
            path[k] = re.sub("[\u0001-\u0004]", "", bare); pend_head = k
            continue
        if pend_head is not None and (r["b"] or r["x"] > 130):
            path[pend_head] = (path[pend_head] + " " + re.sub("[\u0001-\u0004]", "", bare)).strip()
            continue
        if cur is None:
            continue
        if r["b"] and r["x"] > 130 and not PARA.match(bare) and not any(c in t for c in (L, G, LN, GN)):
            continue                                   # śródtytuł
        cur["rows"].append(r)

    # 2. złożenie tekstu + zastosowanie zmian oczekujących
    res, stats = [], {"applied": 0, "pending": 0, "unknown": 0}
    for i, a in enumerate(arts):
        end = (arts[i + 1]["p"], arts[i + 1]["y"]) if i + 1 < len(arts) else (10**6, 0)
        mine = [n for n in amend_notes if (a["p"], a["y"] - 14) <= (n["p"], n["y1"]) and (n["p"], n["y0"]) < (end[0], end[1] + 6)]
        text, marks, prev = "", [], None
        for r in a["rows"]:
            t = r["t"]
            core = t.lstrip(L + LN)
            mp = PARA.match(core)
            newp = bool(mp) and (mp.group(1).rstrip().endswith(")") or not (prev and re.search(r"(art\.|ust\.|pkt|§|lit\.|\bi|oraz|lub|albo|,|–|poz\.|nr|r\.)$", prev)))
            if text:
                text += "\n" if newp else " "
            for ch in t:
                if ch in (L, LN, G, GN):
                    marks.append((len(text), ch, r["p"], r["y"]))
                text += ch
            prev = t
        # segmenty
        segs, stack = [], []
        for pos, ch, p, y in marks:
            if ch in (L, LN):
                stack.append([ch, pos, p, y])
            elif stack:
                s = stack.pop()
                segs.append({"k": "old" if s[0] == L else "new", "a": s[1], "b": pos, "p": s[2], "y": s[3], "p2": p, "y2": y})
        for s in stack:                                # segment przechodzący na kolejne artykuły
            segs.append({"k": "old" if s[0] == L else "new", "a": s[1], "b": len(text), "p": s[2], "y": s[3], "p2": s[2], "y2": s[3] + 400, "open": True})
        segs.sort(key=lambda s: s["a"])
        pending, unknown = [], False
        drop = []
        for s in segs:
            def dist(n):
                c = n["p"] * 800 + (n["y0"] + n["y1"]) / 2
                lo, hi = s["p"] * 800 + s["y"], s["p2"] * 800 + s["y2"]
                return 0 if lo - 30 <= c <= hi + 30 else min(abs(c - lo), abs(c - hi))
            flat = re.sub(r"[\^{}]", "", a["n"])
            named = [n for n in amend_notes if re.search(rf"art\. {flat}(?![0-9a-z])", n["t"]) and dist(n) < 2400]
            note = min(named or mine, key=dist) if (named or mine) else None
            d = note_date(note["t"]) if note and (named or dist(note) < 420) else None
            if d and d <= today:
                stats["applied"] += 1
                if s["k"] == "old":
                    drop.append((s["a"], s["b"]))
            else:
                if s["k"] == "new":
                    frag = re.sub("[\u0001-\u0004]", "", text[s["a"]:s["b"]]).strip()
                    pending.append({"from": d, "note": note["t"] if note else None, "text": frag[:1500]})
                    drop.append((s["a"], s["b"]))
                elif note and not any(p["note"] == note["t"] for p in pending):
                    pending.append({"from": d, "note": note["t"], "text": None})
                stats["pending" if d else "unknown"] += 1
                unknown |= d is None
        keep, last = "", 0
        for x, y in sorted(drop):
            if y < last:
                continue
            keep += text[last:max(x, last)]; last = max(last, y)
        keep += text[last:]
        keep = re.sub("[\u0001-\u0004]", "", keep)
        keep = re.sub(r"[ \t]+", " ", keep); keep = re.sub(r" ?\n\s*", "\n", keep).strip()
        keep = re.sub(r"(\w)- (?=[a-ząćęłńóśźż])", r"\1-", keep)
        # notatki bez nawiasów (np. tylko informacja) też odnotuj, gdy są przyszłe
        for n in mine:
            d = note_date(n["t"])
            if (d is None or d > today) and not any(p["note"] == n["t"] for p in pending):
                pending.append({"from": d, "note": n["t"], "text": None})
        seen, pend2 = set(), []
        for p in pending:
            key = (p["from"], p["note"], p["text"])
            if key not in seen:
                seen.add(key); pend2.append({k: v for k, v in p.items() if v})
        rec = {"n": a["n"], "t": keep}
        if a["path"]: rec["h"] = a["path"]
        if pend2: rec["pending"] = pend2
        if a["lead"] and not keep and pend2: rec["future"] = True
        rec["pg"] = a["p"] + 1
        res.append(rec)
    # artykuł nowy, jeszcze nieobowiązujący, albo duplikat brzmień
    uniq, out = {}, []
    for r in res:
        if r["n"] in uniq:
            o = uniq[r["n"]]
            if not o["t"] and r["t"]:
                o["t"] = r["t"]; o.pop("future", None)
            o.setdefault("pending", []).extend(r.get("pending", []))
            if not o["pending"]: o.pop("pending")
            continue
        uniq[r["n"]] = r; out.append(r)
    return {"stamp": stamp, "basis": basis, "arts": out, "stats": stats}


def main():
    today = sys.argv[1] if len(sys.argv) > 1 else dt.date.today().isoformat()
    OUT.mkdir(parents=True, exist_ok=True)
    index = []; IX = ROOT / "data/acts-index.json"; prev = {a["id"]: a for a in json.loads(IX.read_text())} if IX.exists() else {}
    for act in ACTS:
        # nieudane pobranie albo podejrzany wynik: zostaje poprzednia, sprawdzona wersja ustawy
        try:
            meta = json.loads((RAW / f"{act['id']}.json").read_text()); r = parse(act, today); arts = r["arts"]
            if act["id"] in prev and len(arts) < .95 * prev[act["id"]]["count"]: raise ValueError(f"tylko {len(arts)} artykułów, było {prev[act['id']]['count']}")
        except Exception as e:
            print("ZOSTAJE POPRZEDNIA WERSJA", act["id"], e)
            if act["id"] in prev: index.append(prev[act["id"]])
            continue
        alive = [a for a in arts if a["t"] and not re.fullmatch(r"\(?\(?(uchylony|pominięty|skreślony|utracił moc|pominięte)\)?\.?.*", a["t"][:14] if len(a["t"]) < 40 else "x")]
        d = {"id": act["id"], "eli": act["eli"], "name": act["name"], "short": act["short"], "title": meta["title"],
             "stamp": r["stamp"], "basis": r["basis"], "asOf": today, "changeDate": meta["changeDate"][:10],
             "url": f"https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id={meta['address']}",
             "pdf": f"https://api.sejm.gov.pl/eli/acts/{act['eli']}/text/U/" + next(t["fileName"] for t in meta["texts"] if t["type"] == "U"),
             "arts": arts}
        f = OUT / f"{act['id']}.json"; old = json.loads(f.read_text()) if f.exists() else {}
        if {**old, "asOf": 0} != {**d, "asOf": 0}: f.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
        index.append({k: d[k] for k in ("id", "eli", "name", "short", "title", "stamp", "basis", "asOf", "changeDate", "url", "pdf")} | {"area": act["area"], "count": len(arts), "alive": len(alive), "pending": sum("pending" in a for a in arts)})
        print(f"{act['id']:5} art={len(arts):5} żywe={len(alive):5} pend={index[-1]['pending']:4} {r['stats']} stan={r['stamp']} | {r['basis'][:90]}")
    IX.write_text(json.dumps(index, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
