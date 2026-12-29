import {solve, number} from './engine.mjs'
import {nist, tied, broken, fans, observed} from './examples.mjs'

const $ = id => document.getElementById(id)
const examples = {nist, tied, broken, fans}
const labels = [...document.querySelectorAll('[data-zh]')].map(el => [el, el.textContent])
const history = []
let zh = false, report, baseline, saved, magnified = false, selected = 0
const t = (en, cn) => zh ? cn : en
const h = x => x + t(' h', ' 小时')
const percent = q => (number(q)*100).toFixed(4) + '%'
const say = (id, value) => { $(id).textContent = value }

function protect() {
  const dirty = $('json').value !== saved
  $('dirty').hidden = !dirty
  for (const id of ['example','download','lookup','risk','reveal']) $(id).disabled = dirty
  $('apply').disabled = dirty || report.best === null
  $('undo').disabled = $('reset').disabled = dirty || !history.length
  $('discard').disabled = !dirty
}
function accept(next, fresh = false) {
  const focus = document.activeElement
  say("notice","")
  report = next
  if (fresh) {
    history.length = 0
    baseline = next
  }
  saved = JSON.stringify(report.input,null,2)
  $('json').value = saved
  say('error','')
  selected = report.best ?? report.failedAt ?? 0
  render()
  if (['apply','reveal','undo','reset'].includes(focus.id) && (focus.disabled || focus.hidden)) {
    const heading = document.querySelector('#advice h2')
    heading.tabIndex = -1
    heading.focus()
  }
}
function observe(change) {
  const input = structuredClone(report.input)
  change(input.rows)
  let next
  try {
    next = solve(input)
  } catch (err) {
    if (!err.message.startsWith('LIMIT:')) throw err
    say('notice',t('Lookup exceeded the search limit. Results are unchanged.', '本次查档超出计算上限，仍显示上次的结果。'))
    return
  }
  history.push(report)
  accept(next)
}

$('example').onchange = () => accept(solve(examples[$('example').value]), true)
$('json').oninput = () => {
  say('error','')
  protect()
}
$('discard').onclick = () => {
  $('json').value = saved
  say('error','')
  protect()
}
$('run').onclick = () => {
  try {
    const next = solve(JSON.parse($('json').value))
    if ($('json').value !== saved) {
      $('example').value = 'custom'
      accept(next, true)
    }
    $('editor').open = false
    document.querySelector('summary').focus()
  } catch (err) {
    const message = err instanceof SyntaxError ? t('Check JSON syntax. ', '请检查 JSON 语法。') + err.message
      : err.message.startsWith('LIMIT:') ? t('LIMIT: Search stopped. Add known risk or failure counts, or use more precise published percentages if available.', 'LIMIT: 超出计算上限。请补充已知的在险数或失效数，如有更精确的已公布百分数，也可使用。')
      : t('Check the input. ', '请检查输入值。') + err.message
    say('error',message)
    $('json').focus()
  }
}
window.addEventListener('beforeunload', event => {
  if ($('json').value !== saved) {
    event.preventDefault()
    event.returnValue = true
  }
})
$('lang').onclick = () => {
  zh = !zh
  document.documentElement.lang = zh ? 'zh-Hans' : 'en'
  document.title = t('RiskStair · Reliability reconstruction','RiskStair · 可靠性重建')
  for (const [el,en] of labels) el.textContent = t(en,el.dataset.zh)
  $('lang').lang = t('zh-Hans','en')
  say('lang',t('中文','English'))
  render(true)
}
$('download').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  link.download = 'riskstair-report.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),10000)
}
$('apply').onclick = () => observe(rows => rows[$('lookup').value].risk = +$('risk').value)
$('reveal').onclick = () => observe(rows => rows.forEach((row,i) => {
  [row.risk,row.fail] = observed[$('example').value][i]
}))
$('undo').onclick = () => accept(history.pop())
$('reset').onclick = () => accept(baseline,true)
$('lookup').onchange = () => {
  selected = +$('lookup').value
  updateRisk()
  draw()
}
$('risk').onchange = prediction

