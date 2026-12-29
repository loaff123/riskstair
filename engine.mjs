// All eligible future risks are strictly smaller than every earlier denominator.
// Thus N! is a common denominator, including after the next transition.
const invalid = field => { throw Error('INVALID: ' + field) }
function keys(obj, names, field) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.keys(obj).length !== names.length || !names.every(k=>Object.hasOwn(obj,k)))
    invalid(field)
}
function integer(v, min, max, field) {
  if (!Number.isInteger(v) || v<min || v>max) invalid(field)
}
function validate(input) {
  keys(input,['units','horizon','rows'],'input')
  const {units,horizon,rows} = input
  integer(units,1,120,'units')
  integer(horizon,1,1000000,'horizon')
  if (!Array.isArray(rows) || !rows.length || rows.length>40) invalid('rows')
  let last=0
  for (const [i,row] of rows.entries()) {
    const path='rows['+i+']'
    keys(row,['time','percent','risk','fail'],path)
    integer(row.time,last+1,horizon,path+'.time')
    last=row.time
    for (const k of ['risk','fail']) if (row[k]!==null) integer(row[k],1,units,path+'.'+k)
    const p=row.percent
    if (typeof p!=='string' || p.length>7 || !/^(0|[1-9]\d{0,2})(\.\d{1,3})?$/.test(p) || Number(p)>100)
      invalid(path+'.percent')
  }
}
function fraction(n,d) {
  let a=n,b=d
  while (b) [a,b]=[b,a%b]
  return a===d ? String(n/d) : (n/a)+"/"+(d/a)
}
export function number(q) {
  const [n,d=1]=q.split('/')
  return Number(n)/Number(d)
}
const abs = n => n<0n ? -n : n
function check(limit) {
  if (limit) throw Error('LIMIT: Too many alternatives. Add known risk or failure counts, or use more precise published values if available.')
}
function buckets(hist) {
  return Array.from(hist,([value,count])=>({value,count:String(count)})).sort((a,b)=>a.value-b.value)
}

