export function watchFps(onEco:()=>void){ let frames=0,start=performance.now(),raf=0,dead=false;
  const loop=(t:number)=>{ if(dead)return; frames++; if(t-start>=3000){ const fps=frames/((t-start)/1000); if(fps<30) onEco(); frames=0; start=t; } raf=requestAnimationFrame(loop); };
  raf=requestAnimationFrame(loop); return ()=>{dead=true;cancelAnimationFrame(raf)} }
export const swipeDir=(dx:number,dy:number,threshold=48)=> Math.abs(dx)>Math.abs(dy)?(dx>threshold?'right':dx<-threshold?'left':null):(dy>threshold?'down':dy<-threshold?'up':null);
export const longPressMs=450;
