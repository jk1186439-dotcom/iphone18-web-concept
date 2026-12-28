export function calc(a:number,op:string,b:number):number{ switch(op){case '+':return a+b;case '-':return a-b;case '×':return a*b;case '÷': if(b===0) throw new Error('除数不能为零'); return a/b; default:return b} }
export const fmt=(n:number)=>{ if(!Number.isFinite(n)) throw new Error('结果超出范围');
  if(n!==0&&(Math.abs(n)>=1e12||Math.abs(n)<1e-9)) return n.toExponential(6).replace(/\.?0+e/,'e');
  const r=Math.round(n*1e10)/1e10; return String(r) };
