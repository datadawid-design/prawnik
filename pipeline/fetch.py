#!/usr/bin/env python3
"""Pobiera teksty ujednolicone, metryki ustaw, nowe akty i procesy legislacyjne z API Sejmu.
Brak odpowiedzi dla jednej ustawy nie psuje reszty: zostaje poprzednia, sprawdzona wersja w data/acts."""
import json, sys, time, urllib.request, datetime as dt
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
R = Path(__file__).resolve().parents[1]; RAW = R/".cache/raw"; RAW.mkdir(parents=True, exist_ok=True)
E = "https://api.sejm.gov.pl/eli/acts"
t0 = time.time(); fails, row = [], [0]   # row: nieudane adresy z rzędu
def get(u, f, t=60):
    if row[0] >= 6: return None   # źródło nie działa, nie ma sensu czekać dalej
    for i in range(3):
        try:
            b = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "prawnik-aktualizacja/1.0"}), timeout=t).read()
            if f.suffix == ".json": json.loads(b)
            elif not b.startswith(b"%PDF"): raise ValueError("to nie jest PDF")
            f.write_bytes(b); row[0] = 0; print(f"{f.name} {len(b)//1024} KB {time.time()-t0:.0f} s"); return b
        except Exception as e: err = e; time.sleep(2*(i+1))
    fails.append(f"{u}: {err}"); row[0] += 1; return None
def act(a):
    m = get(f"{E}/{a['eli']}", RAW/f"{a['id']}.json"); get(f"{E}/{a['eli']}/references", RAW/f"{a['id']}.refs.json")
    if m:
        u = next((t["fileName"] for t in json.loads(m).get("texts", []) if t["type"] == "U"), None)
        if u: get(f"{E}/{a['eli']}/text/U/{u}", RAW/f"{a['id']}.pdf", 120)
def processes():
    """Procesy z bieżącej kadencji, a tuż po wyborach także z poprzedniej. Numer kadencji pochodzi z API."""
    S, out, since = "https://api.sejm.gov.pl/sejm", [], (dt.date.today()-dt.timedelta(45)).isoformat(); b = get(S+"/term", RAW/"terms.json")
    T = sorted(json.loads(b), key=lambda t: t["num"]) if b else []
    for t in [t["num"] for t in T if t.get("current") or t.get("to", "") >= (dt.date.today()-dt.timedelta(150)).isoformat()]:
        x = get(f"{S}/term{t}/processes?limit=500&modifiedSince={since}T00:00:00", RAW/f"processes-{t}.json")
        if x: x = json.loads(x); out += [{"term": t, **p} for p in (x.get("items", x) if isinstance(x, dict) else x)]
    if out: (RAW/"processes.json").write_text(json.dumps(out, ensure_ascii=False))
def main():
    with ThreadPoolExecutor(3) as ex: list(ex.map(act, json.loads((R/"pipeline/acts.json").read_text())))
    since = (dt.date.today()-dt.timedelta(215)).isoformat()
    get(f"{E}/search?publisher=DU&dateFrom={since}&limit=2000", RAW/"du.json"); processes()
    (RAW/"fetch-report.json").write_text(json.dumps({"at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "fails": fails}, ensure_ascii=False))
    print("błędy pobierania:", len(fails)); [print(" ", f) for f in fails]
    if not (RAW/"du.json").exists() or not (RAW/"processes.json").exists() or row[0] >= 6: sys.exit("Źródło nie odpowiada. Strona zostaje bez zmian do następnego uruchomienia.")
if __name__ == "__main__": main()
