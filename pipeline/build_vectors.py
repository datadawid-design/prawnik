#!/usr/bin/env python3
"""Jednorazowo: z otwartego modelu minishlab/potion-multilingual-128M (MIT) wycina wektory polskich cząstek słów,
zmniejsza wymiar (PCA) i zapisuje jako int8. Strona używa tylko tej tabeli, bez modelu i bez serwera.
Użycie: build_vectors.py <katalog z model.safetensors i tokenizer.json> <lista częstości pl_50k.txt> [wymiar]"""
import json, re, sys
from pathlib import Path
import numpy as np
from safetensors.numpy import load_file
R = Path(__file__).resolve().parents[1]; M = Path(sys.argv[1]); DIM = int(sys.argv[3]) if len(sys.argv) > 3 else 64
T = load_file(str(M/"model.safetensors")); print({k: v.shape for k, v in T.items()})
E = next(v for k, v in T.items() if v.ndim == 2).astype(np.float32)
W = T.get("weights"); MAP = T.get("mapping")
raw = json.loads((M/"tokenizer.json").read_text())["model"]; print(raw["type"], len(raw["vocab"]))
V = raw["vocab"]; POS = {v[0]: i for i, v in enumerate(V)}; cnt, memo = {}, {}
def split(w):
    """Podział Viterbiego na cząstki, taki sam jak w site/js/engine.js."""
    if w in memo: return memo[w]
    s = "▁"+w; n = len(s); best = [0]+[-1e9]*n; back = [None]*(n+1)
    for i in range(n):
        if best[i] <= -1e9: continue
        for j in range(i+1, min(n, i+24)+1):
            k = POS.get(s[i:j]); sc = best[i]+V[k][1] if k is not None else (best[i]-22 if j == i+1 else -1e9)
            if sc > best[j]: best[j] = sc; back[j] = (i, k)
    o, j = [], n
    while j > 0:
        i, k = back[j]; j = i
        if k is not None: o.append(k)
    memo[w] = o; return o
def add(t, w):
    for i in split(t): cnt[i] = cnt.get(i, 0)+w
for l in open(sys.argv[2], encoding="utf-8"):
    w, n = l.split(); add(w, int(n)**.5)
for p in (R/"data/acts").glob("*.json"):
    c = {}
    for a in json.loads(p.read_text())["arts"]:
        for w in re.findall(r"[a-ząćęłńóśźż]+", a["t"].lower()): c[w] = c.get(w, 0)+1
    for w, n in c.items(): add(w, n**.5)
for l in re.findall(r"[a-ząćęłńóśźż]+", " ".join(f.read_text().lower() for f in (R/"content/answers").glob("*.txt"))): add(l, 2)
tok = lambda i: V[i][0]
PL = re.compile(r"^▁?[a-ząćęłńóśźż]*$|^▁?\d{1,4}$")
ids = [i for i, n in sorted(cnt.items(), key=lambda x: -x[1]) if tok(i) and PL.match(tok(i)) and tok(i) != "▁"][:22000]
idx = [int(MAP[i]) if MAP is not None else i for i in ids]
X = E[idx]*(W[ids][:, None] if W is not None and W.ndim == 1 else 1)
f = np.array([cnt[i] for i in ids])**.5; mu = (X*f[:, None]).sum(0)/f.sum(); Xc = X-mu
U, S, Vt = np.linalg.svd(Xc*np.sqrt(f)[:, None], full_matrices=False); print("zachowana wariancja", round(float((S[:DIM]**2).sum()/(S**2).sum()), 3))
Y = Xc@Vt[:DIM].T; Y = Y/np.percentile(np.abs(Y), 99.7)*127; Q = np.clip(np.round(Y), -127, 127).astype(np.int8)
O = R/"site/data"; O.mkdir(parents=True, exist_ok=True)
(O/"vec.bin").write_bytes(Q.tobytes())
(O/"vec.json").write_text(json.dumps({"dim": DIM, "n": len(ids), "src": "minishlab/potion-multilingual-128M (MIT)", "vocab": [[tok(i), round(float(V[i][1]), 2)] for i in ids]}, ensure_ascii=False, separators=(",", ":")))
print(len(ids), "cząstek,", (O/"vec.bin").stat().st_size, "B")
