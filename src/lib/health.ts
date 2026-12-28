import { isValidISODate, localISO } from './datetime';

// 健康（本地模拟）：步数固定种子+手动增减，不随时间派生；同日一条就地改，不追加
export interface HealthDay { date: string; steps: number; water: number; sleepMin: number; heart: number }
export interface HealthState { goal: number; waterGoal: number; days: HealthDay[] }
export const STEPS_MAX = 100000, WATER_MAX = 10000, SLEEP_MAX = 1440;
const clampInt = (v: unknown, max: number) => Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v as number))) : 0;
export const validHeart = (v: unknown): number => // 0=未记录；30–220 合法；其余回未记录
  v === 0 ? 0 : (Number.isFinite(v) && (v as number) >= 30 && (v as number) <= 220 ? Math.round(v as number) : 0);
export function addDaysISO(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return localISO(new Date(y, m - 1, d + delta));
}
export function defaultHealth(today: string): HealthState { // 种子日期相对今天生成，防写死日期过期
  const seed: [number, number, number, number][] = [ // [steps, water, sleepMin, heart]，今天在首
    [6240, 1250, 452, 68], [9105, 1750, 478, 66], [7320, 1500, 430, 70], [11840, 2000, 501, 64],
    [5480, 1000, 405, 72], [8600, 1625, 465, 67], [10230, 1875, 489, 65]];
  return { goal: 8000, waterGoal: 2000,
    days: seed.map(([steps, water, sleepMin, heart], i) => ({ date: addDaysISO(today, -i), steps, water, sleepMin, heart })) };
}
const normGoal = (v: unknown, min: number, max: number, step: number, dflt: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round((v as number) / step) * step)) : dflt;
// 校验：字段独立回退（goal 脏不连累 days）；仅整表非对象/ days 非数组回种子；同日重复取首；未来日期丢弃；自愈靠 persist 写回
export function normalizeHealth(raw: unknown, today: string): HealthState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultHealth(today);
  const r = raw as Record<string, unknown>;
  const goal = normGoal(r.goal, 1000, 30000, 1000, 8000);
  const waterGoal = normGoal(r.waterGoal, 250, 10000, 250, 2000);
  if (!Array.isArray(r.days)) return { goal, waterGoal, days: defaultHealth(today).days };
  const seen = new Set<string>();
  const days = r.days.filter((d): d is Record<string, unknown> => !!d && typeof d === 'object' && isValidISODate((d as Record<string, unknown>).date)
      && ((d as Record<string, unknown>).date as string) <= today)
    .filter(d => { const date = d.date as string; if (seen.has(date)) return false; seen.add(date); return true; }) // 同日取首
    .map(d => ({ date: d.date as string, steps: clampInt(d.steps, STEPS_MAX), water: clampInt(d.water, WATER_MAX),
      sleepMin: clampInt(d.sleepMin, SLEEP_MAX), heart: validHeart(d.heart) }))
    .sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 60);
  return { goal, waterGoal, days };
}
export function ensureToday(h: HealthState, today: string): HealthDay { // 幂等：已有今日不补；新一天初始 0
  let day = h.days.find(d => d.date === today);
  if (!day) { day = { date: today, steps: 0, water: 0, sleepMin: 0, heart: 0 }; h.days.unshift(day); h.days = h.days.slice(0, 60); }
  return day;
}
export const ringPct = (steps: number, goal: number) => goal > 0 ? Math.min(1, Math.max(0, steps / goal)) : 0; // 超目标不破环、0 目标不除零
export function weekWindow(h: HealthState, today: string): (HealthDay | null)[] { // 近7天滚动窗口，旧→新，缺天 null
  return Array.from({ length: 7 }, (_, i) => h.days.find(d => d.date === addDaysISO(today, i - 6)) ?? null);
}
export function weekStats(h: HealthState, today: string): { avg: number; met: number; max: number; maxDate: string; recorded: number } {
  const rec = weekWindow(h, today).filter((d): d is HealthDay => d !== null);
  if (!rec.length) return { avg: 0, met: 0, max: 0, maxDate: '', recorded: 0 };
  const top = rec.reduce((a, b) => b.steps > a.steps ? b : a);
  return { avg: Math.round(rec.reduce((n, d) => n + d.steps, 0) / rec.length), // 平均除有记录天数
    met: rec.filter(d => d.steps >= h.goal).length, max: top.steps, maxDate: top.date, recorded: rec.length };
}
export const fmtSleep = (min: number) => min <= 0 ? '未记录' : `${Math.floor(min / 60)} 小时 ${min % 60} 分`;
