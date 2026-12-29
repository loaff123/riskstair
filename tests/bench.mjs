import {solve} from '../engine.mjs'
import {nist} from '../examples.mjs'
import {series,merges} from './cases.mjs'
import assert from 'node:assert/strict'
import {cpus,arch,platform} from 'node:os'

// Direct path enumeration for the whole-percent benchmarks only.
// No factorial scaling, inverse bounds, pruning, or reuse of states.
function enumerate({units,rows}) {
  const labels=rows.map(r=>BigInt(r.percent))
  let count=0n, probes=0
  function visit(i,left,num,den) {
    if (i===rows.length) { count++; return }
    const {risk,fail}=rows[i]
    for (let r=risk??1;r<=Math.min(risk??left,left);r++) {
      const b=den*BigInt(r)
      for (let d=fail??1;d<=Math.min(fail??r,r);d++) {
        probes++
        const a=num*BigInt(r-d)
        if ((200n*a+b)/(2n*b)===labels[i]) visit(i+1,r-d,a,b)
      }
    }
  }
  visit(0,units,1n,1n)
  return {count:String(count),probes}
}
const cases={nist,stress:series(90,20),merges}
const results={}
for (const [name,data] of Object.entries(cases)) {
  const ref=enumerate(data), report=solve(data)
  assert.equal(report.count,ref.count)
  const ms={solve:[],enumerate:[]}
  for(let k=0;k<7;k++) {
    const order=k%2?[enumerate,solve]:[solve,enumerate]
    for (const fn of order) {
      const t=performance.now()
      const result=fn(data)
      ms[fn.name].push(+(performance.now()-t).toFixed(3))
      assert.equal(result.count,ref.count)
    }
  }
  const median=xs=>[...xs].sort((a,b)=>a-b)[3]
  results[name]={units:data.units,rows:data.rows.length,count:ref.count,work:report.work,
    enumerationPairs:ref.probes,medianMs:{solve:median(ms.solve),enumerate:median(ms.enumerate)},ms}
}
const peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({node:process.version,os:platform(),arch:arch(),cpu:cpus()[0].model,peakMiB,results},null,2))
assert.ok(results.stress.medianMs.solve<1000 && peakMiB<256)
