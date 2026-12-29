"""Check the batch CLI against complete, unmerged paths using exact Fractions."""

from collections import Counter
from fractions import Fraction
import json
from pathlib import Path
from random import Random
import subprocess
from typing import NamedTuple


SEED = 20261229
NIST_RISKS = (20, 19, 17, 16, 14, 11)
NIST_AREA = Fraction(4277247, 26180)


class Event(NamedTuple):
    risk: int
    fail: int
    removed: int
    s: Fraction


def printed(s, places):
    scale = 10**places
    n = int(s * 100 * scale + Fraction(1, 2))
    whole, remainder = divmod(n, scale)
    return str(whole) if not places else f"{whole}.{remainder:0{places}d}"


def choices(units, path, row):
    alive = path[-1].risk - path[-1].fail if path else units
    s = path[-1].s if path else Fraction(1)
    places = len(row["percent"].partition(".")[2])
    for risk in range(1, alive + 1):
        if row["risk"] not in (None, risk):
            continue
        for fail in range(1, risk + 1):
            if row["fail"] not in (None, fail):
                continue
            after = s * Fraction(risk - fail, risk)
            if printed(after, places) == row["percent"]:
                yield Event(risk, fail, alive - risk, after)


def enumerate_paths(case):
    paths = [()]
    greedy = ()
    for i, row in enumerate(case["rows"]):
        target = Fraction(row["percent"]) / 100
        next_paths = []
        next_greedy = None
        for path in paths:
            options = list(choices(case["units"], path, row))
            if path == greedy and options:
                selected = min(options, key=lambda e: (abs(e.s - target), -e.risk, e.fail))
                next_greedy = path + (selected,)
            next_paths.extend(path + (e,) for e in options)
        if not next_paths:
            return [], i, None
        paths, greedy = next_paths, next_greedy
    return paths, None, greedy


def area(case, path):
    times = [row["time"] for row in case["rows"]] + [case["horizon"]]
    return times[0] + sum(e.s * (times[i + 1] - times[i]) for i, e in enumerate(path))


def witness(case, path):
    if path is None:
        return None
    return dict(area=str(area(case, path)), events=[dict(e._asdict(), s=str(e.s)) for e in path])


def histogram(values):
    return [dict(value=k, count=str(v)) for k, v in sorted(Counter(values).items())]


def step(events):
    risks = histogram(e.risk for e in events)
    levels = [e.s for e in events]
    return dict(risks=risks, fails=histogram(e.fail for e in events),
                minS=str(min(levels)), maxS=str(max(levels)),
                worst=str(max(int(b["count"]) for b in risks)))


def check(case, report):
    paths, failed, greedy = enumerate_paths(case)
    steps = [step(events) for events in zip(*paths)]
    ambiguous = [i for i, row in enumerate(steps) if len(row["risks"]) > 1]
    first = ambiguous[0] if ambiguous else None
    best = min(ambiguous, key=lambda i: int(steps[i]["worst"]), default=None)
    expected = dict(input=case, count=str(len(paths)), failedAt=failed, steps=steps,
                    best=best, first=first, greedy=witness(case, greedy))
    for key, value in expected.items():
        assert report[key] == value, (key, report[key], value)

    # Any tied optimum is acceptable, but the complete witness must match one path.
    for key, extreme in (("low", min), ("high", max)):
        if paths:
            bound = extreme(area(case, path) for path in paths)
            assert report[key]["area"] == str(bound), (key, report[key], bound)
            assert any(report[key] == witness(case, path) for path in paths), report[key]
        else:
            assert report[key] is None
    return paths


def table(units, observations):
    rows = [dict(time=i, percent=p, risk=r, fail=f)
            for i, (p, r, f) in enumerate(observations, 1)]
    return dict(units=units, horizon=len(rows) + 2, rows=rows)


