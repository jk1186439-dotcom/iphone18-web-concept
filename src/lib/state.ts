// 早期状态（设置/控制中心/相册/通知）载入归一化：非对象整表回默认，字段脏值回该字段默认值/clamp。
// 与后续各 App 的 normalize* 同一惯例：逐条/逐字段自愈，首次 render 的 persist 写回合法值。
export type Theme = 'light' | 'dark' | 'glass' | 'oled';
export type Wallpaper = 'aurora' | 'sunset' | 'ocean' | 'forest' | 'dawn' | 'graphite';
export const WALLPAPER_IDS: Wallpaper[] = ['aurora', 'sunset', 'ocean', 'forest', 'dawn', 'graphite'];
export interface Settings { theme: Theme; speed: number; reduced: boolean; reducedManual: boolean; sound: boolean; wallpaper: Wallpaper }
export interface ControlCenter { wifi: boolean; bt: boolean; flight: boolean; focus: boolean; torch: boolean; timer: boolean; rec: boolean; bright: number; vol: number; flightSaved: null | { wifi: boolean; bt: boolean }; flightOverride: { wifi?: boolean; bt?: boolean } }
export interface Gallery { count: number; favs: number[]; shots: number; deleted: number[]; meta: Record<number, { zoom: number; front: boolean; mode: string }> }
export interface Notif { id: string; app: string; icon: string; hue: number; title: string; body: string; time: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const boolOr = (v: unknown, dflt: boolean) => typeof v === 'boolean' ? v : dflt; // 脏值回该字段默认值，不一刀切 false
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt; // NaN/Infinity 回默认，clamp(NaN) 仍是 NaN

export const defaultSettings = (systemReduced: boolean): Settings =>
  ({ theme: 'light', speed: 1, reduced: systemReduced, reducedManual: false, sound: true, wallpaper: 'aurora' });
export function normalizeSettings(raw: unknown, systemReduced: boolean): Settings {
  if (!isObj(raw)) return defaultSettings(systemReduced);
  const theme = (['light', 'dark', 'glass', 'oled'] as string[]).includes(raw.theme as string) ? raw.theme as Theme : 'light';
  const speed = [0.5, 1, 1.5].includes(raw.speed as number) ? raw.speed as number : 1;
  // reduced 迁移：旧存储无 reducedManual 时，与系统值不同视为用户手动选择（保偏好），相同视为跟随系统
  const reducedManual = typeof raw.reducedManual === 'boolean' ? raw.reducedManual
    : typeof raw.reduced === 'boolean' && raw.reduced !== systemReduced;
  const reduced = typeof raw.reduced !== 'boolean' || !reducedManual ? systemReduced : raw.reduced;
  // wallpaper 白名单：旧备份/旧存储无此字段或脏值一律回默认极光，不崩不串类名
  const wallpaper = (WALLPAPER_IDS as string[]).includes(raw.wallpaper as string) ? raw.wallpaper as Wallpaper : 'aurora';
  return { theme, speed, reduced, reducedManual, sound: boolOr(raw.sound, true), wallpaper };
}

export const defaultCC = (): ControlCenter =>
  ({ wifi: true, bt: true, flight: false, focus: false, torch: false, timer: false, rec: false, bright: 72, vol: 46, flightSaved: null, flightOverride: {} });
export function normalizeCC(raw: unknown): ControlCenter {
  if (!isObj(raw)) return defaultCC();
  const flight = boolOr(raw.flight, false);
  // flightSaved/Override 形状校验；flight=false 时残留无意义且会污染下次开飞行，载入即清
  let flightSaved: ControlCenter['flightSaved'] = null;
  let flightOverride: ControlCenter['flightOverride'] = {};
  if (flight && isObj(raw.flightSaved)) flightSaved = { wifi: boolOr(raw.flightSaved.wifi, true), bt: boolOr(raw.flightSaved.bt, true) };
  if (flight && isObj(raw.flightOverride)) {
    if (typeof raw.flightOverride.wifi === 'boolean') flightOverride.wifi = raw.flightOverride.wifi;
    if (typeof raw.flightOverride.bt === 'boolean') flightOverride.bt = raw.flightOverride.bt;
  }
  return {
    wifi: boolOr(raw.wifi, true), bt: boolOr(raw.bt, true), flight,
    focus: boolOr(raw.focus, false), torch: boolOr(raw.torch, false),
    timer: false, rec: false, // 计时/录制锚点只存内存，不跨会话恢复（防幽灵状态）
    bright: clampInt(raw.bright, 5, 100, 72), vol: clampInt(raw.vol, 0, 100, 46),
    flightSaved, flightOverride,
  };
}

export const GALLERY_MAX = 500; // count+shots 合计上限，防海量格子渲染；达上限拒绝拍摄
export const defaultGallery = (): Gallery => ({ count: 12, favs: [1, 4], shots: 0, deleted: [], meta: {} });
export function normalizeGallery(raw: unknown): Gallery {
  if (!isObj(raw)) return defaultGallery();
  const count = clampInt(raw.count, 0, GALLERY_MAX, 12);
  const shots = clampInt(raw.shots, 0, GALLERY_MAX - count, 0);
  const total = count + shots;
  const idxList = (v: unknown) => Array.isArray(v)
    ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < total))] : [];
  const meta: Gallery['meta'] = {};
  if (isObj(raw.meta)) for (const [k, v] of Object.entries(raw.meta)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= total || !isObj(v)) continue;
    meta[i] = {
      zoom: typeof v.zoom === 'number' && Number.isFinite(v.zoom) ? Math.min(4, Math.max(0.5, v.zoom)) : 1,
      front: v.front === true,
      mode: (['照片', '视频', '人像'] as string[]).includes(v.mode as string) ? v.mode as string : '照片',
    };
  }
  // favs 含已 deleted 下标保留（收藏计数按 visible 过滤，下标永不重排）
  return { count, shots, favs: idxList(raw.favs), deleted: idxList(raw.deleted), meta };
}

export const NOTIFS_MAX = 50;
export function normalizeNotifs(raw: unknown): Notif[] {
  if (!Array.isArray(raw)) return []; // 非数组=损坏，回空不回种子（防复活已清通知；种子只在首次空存储）
  return raw
    .filter((n): n is Record<string, unknown> => isObj(n) && typeof n.id === 'string' && !!n.id && !n.id.includes('\0')
      && typeof n.title === 'string' && typeof n.body === 'string')
    .filter((n, i, a) => a.findIndex(x => x.id === n.id) === i) // id 去重保首
    .slice(0, NOTIFS_MAX)
    .map(n => ({
      id: n.id as string,
      app: typeof n.app === 'string' ? n.app.slice(0, 20) : '',
      icon: typeof n.icon === 'string' && n.icon ? n.icon.slice(0, 4) : '🔔',
      hue: typeof n.hue === 'number' && Number.isFinite(n.hue) ? ((n.hue % 360) + 360) % 360 : 210,
      title: (n.title as string).slice(0, 60), body: (n.body as string).slice(0, 200),
      time: typeof n.time === 'string' ? n.time.slice(0, 20) : '',
    }));
}

// 音量增益：平方根映射（46→~0.68），vol=0 静音；与音效开关同为静音条件
export const blipGain = (vol: number) => vol <= 0 ? 0 : Math.sqrt(Math.min(100, vol) / 100);
