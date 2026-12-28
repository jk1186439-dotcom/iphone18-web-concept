export function onSwipe(el:HTMLElement,cb:(d:string,e:PointerEvent)=>void){ let x=0,y=0,armed=false; el.addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY;armed=true});
  el.addEventListener('pointerup',e=>{ if(!armed)return; armed=false; const dx=e.clientX-x,dy=e.clientY-y; if(Math.max(Math.abs(dx),Math.abs(dy))<42)return; cb(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'),e); }); }
export function onLongPress(el:HTMLElement,cb:()=>void,ms=450){ let t=0,x=0,y=0; el.addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY;t=window.setTimeout(cb,ms)});
  el.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-x,e.clientY-y)>10) clearTimeout(t); }); // 移动超容差取消，与拖拽竞争时让拖拽赢
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(t))); }
