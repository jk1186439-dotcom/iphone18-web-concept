export const progressPct=(cur:number,total:number)=>total<=0?0:Math.min(100,Math.max(0,cur/total*100));
// 进度条呈现单点：scaleX 不触发 layout；clamp 0..1，圆角由外层 overflow:hidden 裁剪
export const barScale=(pct:number)=>`scaleX(${Math.min(1,Math.max(0,(Number.isFinite(pct)?pct:0)/100))})`;
export const setBar=(el:HTMLElement|null|undefined,pct:number)=>{ if(el) el.style.transform=barScale(pct); };
