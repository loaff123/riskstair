import assert from 'node:assert/strict'
import {solve, number} from '../engine.mjs'
import {nist,tied,broken} from '../examples.mjs'
import {verify} from '../cli.mjs'
import {overflow,merges} from './cases.mjs'

const input=structuredClone(nist)
const r=solve(input)
input.rows[0].risk=1
assert.ok(verify(r))
assert.deepEqual([r.count,r.first,r.best,r.greedy,r.low.area,r.high.area],
  ['4',2,4,null,'4277247/26180','306057/1870'])
assert.equal(number('1/8'),0.125)
assert.equal(number('1'),1)
assert.deepEqual(r.low.events.map(e=>e.risk),[20,19,17,16,14,11])
assert.deepEqual(r.steps[4].risks,[{value:14,count:'2'},{value:15,count:'2'}])
assert.equal(r.steps[2].worst,'3')
for (const data of [nist,tied,merges]) {
  const report=solve(data)
  for (const [i,step] of report.steps.entries()) {
    for (const key of ['risks','fails']) {
      const total=step[key].reduce((s,b)=>s+BigInt(b.count),0n)
      assert.equal(String(total),report.count)
      if (data===merges) continue
      for (const {value,count} of step[key]) {
        const x=structuredClone(data)
        x.rows[i][key.slice(0,-1)]=value
        assert.equal(solve(x).count,count)
      }
    }
  }
}
assert.equal(solve(merges).count,'93180')
assert.equal(solve(broken).failedAt,2)
const one=(percent,n=8)=>({units:n,horizon:3,rows:[{time:1,risk:n,fail:1,percent}]})
assert.equal(solve(one('88')).low.area,'11/4')
assert.equal(solve(one('88.0')).count,'0')
assert.equal(solve(one('87')).count,'0')
assert.equal(solve(one('0',1)).high.area,'1')
for (const bad of [null,{},[],{...nist,tag:1},{...nist,units:121},{...nist,horizon:180},
  {...nist,rows:[]},{...nist,rows:Array(41).fill(nist.rows[0])},{...nist,rows:[...nist.rows,nist.rows[0]]},
  ...['', '1e1','-0','00','97.',' 95','100.001','95.0000',95,false,null].map(p=>one(p)),
  ...[{risk:0},{time:1.5},{fail:'1'},{fail:21},{risk:true},{risk:undefined},{x:1}].map(p=>
    ({...nist,rows:[{...nist.rows[0],...p}]}))]) assert.throws(()=>solve(bad),/INVALID:/)
assert.throws(()=>solve(overflow),/LIMIT:/)
for (const damage of [x=>x.count='3',x=>x.best=2,x=>x.high.area='164',
    x=>x.steps[3].risks[0].count='2',x=>x.low.events[2].removed=0]) {
  const damaged=structuredClone(r)
  damage(damaged)
  assert.equal(verify(damaged),false)
}
console.log('PASS: snapshot, witnesses, bucket conditioning, merged paths, decimal precision, bounds, invalid inputs, 100x20 limit and five replay mutations')
