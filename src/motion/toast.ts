export function toast(msg:string,action?:{label:string,fn:()=>void}){ document.querySelector('.toast')?.remove(); const t=document.createElement('div'); t.className='toast'; t.setAttribute('role','status'); t.innerHTML=`<span></span>`; t.querySelector('span')!.textContent=msg;
  if(action){ const b=document.createElement('button'); b.textContent=action.label; b.onclick=()=>{action.fn();t.remove()}; t.append(b); }
  document.body.append(t); requestAnimationFrame(()=>t.classList.add('show')); setTimeout(()=>{t.classList.remove('show');setTimeout(()=>t.remove(),300)},3200); }