function prediction() {
  const left = report.steps[$('lookup').value].risks.find(r => r.value === +$('risk').value).count
  say('prediction',t('Would retain '+left+' of '+report.count+' histories.', '将保留 '+left+' / '+report.count+' 条记录。'))
}
function updateRisk(keep = false) {
  const choice = $('risk').value
  const step = report.steps[$('lookup').value]
  $('risk').replaceChildren(...step.risks.map(r => new Option(r.value,r.value)))
  if (keep) $('risk').value = choice
  prediction()
}
function advice(keep) {
  const {best,first,steps,input:{rows},count} = report
  $('options').hidden = best === null && !history.length
  for (const el of document.querySelectorAll('.fields,#prediction,#apply')) el.hidden = best === null
  if (best === null) {
    for (const id of ['risk','lookup','prediction']) say(id,'')
    say('reason',count === '0' ? t('Correct the input or choose a different dataset.','请修改输入或选择其他数据集。')
      : count === '1' ? t('One history fits. All risk and failure counts are determined.','只有一条可行记录。在险数和失效数均已确定。')
      : t('All risk counts are known. Check failure counts to distinguish the remaining histories.','在险数均已确定。请查询失效数来区分剩余记录。'))
    return
  }
  const time = h(rows[best].time), worst = steps[best].worst
  const comparison = first === best ? t(' This is the first ambiguous risk count.','这是首个在险数不确定的事件。')
    : t(' The first uncertain count at '+h(rows[first].time)+' could leave '+steps[first].worst+'.','若先查首个不确定的事件（'+h(rows[first].time)+'），最多剩 '+steps[first].worst+' 条。')
  say('reason',t('Check '+time+' to leave at most '+worst+(worst === '1' ? ' history.' : ' histories.'), '建议查询 '+time+' 的在险数，最多剩 '+worst+' 条记录。')+comparison)
  const choice = $('lookup').value
  $('lookup').replaceChildren()
  steps.forEach((s,i) => {
    if (s.risks.length > 1) $('lookup').add(new Option(h(rows[i].time)+(i === best ? t(' · Best',' · 推荐') : ''),i))
  })
  $('lookup').value = keep ? choice : best
  updateRisk(keep)
}

function table() {
  const {low,high,input:{rows},greedy} = report
  const group = [t('Withdrew','退出'),t('At risk','在险'),t('Failed','失效'),t('Survival','可靠性')]
  const heads = [t('Hour','小时'),t('Reported','公布值'),t('Risk / Fail','在险 / 失效'),...group,...group]
  $('headings').innerHTML = heads.map(s => '<th scope="col">'+s+'</th>').join('')
  const fields = e => [e.removed,e.risk,e.fail,percent(e.s)]
  const body = $('witness').tBodies[0]
  body.replaceChildren()
  rows.forEach((r,i) => {
    const row = body.insertRow()
    const th = document.createElement('th')
    th.scope = 'row'
    th.textContent = r.time
    row.append(th)
    const cells = [r.percent+'%', (r.risk ?? '–')+' / '+(r.fail ?? '–'),...fields(low.events[i]),...fields(high.events[i])]
    cells.forEach(v => row.insertCell().textContent = v)
    row.onclick = () => { selected = i; draw() }
  })
  say('low',low.area)
  say('high',high.area)
  say('greedy',greedy ? t('Choosing the closest percentage at each step gives an RMST of '+h(number(greedy.area).toFixed(4))+'.','逐步选取最接近公布值的方案，所得 RMST 为 '+h(number(greedy.area).toFixed(4))+'。')
    : t('Choosing the closest percentage at each step reaches a dead end despite a feasible full history.','逐步选取最接近公布值的方案会中途失败，但仍存在完整的可行记录。'))
}

