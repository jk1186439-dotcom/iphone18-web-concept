import { isValidISODate } from './datetime';

// 主屏小组件纯函数（round24）：日历小组件取「今日优先、否则最近未来」一条日程
export interface WidgetEvent { id: string; date: string; title: string }

// 今日多条取录入序第一条（事件只有日期无时间，不分时段）；过去与非法日期排除；同日保持原序稳定
export function pickNextEvent<T extends WidgetEvent>(events: readonly T[] | null | undefined, todayISO: string): T | null {
  if (!Array.isArray(events) || !isValidISODate(todayISO)) return null;
  let best: T | null = null;
  for (const e of events) {
    if (!e || !isValidISODate(e.date) || e.date < todayISO) continue;
    if (!best || e.date < best.date) best = e; // 严格小于才替换：同日保留先录入者
  }
  return best;
}

export function eventWhen(dateISO: string, todayISO: string): string {
  if (!isValidISODate(dateISO) || !isValidISODate(todayISO)) return '';
  if (dateISO === todayISO) return '今天';
  const [y, m, d] = dateISO.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = todayISO.split('-').map(Number) as [number, number, number];
  const diff = Math.round((new Date(y, m - 1, d).getTime() - new Date(ty, tm - 1, td).getTime()) / 86400000);
  if (diff === 1) return '明天';
  return `${m}月${d}日`;
}
