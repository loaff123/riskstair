// No withdrawals in the generating sequence. Hide risks and round to whole %.
export function series(units,length) {
  return {units,horizon:length+5,rows:Array.from({length},(_,i)=>({
    time:i+1,percent:String(Math.floor((200*(units-i-1)+units)/(2*units))),risk:null,fail:1
  }))}
}
export const overflow=series(100,20)
export const merges={units:80,horizon:10,rows:['80','60','40','20','0'].map(
  (percent,i)=>({time:i+1,percent,risk:null,fail:null}))}
