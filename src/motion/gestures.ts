export function onSwipe(el:HTMLElement,cb:(d:string)=>void){ let x=0,y=0; el.addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY});
  el.addEventListener('pointerup',e=>{ const dx=e.clientX-x,dy=e.clientY-y; if(Math.max(Math.abs(dx),Math.abs(dy))<42)return; cb(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up')); }); }
export function onLongPress(el:HTMLElement,cb:()=>void,ms=450){ let t=0; el.addEventListener('pointerdown',()=>{t=window.setTimeout(cb,ms)}); ['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(t))); }
