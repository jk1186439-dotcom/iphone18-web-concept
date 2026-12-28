// 本地 Mock 浏览器地址归一化：只接受 concept:// 或裸词，绝不请求外部网络
export type NormResult = { ok: true; url: string } | { ok: false; error: string };

export function normalizeBrowserUrl(raw: string): NormResult {
  const s = raw.trim();
  if (!s) return { ok: true, url: 'concept://home' };
  if (s.length > 120) return { ok: false, error: '地址过长（上限 120 字符）' };
  if (/\s/.test(s)) return { ok: false, error: '地址不能包含空格' };
  if (/[<>"'`\\]/.test(s)) return { ok: false, error: '地址包含非法字符' };
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  if (scheme && scheme[1]!.toLowerCase() !== 'concept') {
    return { ok: false, error: '本地 Mock 不请求外部网络，仅支持 concept:// 地址' };
  }
  const rest = scheme ? s.slice(scheme[0].length) : s;
  const body = scheme ? rest.replace(/^\/\//, '') : rest;
  if (scheme && !rest.startsWith('//')) return { ok: false, error: '地址格式应为 concept://名称' };
  const m = /^([a-z0-9][a-z0-9.-]*[a-z0-9]|[a-z0-9])(\/.*)?$/i.exec(body);
  if (!m) return { ok: false, error: '地址格式应为 concept://名称' };
  return { ok: true, url: `concept://${m[1]!.toLowerCase()}${m[2] ?? ''}` };
}

export function browserTitle(url: string): string {
  if (url.includes('weather')) return '🌤️ 概念天气页';
  if (url.includes('design')) return '🎨 设计实验室';
  if (url === 'concept://home') return '🏠 概念主页';
  return '🧩 概念页面';
}
