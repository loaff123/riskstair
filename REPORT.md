# A single lookup in a rounded reliability table

## Question and evidence

A reliability engineer may have a printed life table and limited access to original logs. Can one more risk count settle the ambiguity? This workflow is a use hypothesis. No user trial measured retrieval cost. The [NIST/SEMATECH handbook §8.2.1.5](https://www.itl.nist.gov/div898/handbook/apr/section2/apr215.htm) gives the forward calculation. [Liu et al. (2021)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8168323/) discuss reconstruction and rounding. Here event times are known. The objective is to retain all compatible aggregate histories and choose a single observation. Image extraction and individual records are outside scope.

### Diesel engine fans

The [R survival manual](https://stat.ethz.ch/R-manual/R-devel/library/survival/html/reliability.html) describes genfan from Meeker and Escobar. We derived aggregate event counts from 70 observations and recomputed the ten percentages. The study supplies observed service times and censoring. The reduced precision and missing counts are our experiment. All 12 failures are included. Service times within 1e-8 hours of integers are normalised to integers. Units censored in a failure hour are at risk for that event. The final observed hour is 11,500.

| Released information | Histories | First lookup, worst left | Best lookup, worst left |
|---|---:|---:|---:|
| Percentages to 0.1 percentage point | 308 | 450 h, 214 | 1,600 h, 94 |
| Also disclose failure counts | 154 | 450 h, 107 | 1,600 h, 47 |
| Also disclose all risk counts | 1 | — | — |

With both counts masked, possible risk values at 1,600 h are 62 through 66. They leave 34, 52, 58, 94 and 70 histories respectively. The original value 65 gives the worst case. The actual path gives 9,509.0733 h. Both masked runs allow 9,504.5287 to 9,510.6177 h. Revealing failures halves the count without narrowing either endpoint. The closest-step heuristic completes but yields a different area. See [exact results](evidence/fans.json).

To recheck provenance, optionally download the [CSV mirror](https://vincentarelbundock.github.io/Rdatasets/csv/survival/genfan.csv) as genfan.csv and run `python3 -B tests/fans.py genfan.csv`. This checks the SHA-256 pinned in the script, re-derives every aggregate count, checks the labels and verifies that the actual path occurs exactly once under each masking scheme. The offline test starts from the derived counts. The raw CSV and third-party code are excluded. The MIT grant covers the project code. The links identify sources of the factual observations.

### NIST worked example

The handbook starts with 20 units. We rounded the product-limit values to 95, 90, 85, 79, 74 and 67 percent and kept one failure per row. At hour 56 the locally exact 85% is a trap. The greedy walk chooses 18 at risk, then 14 at hour 98. With these choices no risk fits hour 122. Check the full continuation before accepting a reconstruction. Four paths survive the whole table. The earliest ambiguous risk at hour 56 splits them 3 to 1. Hour 122 splits them 2 to 2. The published sequence 20, 19, 17, 16, 14, 11 attains the lower area. The full range is 163.3784 to 163.6668 h through hour 200.

## Algorithm and trade-offs

The CLI and browser share engine.mjs. From a state with L survivors and survival S, try r at risk (1 through L) and d failures (1 through r). This determines L−r withdrawals and the next state (r−d, S(r−d)/r). All denominators along a path are distinct integers up to N because at least one unit fails each time. Their product divides N!, so integer survival scaled by N! is exact throughout, including division by the next eligible r.

For a printed integer v after removing the decimal point, let M = 100 times ten to the number of decimal places. Accept a new survival T iff 2v−1 ≤ 2MT < 2v+1. The solver inverts these inequalities for eligible risks when d is known and for integer survivors when d is unknown. It merges equal states only at the same row. If at least D more failures are required, future survival cannot exceed S(L−D)/L, attained without withdrawals under those minimum counts if no other constraints apply. Discard a state if even this is too low, or L < D. Preserve the local greedy walk to avoid giving it future information. If pruning precedes an empty layer, retry without it under the same resource budget to identify the true first empty prefix.

Each state stores its prefix count and extreme accumulated areas with predecessor edges. Future feasible steps and their area contributions depend only on the state. This makes both endpoint histories attainable by tracing predecessors. Independent pointwise extrema need not form a single history. Starting from one suffix per final state, a reverse pass sums suffix counts. Each edge contributes its source prefix count times its destination suffix count to both marginal histograms. The largest risk bucket is the worst possible remaining count. Choose its minimum, breaking ties by earlier time. This assumes equal lookup costs and one exact answer. It does not optimise expected area reduction.

Storage scales with states and edges. Work also depends on the number of risk probes and integer sizes. Counts, areas and rounding use BigInt. Decimal displays are approximate. Limits are 60,000 states, 150,000 edges and 1,500,000 risk probes per solve. Even 100 units and 20 consecutive single failures labelled 99% down to 80% reach a limit (tests/cases.mjs). A limit is inconclusive. Avoid adding unsupported digits to evade it. Batch mode accepts a JSON array on standard input and assumes trusted, modest file sizes.

## Checks

- [Python Fraction oracle](tests/oracle.py) explicitly builds unmerged paths, rounds forward, and independently checks prefix failure, complete histograms, survival ranges, minimax, greedy tie-breaking, both areas and complete endpoint histories. [505 cases](evidence/oracle.json) include 480 generated with seed 20261229. Among 360 feasible generated cases, greedy failed on 43. Among the 119 with ambiguous risk, minimax strictly improved on the first lookup in 11 and tied in 108. These are generator-specific frequencies.
- [Full small grid](evidence/grid.json) covers every three-event history for nine units. The 924 histories collapse into 547 whole-percent tables, 166 ambiguous. All matched. [Replay](cli.mjs) recomputes an entire report, including work counters, with the same version. It detects a changed withdrawal in tests/damaged.json and five additional mutations. It cannot authenticate the input or establish independent correctness.
- [Browser checks](evidence/browser.txt) use Playwright and axe-core under /riskstair/ at 1280, 390 and 320 pixels. They check reloading, asset bytes, keyboard operation, errors, both languages, chart margins, five downloaded reports per viewport and six accessibility scans per viewport. This is Chromium emulation. Physical phones, other engines and screen readers were not tested.
- Linux x64, Node 24.22.3, Python 3.12.14, Chromium 156.0.8078.79. No runtime packages. Browser checks use Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0), with optional macOS fsevents (MIT). No testing dependencies are served.

## CPU measurements

One process and the same inputs, one warm-up per method then seven alternating-order samples. The direct depth-first reference rounds exact ratios and counts complete paths only. The solver also returns all distributions, area witnesses and the lookup. Each method runs to completion on one thread. The timing includes no file I/O. [Raw measurements and hardware](evidence/bench.json) include the combined process high-water RSS of 197.6 MiB. Timings vary with garbage collection and host load.

| Input | Histories | Solver median ms | Count-only median ms |
|---|---:|---:|---:|
| NIST | 4 | 0.287 | 0.051 |
| 90 units, 20 single failures | 1,127 | 21.879 | 2,635.699 |
| 80 units, 5 unknown failure counts | 93,180 | 111.828 | 175.164 |

The small NIST case favours direct counting. In the 90-unit test the solver pruned 5,391 states and probed 7,175 risks. Enumeration tried 9,290,994 pairs. In the 80-unit case 4,705 states suffice through merging. Both stress inputs are synthetic. These results do not predict performance for arbitrary tables.
