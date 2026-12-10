"""Tally an export of the Firebase `votes` node.
Firebase console -> Realtime Database -> Data -> (three dots on `votes`) -> Export JSON, then:
    python3 scripts/tally.py votes.json
Prints per-clip counts and who voted for what. choice A = your style, B = contrast.
"""
import json, sys
from collections import defaultdict
d = json.load(open(sys.argv[1]))
d = d.get("votes", d)
t = defaultdict(lambda: {"A": 0, "B": 0, "none": 0}); who = defaultdict(dict)
for rows in d.values():
    for clip, v in rows.items():
        t[clip][v["choice"]] += 1; who[clip][v["voter"]] = v["choice"]
key = lambda c: (c[0], int("".join(ch for ch in c if ch.isdigit()) or 0))
print(f"{'clip':5}{'A':>4}{'B':>4}{'none':>6}")
for c in sorted(t, key=key):
    print(f"{c:5}{t[c]['A']:>4}{t[c]['B']:>4}{t[c]['none']:>6}   " + ", ".join(f"{n}:{x}" for n, x in sorted(who[c].items())))
print("voters:", len({v for c in who.values() for v in c}))
