export function calc(a:number,op:string,b:number):number{ switch(op){case '+':return a+b;case '-':return a-b;case '×':return a*b;case '÷': if(b===0) throw new Error('除数不能为零'); return a/b; default:return b} }
export const fmt=(n:number)=>{ const r=Math.round(n*1e10)/1e10; return String(r) };
