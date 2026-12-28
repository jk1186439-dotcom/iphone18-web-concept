export const progressPct=(cur:number,total:number)=>total<=0?0:Math.min(100,Math.max(0,cur/total*100));
