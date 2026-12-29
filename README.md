# RiskStair

[Open RiskStair · 在线体验](https://loaff123.github.io/riskstair/)

A table of 70 diesel engine fans has ten failure times. Round the Kaplan–Meier percentages to one decimal place and hide the counts. **308 aggregate histories** still fit. If you can retrieve just one count from the log, look at hour 1,600. Every possible answer leaves 94 histories or fewer. The earliest uncertain row can leave 214.

RiskStair checks the whole table, gives two complete histories attaining the smallest and largest restricted mean survival times (RMST), and shows how much each possible observation would resolve. A locally close match can leave no way to fit later rows.

## Try it

Use Node 24.2+ or Node 22.18+ on the 22.x line. No installation or network access is needed for the CLI.

```sh
node cli.mjs --fans > fans-report.json
node cli.mjs --verify fans-report.json
node cli.mjs nist.json
```

The first command runs the fan case. The second prints `Verified` after recomputing the complete report. The third returns four histories with RMST from `4277247/26180` through `306057/1870` hours. See the [full output](evidence/nist.json).

For the interactive view, serve this directory with `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local page](http://127.0.0.1:8000/). Start with the NIST example and select **Magnify gaps**. Use the slider or arrow keys to inspect the two staircases. Switch to **Field data · 70 fans**, inspect all possibilities at 1,600 h, apply 65 units at risk and then use the original counts. The total should change from 308 to 94 to one. Undo a lookup or reset the example. Download the report to check it with the CLI. Inputs stay in the tab and are included in the downloaded file.

## Your own table

Paste this into **Edit JSON** or save as a file and run `node cli.mjs input.json`.

```json
{"units":8,"horizon":3,"rows":[{"time":1,"percent":"88","risk":8,"fail":1}]}
```

The surviving fraction is 7/8. Half-up rounding gives 88%, and the area is 11/4 hours. Changing the label to `"88.0"` rules out that history. Only supply additional digits if the source provides them.

- Use 1–120 starting units and 1–40 failure times, in strictly increasing positive integer hours up to the horizon (1–1,000,000 hours). Every row includes all four fields. A percentage is a string from 0 to 100 with up to three decimal places.
- `risk` is the number still under observation just before failure, after earlier withdrawals. `fail` is the number failing together. Enter a positive integer up to the starting count or `null`. Same-time censoring after a failure is reflected in the next risk count. There are no entries or missing failure rows.
- Counts refer to distinct sequences of aggregate pairs. Unit identities, precise withdrawal times and withdrawals after the last event are outside the model. Carry the last step to the horizon. Interpret RMST only over a defensible follow-up interval.
- The report uses reduced fractions, decimal count strings and zero-based row indices. `best` minimises the largest remaining bucket after one risk lookup. `first` is the earliest ambiguous risk. Both are null if none vary. A count of zero identifies the first impossible prefix at `failedAt`. Invalid input and work limits raise errors and produce no partial bounds.

This measures ambiguity under the stated rounding assumptions. It gives neither probabilities nor confidence intervals. Coarse tables can exceed the search budget even within the size limits. See [methods, counterexamples, data and timings](REPORT.md).

## Reproduce

```sh
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

The first command needs only Node and Python 3.10+ with its standard library. Use `ORACLE=0` for a Node-only smoke test. The full Linux check requires Chromium at /usr/bin/chromium or the path set in CHROMIUM. The locked npm packages are for browser testing only. Results go to dist/. [Acceptance criteria](ACCEPTANCE.md) · [MIT licence](LICENSE)

## 简体中文

70 台柴油机风扇的寿命记录里有 10 个失效时刻。把可靠性百分数保留一位小数并隐藏计数后，仍有 **308 种**符合整张表的记录。如果只能补查一次，建议查第 1,600 小时失效前的在险设备数。任何答案都能将候选压到 94 种以内。先查最早出现歧义的行，最多会剩 214 种。

运行 `node cli.mjs --fans` 即可离线复现。将输出保存为 JSON 后，用 `node cli.mjs --verify fans-report.json` 重新计算核对。运行 `node cli.mjs nist.json` 可查看 20 台设备教学示例的 4 种可能记录及两条达到面积端点的完整记录。命令行仅需 Node 24.2+ 或 22.18+ 的 22.x 版本。

在项目目录执行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 [本地页面](http://127.0.0.1:8000/) 后切换中文。点击“放大差异”，用滑块或方向键查看事件。选风扇数据，查看第 1,600 小时的分布，应用 65 台，再填入原始计数，候选数依次为 308、94、1。可以撤销、重置或下载报告。数据在浏览器内计算，下载文件含完整输入。

自定义 JSON 格式见上。初始设备 1–120 台，1–40 个失效时刻，以严格递增的正整数小时表示，截止时间最多 1,000,000 小时。百分数使用字符串，保留 0–3 位小数，四舍五入。末尾的零会改变含义。在险数和同时失效数填正整数，未知填 null。每行都有失效，期间无新增设备或遗漏的失效。与失效同时发生的删失计入下一次之前的退出。

每组在险数和失效数序列只计一次，无法推断个体身份、具体退出时刻或最后一次失效后的退出。限定平均生存时间是阶梯曲线延续到截止时刻的面积。上下界只表示取整造成的歧义，没有概率或置信水平含义。即使输入规模合规，粗精度数据也可能超出预算，此时程序拒绝给出部分结果。复现命令见上，完整校验使用 Python 标准库、锁定的浏览器测试依赖及 Chromium。详见[技术报告](REPORT.md)和 [MIT 许可](LICENSE)。