def fixed_cases():
    times = (10, 32, 56, 98, 122, 181)
    levels = ("95", "90", "85", "79", "74", "67")
    for reveal in [(), range(6), *[(i,) for i in range(6)]]:
        rows = [dict(time=t, percent=p, risk=NIST_RISKS[i] if i in reveal else None, fail=1)
                for i, (t, p) in enumerate(zip(times, levels))]
        yield dict(units=20, horizon=200, rows=rows)

    # Exact halfway points, both adjoining labels at each supported precision.
    for n, up, down in [(8, "88", "87"), (16, "93.8", "93.7"),
                        (32, "96.88", "96.87"), (64, "98.438", "98.437")]:
        for label in (up, down):
            yield table(n, [(label, n, 1)])
    yield table(120, [("99", 120, 1), ("98", 119, 1), ("98", 118, 1)])
    yield table(110, [("95", 110, None)])  # Equidistant 5 or 6 failures.
    s = Fraction(1)
    observations = []
    for risk in range(120, 0, -3):
        s *= Fraction(risk - 1, risk)
        observations.append((printed(s, 3), risk, 1))
    yield dict(table(120, observations), horizon=1_000_000)
    yield table(1, [("0.000", None, None)])
    yield table(5, [("0", None, None), ("0", None, None)])
    yield table(8, [("50", None, None), ("25", None, None), ("0", None, None)])
    yield table(12, [("50", None, None), ("25.00", 4, None), ("12.5", None, None)])
    yield table(5, [("60", 5, 2), ("0", 2, 3)])
    yield table(20, [("95", None, 1), ("95", None, 1)])


def seeded_cases():
    rng = Random(SEED)
    for i in range(480):
        units = rng.randint(4, 24)
        length = rng.randint(1, min(6, units))
        times = sorted(rng.sample(range(1, 150), length))
        rows = []
        s, alive = Fraction(1), units
        for j, time in enumerate(times):
            later = length - j - 1
            risk = max(later + 1, alive - rng.randrange(4))
            fail = rng.randint(1, risk - later) if rng.randrange(3) == 0 else 1
            s *= Fraction(risk - fail, risk)
            alive = risk - fail
            places = rng.choice([0] * 8 + [1, 2, 3])
            rows.append(dict(time=time, percent=printed(s, places),
                             risk=risk if rng.randrange(6) == 0 else None,
                             fail=fail if rng.randrange(3) == 0 else None))
        if i % 4 == 0:
            # Impossible at a random depth, leaving the previous prefix feasible.
            k = rng.randrange(length)
            if k:
                rows[k]["risk"] = units
            else:
                rows[k]["percent"] = "100"
        yield dict(units=units, horizon=times[-1] + rng.randrange(30), rows=rows)


def main():
    if not __debug__:
        raise RuntimeError("Run without -O so verification assertions are enabled")
    fixed, seeded = list(fixed_cases()), list(seeded_cases())
    cases = fixed + seeded
    run = subprocess.run(["node", "cli.mjs", "--batch"], cwd=Path(__file__).resolve().parents[1],
                         input=json.dumps(cases), text=True, stdout=subprocess.PIPE, check=True)
    reports = json.loads(run.stdout)
    assert len(reports) == len(cases)
    for i, (case, report) in enumerate(zip(cases, reports)):
        try:
            paths = check(case, report)
            if i < 8:
                published = [p for p in paths if tuple(e.risk for e in p) == NIST_RISKS]
                assert len(published) == 1 and area(case, published[0]) == NIST_AREA
            if i >= len(fixed):
                assert bool(paths) == ((i - len(fixed)) % 4 != 0)
        except Exception as exc:
            raise AssertionError(f"Case {i}: {json.dumps(case)}") from exc

    feasible = [r for r in reports if r["count"] != "0"]
    ambiguous = [r for r in feasible if r["first"] is not None]
    random_feasible = [r for r in reports[len(fixed):] if r["count"] != "0"]
    stats = dict(seed=SEED, cases=len(cases), seeded=len(seeded), feasible=len(feasible),
                 impossible=len(cases) - len(feasible), ambiguousRisk=len(ambiguous),
                 histories=sum(int(r["count"]) for r in feasible),
                 greedyFailures=sum(r["greedy"] is None for r in feasible),
                 minimaxImprovements=sum(r["first"] != r["best"] for r in ambiguous),
                 seededFeasible=len(random_feasible),
                 seededAmbiguousRisk=sum(r["first"] is not None for r in random_feasible),
                 seededGreedyFailures=sum(r["greedy"] is None for r in random_feasible),
                 seededMinimaxImprovements=sum(r["first"] != r["best"] for r in random_feasible),
                 nistCount=reports[0]["count"], publishedArea=str(NIST_AREA))
    assert stats["greedyFailures"] and stats["minimaxImprovements"]
    print(json.dumps(stats, separators=(",", ":")))


if __name__ == "__main__":
    main()
