export interface KV { get(k:string):string|null; set(k:string,v:string):void; remove(k:string):void; persistent:boolean }
export function createStorage(): KV {
  try { const t='phone18:__t'; localStorage.setItem(t,'1'); localStorage.removeItem(t);
    return { persistent:true, get:k=>localStorage.getItem(k), set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}, remove:k=>localStorage.removeItem(k) };
  } catch { const m=new Map<string,string>(); return { persistent:false, get:k=>m.get(k)??null, set:(k,v)=>{m.set(k,v)}, remove:k=>{m.delete(k)} }; }
}
export const loadJSON=<T,>(s:KV,k:string,f:T):T=>{ try{const v=s.get(k); return v?JSON.parse(v) as T:f}catch{return f} };
export const saveJSON=(s:KV,k:string,v:unknown)=>s.set(k,JSON.stringify(v));
