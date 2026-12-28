// 商店（本地模拟目录，不产生真实交易/下载）：installed {id:version} 唯一真源，
// 可更新为派生（目录版本 ≠ 已安装版本）不持久化；安装进度只存内存（app.ts Map+token）
export type StoreCat = '效率' | '娱乐' | '生活' | '工具';
export interface StoreApp { id: string; name: string; icon: string; cat: StoreCat; rating: number; sizeMB: number; version: string; desc: string }
export interface StoreState { installed: Record<string, string>; wishlist: string[] }
export const STORE_CATS: StoreCat[] = ['效率', '娱乐', '生活', '工具'];
export const CATALOG: StoreApp[] = [
  { id: 'focus-timer', name: '专注番茄', icon: '🍅', cat: '效率', rating: 4.8, sizeMB: 24, version: '2.1.0', desc: '番茄钟与专注统计，帮你把大任务切成小块。' },
  { id: 'quick-note', name: '闪念笔记', icon: '⚡', cat: '效率', rating: 4.6, sizeMB: 18, version: '1.4.2', desc: '一秒记下灵感，自动按标签归档。' },
  { id: 'mind-map', name: '枝叶脑图', icon: '🌿', cat: '效率', rating: 4.5, sizeMB: 46, version: '3.0.1', desc: '把想法长成一棵树，支持导出图片。' },
  { id: 'pixel-quest', name: '像素小骑士', icon: '🕹️', cat: '娱乐', rating: 4.9, sizeMB: 182, version: '1.2.0', desc: '横版像素冒险，单手也能玩。' },
  { id: 'lofi-radio', name: '晚风电台', icon: '📻', cat: '娱乐', rating: 4.7, sizeMB: 32, version: '2.0.0', desc: '低保真电台与雨声白噪音。' },
  { id: 'comic-reader', name: '云上漫画', icon: '📚', cat: '娱乐', rating: 4.4, sizeMB: 68, version: '5.3.1', desc: '竖屏条漫阅读器，离线缓存章节。' },
  { id: 'plant-care', name: '阳台花园', icon: '🪴', cat: '生活', rating: 4.6, sizeMB: 27, version: '1.1.0', desc: '浇水提醒与植物成长日记。' },
  { id: 'recipe-box', name: '家常菜谱', icon: '🍳', cat: '生活', rating: 4.7, sizeMB: 54, version: '2.5.0', desc: '按冰箱食材推荐今晚吃什么。' },
  { id: 'sleep-sound', name: '入眠声景', icon: '🌙', cat: '生活', rating: 4.8, sizeMB: 41, version: '1.0.3', desc: '海浪、雨声与定时淡出。' },
  { id: 'qr-tool', name: '扫码工具箱', icon: '🔳', cat: '工具', rating: 4.3, sizeMB: 12, version: '4.0.0', desc: '扫码、生成与历史记录一站搞定。' },
  { id: 'unit-convert', name: '万能换算', icon: '🧮', cat: '工具', rating: 4.5, sizeMB: 9, version: '1.6.0', desc: '长度、重量、汇率离线换算。' },
  { id: 'photo-compress', name: '图片瘦身', icon: '🗜️', cat: '工具', rating: 4.4, sizeMB: 21, version: '2.2.1', desc: '批量压缩图片，画质损失可控。' },
];
export const catalogById = (id: string) => CATALOG.find(a => a.id === id);
export function defaultStore(): StoreState { // 种子：3 已安装（2 个旧版待更新）、1 心愿单，演示更新页签
  return { installed: { 'focus-timer': '2.0.0', 'lofi-radio': '2.0.0', 'plant-care': '1.0.0' }, wishlist: ['pixel-quest'] };
}
const VERSION_RE = /^\d+(\.\d+){0,2}$/;
export function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return d; }
  return 0;
}
// 校验：白名单 id（hasOwnProperty 防原型键）、非法/高于目录版本回目录版本、合法旧版保留（=可更新）；
// wishlist 独立校验去重保序截断；整表非对象回种子；自愈靠 persist 写回
export function normalizeStore(raw: unknown): StoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultStore();
  const r = raw as Record<string, unknown>;
  const installed: Record<string, string> = {};
  if (r.installed && typeof r.installed === 'object' && !Array.isArray(r.installed)) {
    for (const app of CATALOG) { // 按目录遍历取键，原型键/未知 id 天然进不来
      if (!Object.prototype.hasOwnProperty.call(r.installed, app.id)) continue;
      const v = (r.installed as Record<string, unknown>)[app.id];
      installed[app.id] = typeof v === 'string' && VERSION_RE.test(v) && compareVersion(v, app.version) <= 0 ? v : app.version;
    }
  }
  const ids = new Set(CATALOG.map(a => a.id));
  const wishlist = Array.isArray(r.wishlist)
    ? [...new Set(r.wishlist.filter((x): x is string => typeof x === 'string' && ids.has(x)))].slice(0, CATALOG.length) : [];
  return { installed, wishlist };
}
export const isInstalled = (s: StoreState, id: string) => Object.prototype.hasOwnProperty.call(s.installed, id);
export const hasUpdate = (s: StoreState, app: StoreApp) => isInstalled(s, app.id) && compareVersion(s.installed[app.id]!, app.version) < 0;
export const updatesList = (s: StoreState) => CATALOG.filter(a => hasUpdate(s, a));
export type StoreTab = 'today' | 'installed' | 'wishlist' | 'updates';
// 派生纯函数：页签决定集合，分类仅今日页签叠加，搜索（名称/简介，trim+大小写不敏感）全页签叠加
export function visibleApps(s: StoreState, tab: StoreTab, cat: StoreCat | '全部', query: string): StoreApp[] {
  const q = query.trim().toLowerCase();
  return CATALOG.filter(a => {
    if (tab === 'installed' && !isInstalled(s, a.id)) return false;
    if (tab === 'wishlist' && !s.wishlist.includes(a.id)) return false;
    if (tab === 'updates' && !hasUpdate(s, a)) return false;
    if (tab === 'today' && cat !== '全部' && a.cat !== cat) return false;
    if (q && !a.name.toLowerCase().includes(q) && !a.desc.toLowerCase().includes(q)) return false;
    return true;
  });
}