function render(keep = false) {
  const {input:{rows,units,horizon},count,low,high,failedAt} = report
  say('count',count)
  say('info',t(units+' starting units  ·  '+rows.length+' events  ·  '+h(horizon)+' horizon', '初始 '+units+' 台  ·  '+rows.length+' 次事件  ·  截止 '+h(horizon)))
  const ok = count !== '0'
  document.querySelector('.segmented').hidden = !ok
  for (const id of ['feasible','bounds','records']) $(id).hidden = !ok
  say('conflict','')
  if (!ok) {
    const time = h(rows[failedAt].time)
    say('conflict',t('No history can reach row '+(failedAt+1)+' at '+time+'. Check its reported percentage, risk and failure counts against all preceding events.','没有记录能满足第 '+(failedAt+1)+' 行（'+time+'）的条件。请核对该行百分数、在险数和失效数与此前事件是否相符。'))
    for (const id of ['low','high','hours','chart','selected','reading','greedy']) say(id,'')
    $('witness').tBodies[0].replaceChildren()
  } else {
    say('metric',t('Restricted mean survival time (RMST)','限定平均生存时间（RMST）'))
    const a = number(low.area).toFixed(4), b = number(high.area).toFixed(4)
    say('hours',h(low.area === high.area ? a : a+' – '+b))
    const dataset = $('example').value
    const original = observed[dataset]
    $('reveal').hidden = !original || rows.every((r,i) => r.risk === original[i][0] && r.fail === original[i][1])
    const source = dataset === 'nist' ? t('NIST/SEMATECH e-Handbook §8.2.1.5, rounded here to whole percentages.', 'NIST/SEMATECH 电子手册 §8.2.1.5 示例，百分数已取整。')
      : dataset === 'fans' ? t('Diesel engine fans · R survival::genfan. We rounded percentages to one decimal and hid both counts. Same-hour withdrawals follow failures.', '柴油机风扇寿命数据来自 R survival::genfan。百分数保留一位小数，隐藏在险数及失效数。同一小时先计失效，再计退出。') : ''
    say('source',source ? source + t(' Original counts replace any trial lookups.','原始计数将替换试填值。') : '')
    table()
    draw()
  }
  advice(keep)
  protect()
  say('status',ok ? count+' '+$('count').previousElementSibling.textContent+' · '+$('hours').textContent : $('conflict').textContent)
}

const plot = $('chart')
$('step').oninput = () => { selected = +$('step').value-1; draw() }
$('curve').onclick = () => { magnified = false; draw() }
$('zoom').onclick = () => { magnified = true; draw() }
function margins(horizon) {
  const left = magnified ? 62 : 45
  const right = horizon >= 100000 ? 31 : 22
  return {left, width:plot.clientWidth-left-right}
}
plot.onclick = event => {
  const {rows,horizon} = report.input
  const {left,width} = margins(horizon)
  const target = (event.clientX-plot.getBoundingClientRect().left-left)/width*horizon
  selected = rows.reduce((i,r,j) => Math.abs(r.time-target) < Math.abs(rows[i].time-target) ? j : i,0)
  draw()
}

function distribution() {
  if (!report.low || !$('distribution').open) return
  const step = report.steps[selected]
  say('span',h(report.input.rows[selected].time) + t(' · Survival ',' · 可靠性 ') + percent(step.minS) + ' – ' + percent(step.maxS))
  for (const id of ['risks','fails']) {
    $(id).replaceChildren(...step[id].map(({value,count})=>{
      const li = document.createElement('li')
      const bar = document.createElement('i')
      bar.style.width = (100 * Number(count) / Number(report.count)) + '%'
      li.append(String(value),bar,t(count+(count==='1'?' history':' histories'),count+' 条'))
      return li
    }))
  }
}
$('distribution').ontoggle = distribution