export function solve(input) {
  validate(input)
  return search(structuredClone(input),{states:0,edges:0,probes:0,pruned:0},true)
}
function search(input,work,lookAhead) {
  const {units,horizon,rows}=input
  let scale=1n
  for (let i=2n;i<=units;i++) scale*=i
  const q=n=>fraction(n,scale)
  const start=BigInt(rows[0].time)*scale
  const root={left:units,s:scale,ways:1n,suffix:0n,low:start,high:start}
  check(++work.states>60000)
  const final=rows.at(-1).percent
  const target=(2n*BigInt(final.replace('.',''))-1n)*scale
  const factor=200n*10n**BigInt(final.split('.')[1]?.length??0)
  let remaining=rows.reduce((sum,row)=>sum+(row.fail??1),0)
  let nodes=[root], greedyNode=root
  const layers=[], greedyPath=[]
  for (const [i,row] of rows.entries()) {
    const width=BigInt((rows[i+1]?.time??horizon)-row.time)
    const v=BigInt(row.percent.replace('.',''))
    const m=100n*10n**BigInt(row.percent.split('.')[1]?.length??0)
    const lower=(2n*v-1n)*scale, upper=(2n*v+1n)*scale
    const next=new Map(), edges=[]
    let choice=null, distance
    for (const from of nodes) {
      // Even with no further withdrawals, at least remaining units must fail.
      // Keep the greedy walk unpruned so the baseline sees no future information.
      if (lookAhead && from!==greedyNode && (from.left<remaining ||
          factor*from.s*BigInt(from.left-remaining)<target*BigInt(from.left))) {
        work.pruned++
        continue
      }
      // With at least d failures, the post-event value cannot exceed
      // base * (1 - d / risk). With a known d this is also a lower bound.
      const base=2n*m*from.s
      if (!from.left || base<=lower) continue
      const d=row.fail??1, loss=base*BigInt(d)
      const need=(loss-1n)/(base-lower)+1n
      let end=Math.min(from.left,row.risk??units)
      if (need>BigInt(end)) continue
      if (row.fail!==null && base>upper) {
        const cap=(loss-1n)/(base-upper)
        if (cap<BigInt(end)) end=Number(cap)
      }
      for (let risk=Math.max(d,Number(need),row.risk??1);risk<=end;risk++) {
        check(++work.probes>1500000)
        const unit=from.s/BigInt(risk)
        let first=risk-d, last=first
        if (row.fail===null) {
          // Invert the half-open rounding interval for integer survivors.
          const step=2n*m*unit
          first=lower<=0n ? 0 : Number((lower+step-1n)/step)
          const hi=(upper-1n)/step
          last=hi>=BigInt(risk) ? risk-1 : Number(hi)
        }
        for (let left=first;left<=last;left++) {
          check(++work.edges>150000)
          const s=unit*BigInt(left), id=left+':'+s
          let to=next.get(id)
          if (!to) {
            check(++work.states>60000)
            to={left,s,ways:0n,suffix:0n}
            next.set(id,to)
          }
          const edge={from,to,risk,fail:risk-left}
          edges.push(edge)
          to.ways+=from.ways
          const area=s*width
          if (!to.minEdge || from.low+area<to.low) {
            to.low=from.low+area
            to.minEdge=edge
          }
          if (!to.maxEdge || from.high+area>to.high) {
            to.high=from.high+area
            to.maxEdge=edge
          }
          if (from===greedyNode) {
            const error=abs(s*m-v*scale)
            if (!choice || error<distance || (error===distance &&
                (risk>choice.risk || (risk===choice.risk && edge.fail<choice.fail)))) {
              choice=edge
              distance=error
            }
          }
        }
      }
    }
    // Recheck infeasibility without pruning to locate the first empty prefix.
    // The two passes share one work budget.
    if (!edges.length && lookAhead && work.pruned) return search(input,work,false)
    if (!edges.length) return {input,count:'0',failedAt:i,steps:[],low:null,high:null,
      best:null,first:null,greedy:null,work}
    remaining-=row.fail??1
    layers.push(edges)
    nodes=next.values()
    greedyNode=choice?.to
    if (choice) greedyPath.push(choice)
  }

  let minNode,maxNode
  for (const node of nodes) {
    node.suffix=1n
    if (!minNode || node.low<minNode.low) minNode=node
    if (!maxNode || node.high>maxNode.high) maxNode=node
  }
  // A transition represents all independent combinations of its prefixes and suffixes.
  const steps=[]
  for (let i=layers.length-1;i>=0;i--) {
    const risks=new Map(), fails=new Map()
    let low=scale,high=0n,worst=0n
    for (const {from,to,risk,fail} of layers[i]) {
      if (!to.suffix) continue
      from.suffix+=to.suffix
      const count=from.ways*to.suffix
      risks.set(risk,(risks.get(risk)??0n)+count)
      fails.set(fail,(fails.get(fail)??0n)+count)
      if (risks.get(risk)>worst) worst=risks.get(risk)
      if (to.s<low) low=to.s
      if (to.s>high) high=to.s
    }
    steps[i]={risks:buckets(risks),fails:buckets(fails),minS:q(low),maxS:q(high),worst:String(worst)}
  }
  let first=null,best=null
  steps.forEach((step,i)=>{
    if (step.risks.length>1) {
      first??=i
      if (best===null || BigInt(step.worst)<BigInt(steps[best].worst)) best=i
    }
  })
  function witness(path) {
    let total=start
    const events=path.map(({from,to,risk,fail},i)=>{
      total+=to.s*BigInt((rows[i+1]?.time??horizon)-rows[i].time)
      return {risk,fail,removed:from.left-risk,s:q(to.s)}
    })
    return {area:q(total),events}
  }
  function trace(node,key) {
    const path=[]
    while (node!==root) {
      path.push(node[key])
      node=node[key].from
    }
    return witness(path.reverse())
  }
  return {input,count:String(root.suffix),failedAt:null,steps,low:trace(minNode,'minEdge'),
    high:trace(maxNode,'maxEdge'),best,first,greedy:greedyNode?witness(greedyPath):null,work}
}
