'use strict';
importScripts('engine.js','optimize.js');
onmessage=({data})=>{
  try{
    if(data.budget!==undefined){
      const winner=fitBudget(Press,data,data.budget,row=>postMessage({progress:row.count}));
      postMessage(winner,[winner.png.buffer]);
      return;
    }
    const result=Press.quantize(data);
    const png=Press.encode(result);
    postMessage({png,palette:result.palette,rmse:result.rmse},[png.buffer]);
  }catch(err){postMessage({error:err.message});}
};
