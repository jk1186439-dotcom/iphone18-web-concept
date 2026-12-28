export const spring=(el:HTMLElement,from:string,to:string,dur=380)=>el.animate([{transform:from,opacity:.4},{transform:to,opacity:1}],{duration:dur,easing:'cubic-bezier(.22,1.36,.36,1)'});