function draw() {
  if (!report?.low) return
  const {low,high,input:{rows,horizon}} = report
  const w = plot.clientWidth, height = plot.clientHeight
  if (!w || !height) return
  $('curve').setAttribute('aria-pressed',String(!magnified))
  $('zoom').setAttribute('aria-pressed',String(magnified))
  const r = rows[selected]
  $('step').max = rows.length
  $('step').value = selected+1
  $('step').setAttribute('aria-valuetext',h(r.time))
  say('selected',h(r.time))
  Array.from($('witness').tBodies[0].rows).forEach((row,i) => row.classList.toggle('active',i === selected))
  const s1 = percent(low.events[selected].s), s2 = percent(high.events[selected].s)
  say('reading', t('Reported ','公布值 ')+r.percent+'%  ·  '+t('Min area ','最小面积 ')+s1+'  ·  '+t('Max area ','最大面积 ')+s2)
  // Show the endpoint histories, relative to the displayed staircase in magnified mode.
  const values = endpoint => endpoint.events.map((e,i) => number(e.s)*100-(magnified ? +rows[i].percent : 0))
  const a = values(low), b = values(high)
  const reported = rows.map(row => magnified ? 0 : +row.percent)
  const bottom = height-40, top = 35
  const extent = Math.max(...[...a,...b].map(Math.abs),.0005)
  const upper = magnified ? Math.ceil(extent*10000)/10000 : 100
  const lower = magnified ? -upper : Math.min(95,Math.floor(Math.min(...a,...b,...reported)/5)*5)
  const {left,width} = margins(horizon)
  const x = time => left + time/horizon*width
  const y = value => top+(upper-value)/(upper-lower)*(bottom-top)
  const start = magnified ? 0 : 100
  const path = values => 'M'+left+' '+y(start)+rows.map((r,i) => 'H'+x(r.time)+'V'+y(values[i])).join('')+'H'+x(horizon)
  const axis = magnified ? t('Difference from reported (pp)','与公布值之差（百分点）') : t('Survival (%)','可靠性（%）')
  const xlabel = t('Hours','小时')
  let svg = '<svg role="img" aria-label="'+axis+'" viewBox="0 0 '+w+' '+height+'">'
  svg += '<defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#476ef4" stop-opacity=".17"/><stop offset="1" stop-color="#476ef4" stop-opacity=".025"/></linearGradient></defs>'
  const text = (x,y,s,anchor='middle') => '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+s+'</text>'
  svg += text(0,16,axis,'start') + text((left+x(horizon))/2,height-2,xlabel)
  const divisions = magnified ? 4 : (upper-lower)%4 === 0 ? 4 : 5
  for (let i=0; i<=divisions; i++) {
    const value = upper-(upper-lower)*i/divisions
    svg += '<path stroke="'+(value === 0 ? '#94a1ba' : '#dce3ed')+'" d="M'+left+' '+y(value)+'H'+x(horizon)+'"/>'
    svg += text(left-7,y(value)+4,+value.toFixed(5),'end')
  }
  const n = Math.min(horizon,Math.max(1,Math.floor(width/(horizon>9999 ? 75 : 55))))
  const ticks = [10,8,6,5,4,3,2].find(k => k<=n && horizon%k===0) || n
  for (let i=0; i<=ticks; i++) {
    const v = Math.round(horizon*i/ticks)
    svg += text(x(v),bottom+19,v)
  }
  if (!magnified) svg += '<path fill="url(#fill)" d="'+path(a)+'V'+bottom+'H'+left+'Z"/>'
  const marker = x(r.time)
  svg += '<path d="M'+marker+' '+top+'V'+bottom+'" stroke="#63749c" stroke-dasharray="3 4"/>'
  svg += '<path fill="none" d="'+path(a)+'" stroke="#2c50cd" stroke-width="3"/>'
  svg += '<path fill="none" d="'+path(b)+'" stroke="#bf4b12" stroke-width="2.5" stroke-dasharray="7 4"/>'
  rows.forEach((row,i) => {
    svg += '<circle cx="'+x(row.time)+'" cy="'+y(reported[i])+'" r="'+(i === selected ? 5.5 : 3.5)+'" stroke="#44526a" stroke-width="2" fill="white"/>'
  })
  distribution()
  plot.innerHTML = svg+'</svg>'
}
new ResizeObserver(draw).observe(plot)
accept(solve(nist),true)
