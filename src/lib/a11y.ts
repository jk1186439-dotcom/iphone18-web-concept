export function trapFocus(container:HTMLElement){ const els=[...container.querySelectorAll<HTMLElement>('button,input,[tabindex]')].filter(e=>!e.hasAttribute('disabled')); els[0]?.focus();
  const h=(e:KeyboardEvent)=>{ if(e.key!=='Tab'||!els.length)return; const first=els[0]!,last=els[els.length-1]!; if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()} else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()} };
  container.addEventListener('keydown',h); return ()=>container.removeEventListener('keydown',h); }
