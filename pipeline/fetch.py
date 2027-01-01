#!/usr/bin/env python3
"""Pobiera teksty ujednolicone, metryki ustaw, nowe akty i procesy legislacyjne z API Sejmu.
Brak odpowiedzi dla jednej ustawy nie psuje reszty: zostaje poprzednia, sprawdzona wersja w data/acts."""
import json, sys, time, urllib.request, datetime as dt
from pathlib import Path
R = Path(__file__).resolve().parents[1]; RAW = R/".cache/raw"; RAW.mkdir(parents=True, exist_ok=True)
E = "https://api.sejm.gov.pl/eli/acts"
fails = []
def get(u, f, t=90):
    for i in range(4):
        try:
            b = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "prawnik-aktualizacja/1.0"}), timeout=t).read()
            if f.suffix == ".json": json.loads(b)
            elif not b.startswith(b"%PDF"): raise ValueError("to nie jest PDF")
            f.write_bytes(b); return b
        except Exception as e: err = e; time.sleep(2*(i+1))
    fails.append(f"{u}: {err}"); return None
def main():
    for a in json.loads((R/"pipeline/acts.json").read_text()):
        m = get(f"{E}/{a['eli']}", RAW/f"{a['id']}.json"); get(f"{E}/{a['eli']}/references", RAW/f"{a['id']}.refs.json")
        if m:
            u = next((t["fileName"] for t in json.loads(m).get("texts", []) if t["type"] == "U"), None)
            if u: get(f"{E}/{a['eli']}/text/U/{u}", RAW/f"{a['id']}.pdf", 180)
        time.sleep(.3)
    y = dt.date.today().year; since = (dt.date.today()-dt.timedelta(215)).isoformat()
    get(f"{E}/search?publisher=DU&dateFrom={since}&limit=2000", RAW/"du.json")
    get(f"https://api.sejm.gov.pl/sejm/term10/processes?limit=500&modifiedSince={(dt.date.today()-dt.timedelta(45)).isoformat()}T00:00:00", RAW/"processes.json")
    (RAW/"fetch-report.json").write_text(json.dumps({"at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "fails": fails}, ensure_ascii=False))
    print("błędy pobierania:", len(fails)); [print(" ", f) for f in fails]
if __name__ == "__main__": main()
