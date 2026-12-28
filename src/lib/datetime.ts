// 本地日期工具：禁止用 toISOString().slice(0,10) 取“今天”（那是 UTC 日期，本地凌晨会错一天）
export function localISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function isValidISODate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d); // 2025-13-40 会被规范化，拼回不等即非法
  return localISO(dt) === s;
}
// 存储永远摄氏，°F 只在显示层换算一次取整，避免来回切换舍入漂移
export function formatTemp(celsius: number, unit: 'C' | 'F'): number {
  return unit === 'F' ? Math.round(celsius * 9 / 5 + 32) : Math.round(celsius);
}
export function dayLabel(date: Date, todayISO: string, tomorrowISO: string): string {
  const iso = localISO(date);
  if (iso === todayISO) return '今天';
  if (iso === tomorrowISO) return '明天';
  return '周' + '日一二三四五六'[date.getDay()];
}
