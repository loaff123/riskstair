"""Invert every possible whole-percent table with three events and nine units."""
from collections import Counter
from fractions import Fraction
import json
from pathlib import Path
import subprocess

from oracle import printed, check, table

if not __debug__:
    raise RuntimeError("Assertions required")

def forward(left, s, levels):
    if len(levels) == 3:
        yield levels
        return
    for r in range(1, left+1):
        for d in range(1, r+1):
            after = s * Fraction(r-d, r)
            yield from forward(r-d, after, levels + (printed(after, 0),))

freq = Counter(forward(9, Fraction(1), ()))
cases = [dict(table(9, [(p, None, None) for p in ps]), horizon=4) for ps in freq]
run = subprocess.check_output(["node", "cli.mjs", "--batch"], cwd=Path(__file__).resolve().parents[1],
                              input=json.dumps(cases).encode())
reports = json.loads(run)
assert len(cases) == len(reports)
for case, report, n in zip(cases, reports, freq.values()):
    assert len(check(case, report)) == n
print(json.dumps(dict(tables=len(freq), histories=sum(freq.values()), ambiguous=sum(v>1 for v in freq.values()))))
