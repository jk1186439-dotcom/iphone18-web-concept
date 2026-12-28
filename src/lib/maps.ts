// 地图纯逻辑：中性虚构地点、确定性路线计划、导航进度推导（可注入 elapsed 单测）
export type TravelMode = 'walk' | 'bike' | 'drive';
export interface Place { id: string; name: string; cat: string; icon: string; dist: number; dir: string; x: number; y: number; road: string; turn: '左转' | '右转'; desc: string }
export const PLACES: Place[] = [
  { id: 'park', name: '湖边公园', cat: '自然', icon: '🌳', dist: 450, dir: '西北', x: 22, y: 20, road: '湖滨路', turn: '左转', desc: '环湖步道与草坪，适合散步拍照（模拟地点）。' },
  { id: 'cafe', name: '街角咖啡', cat: '餐饮', icon: '☕', dist: 650, dir: '东', x: 78, y: 42, road: '梧桐街', turn: '右转', desc: '街角小店，手冲与可颂（模拟地点）。' },
  { id: 'library', name: '市图书馆', cat: '文化', icon: '📚', dist: 900, dir: '东北', x: 72, y: 16, road: '文昌路', turn: '右转', desc: '阅览区与自习座位（模拟地点）。' },
  { id: 'market', name: '河畔市集', cat: '餐饮', icon: '🧺', dist: 1100, dir: '西南', x: 16, y: 62, road: '河畔道', turn: '左转', desc: '周末市集，小吃与手作（模拟地点）。' },
  { id: 'museum', name: '城市博物馆', cat: '文化', icon: '🏛️', dist: 1500, dir: '北', x: 48, y: 10, road: '博物馆路', turn: '左转', desc: '城市历史常设展（模拟地点）。' },
  { id: 'station', name: '中央车站', cat: '交通', icon: '🚉', dist: 2400, dir: '南', x: 56, y: 88, road: '站前大道', turn: '右转', desc: '城际列车与公交枢纽（模拟地点）。' },
];
export const placeById = (id: string) => PLACES.find(p => p.id === id);
export const MODE_SPEED: Record<TravelMode, number> = { walk: 80, bike: 250, drive: 500 }; // 米/分钟
export const MODE_NAMES: Record<TravelMode, string> = { walk: '步行', bike: '骑行', drive: '驾车' };
export const NAV_SIM_MIN_PER_SEC = 0.5; // 模拟加速：1 真实秒 = 0.5 模拟分钟，纯函数常量便于单测
export interface RouteStep { text: string; short: string; dist: number }
export interface RoutePlan { placeId: string; mode: TravelMode; total: number; etaMin: number; steps: RouteStep[] }
export function routePlan(place: Place, mode: TravelMode): RoutePlan {
  const d1 = Math.round(place.dist * 0.45), d2 = Math.round(place.dist * 0.35), d3 = place.dist - d1 - d2;
  return {
    placeId: place.id, mode, total: place.dist, etaMin: Math.max(1, Math.ceil(place.dist / MODE_SPEED[mode])),
    steps: [
      { text: `沿${place.road}直行`, short: '直行', dist: d1 },
      { text: `${place.turn}，朝${place.name}方向`, short: place.turn, dist: d2 },
      { text: `到达${place.name}`, short: '到达', dist: d3 },
    ],
  };
}
export function fmtDistance(m: number): string {
  const v = Math.max(0, Math.round(m));
  return v < 1000 ? `${v} 米` : `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)} 公里`;
}
export interface NavProgress { stepIdx: number; remainM: number; stepRemainM: number; done: boolean }
// 由 elapsed 推导（不增量累加）：后台久后一次跳到正确步；恰达累计边界归入下一步；到达 clamp 不越界
export function navProgress(plan: RoutePlan, elapsedMs: number): NavProgress {
  const traveled = Math.max(0, elapsedMs) / 1000 * NAV_SIM_MIN_PER_SEC * MODE_SPEED[plan.mode];
  if (traveled >= plan.total) return { stepIdx: plan.steps.length - 1, remainM: 0, stepRemainM: 0, done: true };
  let acc = 0;
  for (let i = 0; i < plan.steps.length; i++) {
    const d = plan.steps[i]!.dist;
    if (traveled < acc + d) return { stepIdx: i, remainM: plan.total - traveled, stepRemainM: acc + d - traveled, done: false };
    acc += d;
  }
  return { stepIdx: plan.steps.length - 1, remainM: 0, stepRemainM: 0, done: true };
}
