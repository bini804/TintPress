'use strict';
// Compare completed files, not theoretical bits per pixel. Discard dominated
// variants and retain only the lowest-error feasible encoding.
function fitBudget(engine,input,budget,progress=()=>{}){
  if(!Number.isInteger(budget)||budget<1||budget>10000)
    throw Error('Enter a whole budget from 1 to 10000 KiB.');
  const trials=[];
  let winner=null;
  for(const count of [2,4,8,16]){
    const result=engine.quantize({...input,count});
    const png=engine.encode(result);
    const row={count,colors:result.palette.length,bytes:png.length,error:result.rmse};
    trials.push(row);
    progress(row);
    if(row.bytes>budget*1024)continue;
    if(!winner || row.error<winner.rmse || (row.error===winner.rmse && row.bytes<winner.png.length))
      winner={png,palette:result.palette,rmse:row.error,count};
  }
  if(!winner){
    const minimum=Math.ceil(Math.min(...trials.map(r=>r.bytes))/1024);
    throw Error('No palette fits. Try at least '+minimum+' KiB or a smaller image.');
  }
  return {...winner,trials};
}
if(typeof module!=='undefined')module.exports=fitBudget;
