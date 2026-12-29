"""Replay the fan study. Optionally re-derive the inputs from a pinned local CSV."""
import csv
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import subprocess
import sys

from oracle import check, area, printed

if not __debug__:
    raise RuntimeError("Assertions required")
root = Path(__file__).resolve().parents[1]
code = "import {fans,observed} from './examples.mjs'; console.log(JSON.stringify([fans,observed.fans]))"
case, counts = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=root))
times = [row["time"] for row in case["rows"]]
digest = "6e51ce0cf04c175c457c897ba537c2fd3b40923c870fde7762555ddcb3d4ea3a"
if len(sys.argv) > 1:
    path = Path(sys.argv[1])
    assert hashlib.sha256(path.read_bytes()).hexdigest() == digest
    with path.open() as f:
        data = [(float(row["hours"]), int(row["status"])) for row in csv.DictReader(f)]
    assert all(abs(h-round(h)) < 1e-8 and d in (0, 1) for h, d in data)
    data = [(round(h), d) for h, d in data]
    assert len(data) == case["units"] and max(h for h, _ in data) == case["horizon"]
    assert times == sorted({h for h, d in data if d})
    # Same-time censored fans count as exposed at failure, and leave afterwards.
    derived = [[sum(h >= t for h, _ in data), data.count((t, 1))] for t in times]
    assert derived == counts
    print("Matched source CSV and all event counts", file=sys.stderr)

s = Fraction(1)
for row, (risk, fail) in zip(case["rows"], counts):
    s *= Fraction(risk-fail, risk)
    assert row["percent"] == printed(s, 1)

out = {}
for mode in ["hidden", "failures", "observed"]:
    for row, (risk, fail) in zip(case["rows"], counts):
        if mode != "hidden":
            row["fail"] = fail
        if mode == "observed":
            row["risk"] = risk
    report = json.loads(subprocess.check_output(["node","cli.mjs","--batch"], cwd=root,
                                               input=json.dumps([case]).encode()))[0]
    paths = check(case, report)
    actual = [p for p in paths if [[e.risk,e.fail] for e in p] == counts]
    assert len(actual) == 1
    def strategy(key):
        i = report[key]
        return None if i is None else dict(time=times[i], worst=report["steps"][i]["worst"],
            afterActual=sum(p[i].risk == counts[i][0] for p in paths))
    out[mode] = dict(histories=len(paths), observedArea=str(area(case, actual[0])),
                     low=report["low"]["area"], high=report["high"]["area"],
                     first=strategy("first"), best=strategy("best"), greedy=bool(report["greedy"]))
assert [r["histories"] for r in out.values()] == [308, 154, 1]
print(json.dumps(out, indent=2))
