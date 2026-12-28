export interface Route { screen:string; app?:string; params:Record<string,string> }
export function parseRoute(hash:string):Route{
  const [path,q]=hash.replace(/^#\/?/,'').split('?'); const seg=(path||'lock').split('/').filter(Boolean);
  const params:Record<string,string>={}; new URLSearchParams(q||'').forEach((v,k)=>params[k]=v);
  if(seg[0]==='app'&&seg[1]) return {screen:'app',app:seg[1],params};
  const known=['lock','home','control-center','notification-center','app-switcher','settings'];
  return {screen:known.includes(seg[0]||'')?(seg[0] as string):'lock',params};
}
export const routeHash=(r:Route)=> r.screen==='app'?`#/app/${r.app}`:`#/${r.screen}`;
