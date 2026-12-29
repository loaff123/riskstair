// Whole-percent rounding of the NIST/SEMATECH handbook 8.2.1.5 worked example.
export const nist = {
  units:20, horizon:200,
  rows:[10,32,56,98,122,181].map((time,i)=>({
    time, percent:['95','90','85','79','74','67'][i], risk:null, fail:1
  }))
}
export const tied = {
  units:10, horizon:40,
  rows:['80','60','40'].map((percent,i)=>({time:10*(i+1),percent,risk:null,fail:null}))
}
export const broken = structuredClone(nist)
broken.rows[2].risk = 16

// Derived product-limit percentages from survival::genfan. See tests/fans.py.
export const fans = {
  units:70, horizon:11500,
  rows:[450,1150,1600,2070,2080,3100,3450,4600,6100,8750].map((time,i)=>({
    time, percent:['98.6','95.7','94.2','90.8','89.1','87.2','85.2','82.7','79.5','70.7'][i],
    risk:null, fail:null
  }))
}
export const observed = {
  nist:[[20,1],[19,1],[17,1],[16,1],[14,1],[11,1]],
  fans:[[70,1],[68,2],[65,1],[55,2],[53,1],[47,1],[45,1],[34,1],[26,1],[9,1]]
}
