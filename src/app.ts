import { APPS, appById } from './shell/registry';
import { createStorage, loadJSON, saveJSON } from './lib/storage';
import { parseRoute, routeHash } from './lib/router';
import { calc, fmt } from './lib/calc';
import { blip, setBlipVolume } from './lib/audio';
import { normalizeSettings, normalizeCC, normalizeGallery, normalizeNotifs, defaultCC, defaultGallery, GALLERY_MAX, type Theme, type Settings, type Notif, type Wallpaper } from './lib/state';
import { watchFps, swipeDir } from './lib/perf';
import { grad } from './lib/image';
import { uid } from './lib/hash';
import { toast } from './motion/toast';
import { onSwipe, onLongPress } from './motion/gestures';
import { progressPct, barScale, setBar } from './motion/progress';
import { trapFocus } from './lib/a11y';
import { localISO, isValidISODate, formatTemp, dayLabel } from './lib/datetime';
import { normalizeBrowserUrl, browserTitle } from './lib/browser';
import { PLACES, placeById, routePlan, fmtDistance, navProgress, MODE_NAMES as TRAVEL_NAMES, type TravelMode, type RoutePlan } from './lib/maps';
import { normalizeHealth, defaultHealth, ensureToday, weekWindow, weekStats, ringPct, fmtSleep, validHeart, STEPS_MAX, WATER_MAX, SLEEP_MAX, type HealthState } from './lib/health';
import { normalizeWallet, defaultWallet, expiryStatus, sortedCards, fmtMoney, moneyLabel, KIND_META as WALLET_KIND, CARD_KINDS as WALLET_KINDS, CARDS_MAX, TXNS_MAX, BALANCE_MAX, type WalletState, type CardKind } from './lib/wallet';
import { CATALOG, STORE_CATS, catalogById, normalizeStore, defaultStore, isInstalled, hasUpdate, updatesList, visibleApps, type StoreState, type StoreTab, type StoreCat, type StoreApp } from './lib/store';
import { FILE_KINDS, FILE_QUOTA, KIND_META, fmtSize, utf8Bytes, validFileName, uniqueName, visibleFiles, storageUsed, trashUsed, type FileItem, type FileCat, type FileSort } from './lib/files';
import { buildBackup, serializeBackup, parseBackup, backupUsage, backupFileName, fmtBytes, MAX_IMPORT_BYTES } from './lib/backup';
import { searchEntries, termsOf, type SearchEntry, type SearchHit } from './lib/search';
import { pickNextEvent, eventWhen } from './lib/widgets';
import { groupNotifs, notifAppId } from './lib/notifs';
import { shortcutAction, isMacPlatform, shortcutLabels } from './lib/shortcuts';

interface Note { id: string; title: string; body: string; updated: string; updatedAt: number }
interface CalEvent { id: string; date: string; title: string }
interface Msg { id: string; from: 'me' | 'them'; text: string; at: number }
interface Thread { id: string; name: string; hue: number; unread: number; msgs: Msg[] }
interface CallRec { id: string; number: string; at: number; dur: number }
interface Alarm { id: string; time: string; label: string; enabled: boolean; lastFired: string }
type MailFolder = 'inbox' | 'archived' | 'sent' | 'outbox';
interface Mail { id: string; from: string; subject: string; body: string; at: number; read: boolean; starred: boolean; folder: MailFolder }

const store = createStorage();
const IS_MAC = isMacPlatform((navigator as any).userAgentData?.platform || navigator.platform || '');
const KBD = shortcutLabels(IS_MAC);
const systemReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings: Settings = normalizeSettings(loadJSON<unknown>(store, 'phone18:settings', null), systemReduced());
let settingsQuery = ''; // 设置页内卡片过滤（内存真源，render 重放 hidden；离开设置页清空，不持久化）
const setCardMatch = (keywords: string) => { const t = termsOf(settingsQuery); return !t.length || t.every(x => keywords.toLowerCase().includes(x)); };
const setCardAttr = (keywords: string) => `data-set-card="${keywords}"${setCardMatch(keywords) ? '' : ' hidden'}`;
const setMatchCount = () => ['外观 主题 动效 壁纸 theme wallpaper','减少动态效果 音效 灵动岛 reduced sound island','连接 wifi 蓝牙 飞行 专注 手电筒 亮度 音量 bluetooth flight focus torch brightness volume','存储 备份 导出 导入 清空 storage backup export import reset','键盘 快捷键 keyboard shortcuts','关于 版本 离线 安装 about offline'].filter(setCardMatch).length;
const defaultNotifs = (): Notif[] => [
  { id: 'n1', app: '信息', icon: '💬', hue: 130, title: '小林', body: '概念机的新交互看了吗？灵动岛展开好丝滑', time: '刚刚' },
  { id: 'n2', app: '日历', icon: '📅', hue: 0, title: '设计评审', body: '今天 15:00 · 带上最新原型', time: '12 分钟前' },
  { id: 'n3', app: '天气', icon: '⛅', hue: 200, title: '嘉兴', body: '晴间多云，最高 18°，适合出门拍照', time: '1 小时前' },
];
const defaultNotes = (): Note[] => [
  { id: 'note1', title: '概念机灵感', body: '灵动岛不只是状态显示，要让它成为正在发生的事。', updated: '今天', updatedAt: Date.now() },
  { id: 'note2', title: '周末清单', body: '去南湖拍一组照片，试试新相机的色彩。', updated: '昨天', updatedAt: Date.now() - 86400000 },
];
const defaultThreads = (): Thread[] => { const now = Date.now(); return [
  { id: 't-xiaolin', name: '小林', hue: 130, unread: 1, msgs: [
    { id: 'm1', from: 'them', text: '概念机的新交互看了吗？', at: now - 3600000 },
    { id: 'm2', from: 'me', text: '看了，灵动岛展开很丝滑', at: now - 3500000 },
    { id: 'm3', from: 'them', text: '对，滑动切换活动那个手感绝了', at: now - 600000 } ] },
  { id: 't-design', name: '设计评审组', hue: 265, unread: 0, msgs: [
    { id: 'm4', from: 'them', text: '今天 15:00 评审，带上最新原型', at: now - 7200000 } ] },
  { id: 't-azhe', name: '阿哲', hue: 200, unread: 0, msgs: [
    { id: 'm5', from: 'me', text: '周末去南湖拍照？', at: now - 86400000 },
    { id: 'm6', from: 'them', text: '好啊，试试新相机的色彩', at: now - 86000000 } ] },
]; };
const defaultMails = (): Mail[] => { const now = Date.now(); return [
  { id: 'mail1', from: '设计评审组', subject: '新交互评审纪要', body: '灵动岛滑动切换活动的手感通过评审，下一步补邮件与地图等占位应用。\n\n本地模拟邮件，不发送真实邮件。', at: now - 1800000, read: false, starred: false, folder: 'inbox' },
  { id: 'mail2', from: '小林', subject: '周末去南湖拍照？', body: '天气预报周末晴间多云，带上概念机试试新相机色彩。', at: now - 7200000, read: false, starred: true, folder: 'inbox' },
  { id: 'mail3', from: '概念商店', subject: '你的模拟订单已确认', body: '这是本地模拟订单确认，不产生真实交易。', at: now - 86400000, read: true, starred: false, folder: 'inbox' },
  { id: 'mail4', from: '旧版本通知', subject: '已归档的更新说明', body: '这封邮件已归档，可在已归档页签查看或取消归档。', at: now - 172800000, read: true, starred: false, folder: 'archived' },
]; };
const defaultFiles = (): FileItem[] => { const now = Date.now(); const doc = (id: string, name: string, content: string, ago: number, extra: Partial<FileItem> = {}): FileItem =>
  ({ id, name, kind: 'doc', size: utf8Bytes(content), updatedAt: now - ago, fav: false, trashed: false, trashedAt: 0, content, ...extra });
  return [
    doc('f-note', '概念设计笔记.txt', '灵动岛要成为正在发生的事：活动可滑动切换，状态不打扰。\n\n本地模拟文件，不读取真实文件系统。', 3600000),
    doc('f-list', '周末清单.txt', '去湖边拍照；整理素材；给概念机录一段演示。', 7200000),
    { id: 'f-photo', name: '湖边照片.jpg', kind: 'img', size: 2516582, updatedAt: now - 10800000, fav: true, trashed: false, trashedAt: 0, content: '' },
    { id: 'f-shot', name: '主屏截图.png', kind: 'img', size: 1258291, updatedAt: now - 86400000, fav: false, trashed: false, trashedAt: 0, content: '' },
    { id: 'f-song', name: '晚风电台.mp3', kind: 'audio', size: 7340032, updatedAt: now - 172800000, fav: false, trashed: false, trashedAt: 0, content: '' },
    { id: 'f-pdf', name: '设计评审.pdf', kind: 'pdf', size: 1048576, updatedAt: now - 259200000, fav: true, trashed: false, trashedAt: 0, content: '' },
    { id: 'f-zip', name: '素材包.zip', kind: 'zip', size: 15728640, updatedAt: now - 345600000, fav: false, trashed: false, trashedAt: 0, content: '' },
    doc('f-old', '旧草稿.txt', '这一版方案已放弃。', 432000000, { trashed: true, trashedAt: now - 86400000 }),
  ]; };
const S = {
  screen: 'lock', app: '', unlocked: false, overlay: '' as '' | 'control' | 'notifs' | 'switcher' | 'island' | 'search',
  homePage: 0, jiggle: false, islandMode: 'idle' as 'idle' | 'music' | 'timer' | 'record' | 'nav' | 'call',
  notifs: normalizeNotifs(loadJSON<unknown>(store, 'phone18:notifications', defaultNotifs())),
  cc: normalizeCC(loadJSON<unknown>(store, 'phone18:control-center', null)),
  gallery: normalizeGallery(loadJSON<unknown>(store, 'phone18:gallery', null)),
  notes: loadJSON<unknown>(store, 'phone18:notes', defaultNotes()) as Note[],
  events: loadJSON<unknown>(store, 'phone18:calendar', [{ id: 'e1', date: localISO(new Date()), title: '设计评审 15:00' }]) as CalEvent[],
  music: (() => { const m = loadJSON<unknown>(store, 'phone18:music', null); return (m && typeof m === 'object' && !Array.isArray(m) ? m : { track: 0, pos: 24, playing: false, repeat: 'all', shuffle: false }) as { track: number; pos: number; playing: boolean; repeat: 'off' | 'all' | 'one'; shuffle: boolean }; })(),
  weather: (() => { const w = loadJSON<unknown>(store, 'phone18:weather', null); return (w && typeof w === 'object' && !Array.isArray(w) ? w : { city: '嘉兴', unit: 'C', offset: {}, updatedAt: 0, refreshCount: 0 }) as { city: string; unit: 'C' | 'F'; offset: Record<string, number>; updatedAt: number; refreshCount: number }; })(),
  recent: loadJSON<string[] | null>(store, 'phone18:recent', null) as unknown as string[], // 运行时可能为 null（首载种子），下方立即归一化
  threads: loadJSON<unknown>(store, 'phone18:messages', defaultThreads()) as Thread[],
  calls: loadJSON<unknown>(store, 'phone18:calls', []) as CallRec[],
  alarms: loadJSON<unknown>(store, 'phone18:alarms', [{ id: 'a1', time: '07:30', label: '起床', enabled: true, lastFired: '' }]) as Alarm[],
  mails: loadJSON<unknown>(store, 'phone18:mail', defaultMails()) as Mail[],
  maps: loadJSON<unknown>(store, 'phone18:maps', { favs: [], recents: [] }) as { favs: string[]; recents: string[] },
  files: loadJSON<unknown>(store, 'phone18:files', defaultFiles()) as FileItem[],
  health: loadJSON<unknown>(store, 'phone18:health', null) as HealthState,
  wallet: loadJSON<unknown>(store, 'phone18:wallet', null) as WalletState,
  storeApp: loadJSON<unknown>(store, 'phone18:store', null) as StoreState,
  timerSec: 300, callSec: 0,
};
let lockCamera = false; // 锁屏相机会话：未解锁进相机，退出回锁屏；sessionStorage 仅防刷新绕过，不进长期持久化
try { lockCamera = sessionStorage.getItem('phone18:lockCamera') === '1'; } catch { /* 存储不可用则仅内存 */ }
function setLockCamera(v: boolean) { lockCamera = v; try { if (v) sessionStorage.setItem('phone18:lockCamera', '1'); else sessionStorage.removeItem('phone18:lockCamera'); } catch { /* 同上 */ } }
const TRACKS = [
  { title: '湖面微光', artist: '概念乐队', dur: 214, lyric: '♪ 湖面微光，把清晨折成信 ♪' },
  { title: '玻璃城市', artist: 'Neon Parade', dur: 187, lyric: '♪ 玻璃城市，霓虹在雨里呼吸 ♪' },
  { title: '晚风电台', artist: '小满', dur: 243, lyric: '♪ 晚风电台，把歌吹进灵动岛 ♪' },
];
const CITIES: Record<string, { temp: number; cond: string; icon: string; kind: string }> = {
  '嘉兴': { temp: 18, cond: '晴间多云', icon: '⛅', kind: 'sun' }, '杭州': { temp: 16, cond: '小雨', icon: '🌧️', kind: 'rain' },
  '上饶': { temp: 20, cond: '晴', icon: '☀️', kind: 'sun' }, '哈尔滨': { temp: -6, cond: '小雪', icon: '🌨️', kind: 'snow' },
};
S.recent = [...new Set((Array.isArray(S.recent) ? S.recent : ['camera', 'music', 'settings', 'weather']).filter(id => appById(id)))].slice(0, 6);
setBlipVolume(S.cc.vol); // 音量载入同步（归一化后）
// 载入校验（脏数据自愈：首次 render 的 persist 会写回合法值；settings/cc/gallery/notifs 见 lib/state normalize*）
S.music.repeat = (['off', 'all', 'one'] as string[]).includes(S.music.repeat) ? S.music.repeat : 'all';
S.music.shuffle = S.music.shuffle === true;
if (!Number.isInteger(S.music.track) || S.music.track < 0 || S.music.track >= TRACKS.length) { S.music.track = 0; S.music.pos = 0; }
S.music.pos = Number.isFinite(S.music.pos) ? Math.min(TRACKS[S.music.track]!.dur, Math.max(0, S.music.pos)) : 0;
S.music.playing = false; // 播放不跨会话恢复，避免幽灵播放（保留 track/pos/repeat/shuffle）
// 天气校验：hasOwnProperty 防 __proto__/toString 等原型键被当城市；存储温度永远摄氏，unit 仅显示偏好
if (!Object.prototype.hasOwnProperty.call(CITIES, S.weather.city)) S.weather.city = '嘉兴';
if (S.weather.unit !== 'C' && S.weather.unit !== 'F') S.weather.unit = 'C';
S.weather.offset = (S.weather.offset && typeof S.weather.offset === 'object' && !Array.isArray(S.weather.offset)) ? Object.fromEntries(Object.entries(S.weather.offset).filter(([k, v]) => Object.prototype.hasOwnProperty.call(CITIES, k) && Number.isFinite(v)).map(([k, v]) => [k, Math.max(-3, Math.min(3, Math.round(v as number)))])) : {};
if (!Number.isFinite(S.weather.updatedAt) || S.weather.updatedAt < 0) S.weather.updatedAt = 0;
if (!Number.isInteger(S.weather.refreshCount) || S.weather.refreshCount < 0) S.weather.refreshCount = 0;
const getCity = () => CITIES[S.weather.city]!;
const cityTempC = (city = S.weather.city) => CITIES[city]!.temp + (S.weather.offset[city] ?? 0);
const fmtT = (celsius: number) => formatTemp(celsius, S.weather.unit);
// 日程校验：逐条过滤（一条脏数据不清全部），非数组才整表回退；id 去重、空标题过滤
S.events = Array.isArray(S.events) ? S.events.filter(e => e && typeof e.id === 'string' && e.id && isValidISODate(e.date) && typeof e.title === 'string' && e.title.trim()).filter((e, i, a) => a.findIndex(x => x.id === e.id) === i).map(e => ({ id: e.id, date: e.date, title: e.title.slice(0, 60) })) : []; // 重复 id 保留首条
// 备忘录校验：逐条过滤（一条脏数据不清全部），id 去重保首、哨兵 id 不入表；updatedAt 存完整时间戳，显示才格式化
S.notes = Array.isArray(S.notes) ? S.notes.filter(n => n && typeof n.id === 'string' && n.id && !n.id.includes('\0') && typeof n.title === 'string' && typeof n.body === 'string')
  .filter((n, i, a) => a.findIndex(x => x.id === n.id) === i)
  .map(n => ({ id: n.id, title: n.title.slice(0, 80), body: n.body.slice(0, 5000), updated: typeof n.updated === 'string' ? n.updated.slice(0, 20) : '', updatedAt: Number.isFinite(n.updatedAt) && n.updatedAt >= 0 ? n.updatedAt : 0 })) : defaultNotes();
// 信息校验：嵌套递归过滤（脏消息不丢整会话），会话/消息 id 去重保首，未读非负整数，全部截断上限
S.threads = Array.isArray(S.threads) ? S.threads.filter(t => t && typeof t.id === 'string' && t.id && typeof t.name === 'string' && t.name.trim())
  .filter((t, i, a) => a.findIndex(x => x.id === t.id) === i).slice(0, 20)
  .map(t => ({ id: t.id, name: t.name.slice(0, 30), hue: Number.isFinite(t.hue) ? ((t.hue % 360) + 360) % 360 : 130,
    unread: Number.isInteger(t.unread) && t.unread > 0 ? Math.min(t.unread, 999) : 0,
    msgs: (Array.isArray(t.msgs) ? t.msgs : []).filter(m => m && typeof m.id === 'string' && m.id && (m.from === 'me' || m.from === 'them') && typeof m.text === 'string' && m.text.trim())
      .filter((m, i, a) => a.findIndex(x => x.id === m.id) === i).slice(-200)
      .map(m => ({ id: m.id, from: m.from, text: m.text.slice(0, 500), at: Number.isFinite(m.at) && m.at >= 0 ? m.at : 0 })) })) : defaultThreads();
// 通话记录校验：逐条过滤、号码字符集、id 去重、≤30 丢最旧
S.calls = Array.isArray(S.calls) ? S.calls.filter(c => c && typeof c.id === 'string' && c.id && typeof c.number === 'string' && /^[0-9*#+]{1,20}$/.test(c.number))
  .filter((c, i, a) => a.findIndex(x => x.id === c.id) === i).slice(0, 30)
  .map(c => ({ id: c.id, number: c.number, at: Number.isFinite(c.at) && c.at >= 0 ? c.at : 0, dur: Number.isFinite(c.dur) && c.dur >= 0 ? Math.floor(c.dur) : 0 })) : [];
// 闹钟校验：逐条过滤、HH:MM 合法、id 去重保首、label 截断、lastFired 日期键校验；载入时已过点标记今日已处理（不补旧闹钟）
const ALARM_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
S.alarms = Array.isArray(S.alarms) ? S.alarms.filter(a => a && typeof a.id === 'string' && a.id && typeof a.time === 'string' && ALARM_TIME.test(a.time))
  .filter((a, i, x) => x.findIndex(y => y.id === a.id) === i).slice(0, 20)
  .map(a => ({ id: a.id, time: a.time, label: typeof a.label === 'string' ? a.label.slice(0, 30) : '', enabled: a.enabled === true, lastFired: isValidISODate(a.lastFired) ? a.lastFired : '' })) : [];
{ const nowHM = new Date().toTimeString().slice(0, 5); const today = localISO(new Date());
  S.alarms.forEach(a => { if (a.time < nowHM && a.lastFired !== today) a.lastFired = today; }); }
// 邮件校验：逐条过滤（脏条目不整表回种子，仅非数组回种子）、id 去重保首、folder 白名单、字段截断、≤100 优先丢已读非星标最旧
S.mails = Array.isArray(S.mails) ? S.mails.filter(m => m && typeof m.id === 'string' && m.id && !m.id.includes('\0') && typeof m.from === 'string' && m.from.trim() && typeof m.subject === 'string' && typeof m.body === 'string' && ['inbox', 'archived', 'sent', 'outbox'].includes(m.folder))
  .filter((m, i, a) => a.findIndex(x => x.id === m.id) === i)
  .map(m => ({ id: m.id, from: m.from.slice(0, 40), subject: m.subject.slice(0, 80), body: m.body.slice(0, 3000), at: Number.isFinite(m.at) && m.at >= 0 ? m.at : 0, read: m.read === true, starred: m.starred === true, folder: m.folder }))
  .sort((a, b) => b.at - a.at) : defaultMails();
while (S.mails.length > 100) { const i = [...S.mails].reverse().findIndex(m => m.read && !m.starred); S.mails.splice(i >= 0 ? S.mails.length - 1 - i : S.mails.length - 1, 1); }
if (!S.cc.flight) S.mails.forEach(m => { if (m.folder === 'outbox') m.folder = 'sent'; }); // 载入 reconcile：飞行已关则排队邮件转已发送，不残留
// 地图校验：favs/recents 独立白名单（只认地点 id，防原型键）、去重保序、截断；非对象整表回空
{ const ids = new Set(PLACES.map(x => x.id)); const clean = (v: unknown, cap: number) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ids.has(x)))].slice(0, cap) : [];
  const raw = (S.maps && typeof S.maps === 'object' && !Array.isArray(S.maps)) ? S.maps as Record<string, unknown> : {};
  S.maps = { favs: clean(raw.favs, 6), recents: clean(raw.recents, 6) }; }
// 文件校验：逐条过滤（脏条目不整表回种子）、kind 白名单、name 合法化+截断后 uniqueName 消歧、doc size 按 content UTF-8 字节重算、布尔严格、≤100
S.files = Array.isArray(S.files) ? S.files.filter(f => f && typeof f.id === 'string' && f.id && !f.id.includes('\0') && typeof f.name === 'string' && validFileName(f.name.slice(0, 60)) && FILE_KINDS.includes(f.kind))
  .filter((f, i, a) => a.findIndex(x => x.id === f.id) === i).slice(0, 100)
  .map(f => { const content = f.kind === 'doc' && typeof f.content === 'string' ? f.content.slice(0, 20000) : '';
    return { id: f.id, name: validFileName(f.name.slice(0, 60))!, kind: f.kind,
      size: f.kind === 'doc' ? utf8Bytes(content) : (Number.isFinite(f.size) && f.size > 0 ? Math.min(Math.floor(f.size), FILE_QUOTA) : 0),
      updatedAt: Number.isFinite(f.updatedAt) && f.updatedAt >= 0 ? f.updatedAt : 0,
      fav: f.fav === true, trashed: f.trashed === true,
      trashedAt: f.trashed === true && Number.isFinite(f.trashedAt) && f.trashedAt >= 0 ? f.trashedAt : 0, content }; }) : defaultFiles();
// 健康校验：字段独立回退（goal 脏不连累 days）、同日取首、未来日期丢弃；ensureToday 幂等补今日
S.health = normalizeHealth(S.health, localISO(new Date())); ensureToday(S.health, localISO(new Date()));
// 钱包校验：逐条过滤、code 只留尾号、余额分整数 clamp、txns 全局上限、defaultId 回落
S.wallet = normalizeWallet(S.wallet, localISO(new Date()));
// 商店校验：白名单 id、合法旧版保留（可更新派生）、wishlist 独立去重
S.storeApp = normalizeStore(S.storeApp);
{ const seen: FileItem[] = []; S.files.forEach(f => { f.name = uniqueName(f.name, seen, f.id); seen.push(f); }); } // 截断/脏数据造成的重名载入消歧自愈
const mailUnread = () => S.mails.filter(m => m.folder === 'inbox' && !m.read).length; // 未读单一真源：仅收件箱未读，归档/星标未读不进角标
const unreadTotal = () => S.threads.reduce((n, t) => n + t.unread, 0); // 未读单一真源：会话 unread，不与通知中心互串
function noteWhen(n: Note): string {
  if (!n.updatedAt) return n.updated || '刚刚';
  const d = new Date(n.updatedAt); const hm = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return localISO(d) === localISO(new Date()) ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
let lastToday = localISO(new Date());
let recStartedAt = 0; let timerEndsAt = 0;
// 计时器单一真源：三态+锚点，cc.timer/灵动岛/时钟页全派生；只存内存，刷新不恢复
let timerState = { status: 'idle' as 'idle' | 'running' | 'paused', endsAt: 0, remainingMs: 0 };
let sw = { status: 'idle' as 'idle' | 'running' | 'paused', startedAt: 0, accumMs: 0, laps: [] as number[] }; // 秒表只内存、不上岛
let alarmDraft = { time: '', label: '' };
const WORLD = [{ name: '本地', tz: '' }, { name: '上海', tz: 'Asia/Shanghai' }, { name: '东京', tz: 'Asia/Tokyo' }, { name: '伦敦', tz: 'Europe/London' }, { name: '纽约', tz: 'America/New_York' }];
const tzFmt = new Map<string, Intl.DateTimeFormat>(); // formatter 按时区缓存，tick 不重建
function worldTime(tz: string): string {
  if (!tz) return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  try {
    if (!tzFmt.has(tz)) tzFmt.set(tz, new Intl.DateTimeFormat('zh-CN', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }));
    return tzFmt.get(tz)!.format(new Date());
  } catch { return '--:--:--'; }
}
const swElapsedMs = () => sw.accumMs + (sw.status === 'running' ? Math.max(0, Date.now() - sw.startedAt) : 0);
const fmtSw = (ms: number) => { const t = Math.floor(ms / 100); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`; };
const timerRemainSec = () => timerState.status === 'running' ? Math.max(0, Math.ceil((timerState.endsAt - Date.now()) / 1000))
  : timerState.status === 'paused' ? Math.ceil(timerState.remainingMs / 1000) : S.timerSec; let callStartedAt = 0; let musicAnchorAt = 0; // 时间戳锚点：后台节流不漂移，tick 只推导显示/查过期
let timers: number[] = []; let rafCleanup: (() => void) | null = null; let trapCleanup: (() => void) | null = null;
let triggerSel = ''; let pendingFocus = false; let pendingRestore = false;
const every = (ms: number, fn: () => void) => { const t = window.setInterval(fn, ms); timers.push(t); return t; };
const later = (ms: number, fn: () => void) => { const t = window.setTimeout(fn, ms); timers.push(t); return t; };
function cleanup() { timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = []; rafCleanup?.(); rafCleanup = null; trapCleanup?.(); trapCleanup = null; }
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const nowTime = () => new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
const todayStr = () => new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
// 常驻 live region（挂 body、#app 外，全量 re-render 不重建）：只播模式/状态变化，不播每秒秒数
let lastRenderedMode = ''; const announcedKeys = new Set<string>(); let announceBuf: string[] = []; let announceTimer = 0;
function announce(key: string, text: string) {
  if (announcedKeys.has(key)) return; announcedKeys.add(key); announceBuf.push(text);
  clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    let el = document.querySelector('[data-testid=island-live]');
    if (!el) { el = document.createElement('div'); el.className = 'sr'; el.setAttribute('data-testid', 'island-live'); el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-atomic', 'true'); document.body.appendChild(el); }
    el.textContent = announceBuf.join('，'); announceBuf = [];
    window.setTimeout(() => announcedKeys.clear(), 4000);
  }, 30);
}
const MODE_NAMES: Record<string, string> = { idle: '灵动岛空闲', music: '灵动岛音乐', timer: '灵动岛计时器运行中', record: '灵动岛录制中', nav: '灵动岛导航', call: '灵动岛通话中' };
function galVisible(): number[] { const total = S.gallery.count + S.gallery.shots; const del = new Set(S.gallery.deleted); return Array.from({ length: total }, (_, i) => i).filter(i => !del.has(i)); }
let suppressClickUntil = 0;
let notifSuppressUntil = 0; // 通知左滑专用抑制：不占用全局 suppress，避免误吞紧随其后的主屏图标点击（round19 实测）
let camRec = { on: false, startedAt: 0 }; let lastShotAt = 0; let pendingToast = '';
function fmtDur(sec: number) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
function stopCamRec(): string { // 幂等；录制态只存内存，刷新不恢复（防幽灵录制）
  if (!camRec.on) return '';
  const sec = Math.floor((Date.now() - camRec.startedAt) / 1000); camRec = { on: false, startedAt: 0 };
  if (sec < 1) return '录制过短，未保存';
  const idx = S.gallery.count + S.gallery.shots; S.gallery.shots++;
  S.gallery.meta[idx] = { zoom: camZoom, front: camFront, mode: '视频' }; persist();
  return `视频已保存到相册（模拟，时长 ${fmtDur(sec)}）`;
}
function deletePhotos(ids: number[]) { // 撤销只移除本次 addedIds，不整数组覆盖（防吞掉后续删除）
  const added = ids.filter(i => !S.gallery.deleted.includes(i)); if (!added.length) return;
  S.gallery.deleted = [...S.gallery.deleted, ...added]; render();
  let undone = false;
  toast(`已删除 ${added.length} 张（模拟）`, { label: '撤销', fn: () => { if (undone) return; undone = true; S.gallery.deleted = S.gallery.deleted.filter(i => !added.includes(i)); render(); } });
}
let importing = false; // 导入写入后置位：任何 persist（render/tick/visibility/pagehide）不得用旧内存覆盖导入值
function persist() {
  if (importing) return;
  saveJSON(store, 'phone18:settings', settings); saveJSON(store, 'phone18:notifications', S.notifs);
  saveJSON(store, 'phone18:control-center', S.cc); saveJSON(store, 'phone18:gallery', S.gallery);
  saveJSON(store, 'phone18:notes', S.notes); saveJSON(store, 'phone18:calendar', S.events);
  saveJSON(store, 'phone18:music', S.music); saveJSON(store, 'phone18:recent', S.recent); saveJSON(store, 'phone18:weather', S.weather);
  saveJSON(store, 'phone18:messages', S.threads); saveJSON(store, 'phone18:calls', S.calls); saveJSON(store, 'phone18:alarms', S.alarms); saveJSON(store, 'phone18:mail', S.mails); saveJSON(store, 'phone18:maps', S.maps); saveJSON(store, 'phone18:files', S.files); saveJSON(store, 'phone18:health', S.health); saveJSON(store, 'phone18:wallet', S.wallet); saveJSON(store, 'phone18:store', S.storeApp);
  saveJSON(store, 'phone18:lastRoute', location.hash);
  (window as unknown as Record<string, unknown>).__PHONE_STATE__ = { screen: S.screen, app: S.app, overlay: S.overlay, settings, notifCount: S.notifs.length, unlocked: S.unlocked, lockCamera, galleryCount: galVisible().length, music: S.music, recent: S.recent, weather: S.weather, events: S.events, notes: S.notes.map(n => n.id), calc: { cur: calcState.cur, error: calcState.error, hist: calcState.hist.length }, browser: { tab: browserTab, tabs: browserTabs.map(t => ({ hist: [...t.hist], idx: t.idx })) }, cc: { ...S.cc }, gallery: { count: S.gallery.count, shots: S.gallery.shots, favs: [...S.gallery.favs], deleted: [...S.gallery.deleted] }, notifs: S.notifs.map(n=>n.id), unread: unreadTotal(), mailUnread: mailUnread(), mails: S.mails.map(m => m.id), threads: S.threads.map(t => t.id), calls: S.calls.length, inCall: Boolean(callMeta), maps: S.maps, nav: navState ? navState.plan.placeId : '', files: S.files.map(f => f.id), filesTrash: S.files.filter(f => f.trashed).length, health: { goal: S.health.goal, waterGoal: S.health.waterGoal, days: S.health.days.map(d => ({ ...d })) }, wallet: { cards: S.wallet.cards.map(c => c.id), defaultId: S.wallet.defaultId, txns: S.wallet.txns.length }, storeApp: { installed: { ...S.storeApp.installed }, wishlist: [...S.storeApp.wishlist], updates: updatesList(S.storeApp).map(a => a.id) } };
}
const THEME_COLORS: Record<Theme, string> = { light: '#eef2f7', dark: '#11141a', glass: '#dfe9f5', oled: '#000000' };
const WALLPAPERS: { id: Wallpaper; name: string }[] = [
  { id: 'aurora', name: '极光' }, { id: 'sunset', name: '落日' }, { id: 'ocean', name: '深海' },
  { id: 'forest', name: '森林' }, { id: 'dawn', name: '晨曦' }, { id: 'graphite', name: '石墨' }];
const wallpaperName = () => WALLPAPERS.find(w => w.id === settings.wallpaper)!.name;
function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[settings.theme]); // 浏览器 UI 色跟随四主题
  document.documentElement.style.setProperty('--speed', String(settings.speed));
  document.documentElement.classList.toggle('reduced', settings.reduced);
}
function go(screen: string, app = '') {
  if (lockCamera && !(screen === 'app' && app === 'camera')) { setLockCamera(false); screen = 'lock'; app = ''; } // 锁屏相机任何出口回锁屏，单点拦截
  S.jiggle = false;
  S.screen = screen; S.app = app; S.overlay = '';
  if (screen !== 'lock' && !lockCamera) S.unlocked = true; // 锁屏相机会话保持未解锁
  if (app && !S.recent.includes(app)) S.recent.unshift(app);
  if (app) { S.recent = [app, ...S.recent.filter(x => x !== app)].slice(0, 6); }
  const h = routeHash({ screen, app, params: {} });
  if (location.hash !== h) history.pushState(null, '', h);
  render(); persist();
}
function openApp(id: string) { // 未解锁单点守卫：仅相机可进（锁屏相机），其余入口（控制中心音乐/多任务恢复等）拒绝不绕过解锁
  if (!S.unlocked) { if (id === 'camera') setLockCamera(true); else { S.overlay = ''; render(); toast('请先解锁'); return; } }
  blip(settings.sound, 720); go('app', id);
}
function islandLabel() {
  const t = TRACKS[S.music.track]!;
  switch (S.islandMode) {
    case 'music': return `<span class="disc"></span><span>${esc(t.title)}</span><span class="bars"><i style="height:8px"></i><i style="height:14px;animation-delay:.15s"></i><i style="height:10px;animation-delay:.3s"></i></span>`;
    case 'timer': return `<span>⏱️</span><span data-testid="island-timer">${timerState.status === 'paused' ? '已暂停 ' : ''}${Math.floor(S.timerSec / 60)}:${String(S.timerSec % 60).padStart(2, '0')}</span>`;
    case 'record': { const sec = recStartedAt ? Math.floor((Date.now() - recStartedAt) / 1000) : 0; return `<span style="color:#ff453a">●</span><span data-testid="island-rec">录制中 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</span>`; }
    case 'nav': return navState ? `<span>⬆️</span><span data-testid="island-nav">${esc(navIslandText())}</span>` : `<span>🗺️</span><span data-testid="island-nav">导航未开始</span>`;
    case 'call': return `<span>📞</span><span>通话 ${Math.floor(S.callSec / 60)}:${String(S.callSec % 60).padStart(2, '0')}</span>`;
    default: return `<span style="opacity:.85">●</span>`;
  }
}
const tile = (hue: number, icon: string) => `<span class="tile" style="background:linear-gradient(145deg,hsl(${hue} 85% 62%),hsl(${hue + 40} 80% 45%))">${icon}</span>`;
function badgeFor(id: string): { n: number; unit: string } { // 角标单点：主屏/dock/搜索行显示与 aria-label 同源，显示封顶 99+、label 用真实数
  if (id === 'messages') return { n: unreadTotal(), unit: '条未读' };
  if (id === 'mail') return { n: mailUnread(), unit: '封未读' };
  if (id === 'store') return { n: updatesList(S.storeApp).length, unit: '个可更新' };
  return { n: 0, unit: '' };
}
const badgeText = (n: number) => (n > 99 ? '99+' : String(n));
function tileFor(a: { id: string; hue: number; icon: string }) { // 动态图标：日历显星期+日期、时钟显当前时间（tick 只改文本节点）；内容 aria-hidden，按钮 label 已有应用名
  const d = new Date();
  if (a.id === 'calendar') return `<span class="tile cal-tile" aria-hidden="true" style="background:linear-gradient(145deg,hsl(${a.hue} 85% 62%),hsl(${a.hue + 40} 80% 45%))"><small>${'周' + '日一二三四五六'[d.getDay()]}</small><b>${d.getDate()}</b></span>`;
  if (a.id === 'clock') return `<span class="tile clock-tile" aria-hidden="true" data-tile-clock style="background:linear-gradient(145deg,hsl(${a.hue} 85% 62%),hsl(${a.hue + 40} 80% 45%))">${nowTime()}</span>`;
  return tile(a.hue, a.icon);
}

function notifInner(n: Notif) {
  return `<span class="ic" style="background:linear-gradient(145deg,hsl(${n.hue} 85% 60%),hsl(${n.hue + 40} 80% 45%))">${n.icon}</span>
  <span style="flex:1"><b>${esc(n.title)}</b> <span class="muted">${esc(n.time)}</span><span class="notif-body">${esc(n.body)}</span></span>`;
}
function notifCard(n: Notif, clearable = false) {
  if (!clearable) return `<div class="notif glass rise" data-notif="${n.id}">${notifInner(n)}</div>`;
  const appId = notifAppId(n.app, APPS);
  // 主体按钮+✕兄弟按钮不嵌套；未知 app 名无按钮语义（组仍显示、✕/左滑可用）
  const main = appId
    ? `<button class="notif-main" data-notif-open="${n.id}" aria-label="${esc(n.app)}通知：${esc(n.title)}，打开${esc(n.app)}">${notifInner(n)}</button>`
    : `<div class="notif-main">${notifInner(n)}</div>`;
  return `<div class="notif glass rise" data-notif="${n.id}">${main}
  <button data-clear-notif="${n.id}" aria-label="清除${esc(n.app || '其他')}通知 ${esc(n.title)}">✕</button></div>`;
}
function lockHTML() {
  return `<div class="view"><div class="wallpaper wp-${settings.wallpaper}" id="wall" data-testid="wallpaper"></div><div class="lock" data-testid="lock-screen"><h1 class="sr">锁屏</h1>
    <div style="font-size:21px" aria-hidden="true">${S.unlocked ? '🔓' : '🔒'}</div>
    <div class="date">${todayStr()}</div><div class="clock" data-testid="lock-clock">${nowTime()}</div>
    <div class="wx" data-testid="lock-weather">${getCity().icon} ${S.weather.city} ${fmtT(cityTempC())}°${S.weather.unit} · ${getCity().cond}</div>
    <div data-testid="lock-notifs">${S.cc.focus ? `<button class="notif glass rise" data-open-notifs data-testid="focus-summary" aria-label="专注模式，${S.notifs.length} 条通知已静默，打开通知中心查看"><span class="ic">🌙</span><span style="flex:1"><b>专注模式</b><span class="notif-body">${S.notifs.length} 条通知已静默，仍可在通知中心查看</span></span></button>` : (S.notifs.slice(0, 3).map(n => `<button class="notif glass rise" data-open-notifs aria-label="通知 ${esc(n.title)}，打开通知中心">${notifInner(n)}</button>`).join('')
      + (S.notifs.length > 3 ? `<button class="lock-more glass rise" data-open-notifs data-testid="lock-notifs-more" aria-label="还有 ${S.notifs.length - 3} 条通知，打开通知中心查看全部">还有 ${S.notifs.length - 3} 条通知 ›</button>` : '')) || '<p class="muted" style="color:#fff">没有新通知</p>'}</div>
    <div class="lock-actions"><button class="round-btn glass ${S.cc.torch ? 'on' : ''}" data-lock-act="torch" aria-pressed="${S.cc.torch}" aria-label="手电筒${S.cc.torch ? '（已打开）' : ''}">🔦</button>
    <button class="round-btn glass" data-lock-act="camera" aria-label="打开相机">📷</button></div>
    <button class="unlock-hint" data-unlock data-testid="unlock">向上滑动解锁 ⌃</button></div></div>`;
}
// 主屏小组件（round24）：页内 grid 首行各占 2 列随页切换/inert/横滑；整块跳转不嵌套按钮；
// label 含摘要+动作、不 aria-live；长按不进 jiggle（不可编辑），jiggle 态点按退出编辑与图标一致；
// 数据 render 时取最新，跨午夜靠 tick 的 today 单点 render 更新（不新加 interval、不播报）
function widgetsHTML(p: number) {
  const jig = S.jiggle ? '（编辑模式，点击退出编辑）' : '';
  if (p === 0) {
    const w = getCity(); const base = cityTempC();
    const todayISO = localISO(new Date()); const next = pickNextEvent(S.events, todayISO);
    const todayCount = S.events.filter(e => e.date === todayISO).length;
    const d = new Date();
    return `<button class="widget glass rise" data-app="weather" data-widget="weather" data-testid="widget-weather" aria-label="天气小组件，${esc(S.weather.city)}，${esc(w.cond)}，${fmtT(base)} 度${S.weather.unit === 'F' ? '华氏' : '摄氏'}，打开天气${jig}">
      <span class="w-top"><span aria-hidden="true">${w.icon}</span> ${esc(S.weather.city)}</span><b class="w-big">${fmtT(base)}°${S.weather.unit}</b><span class="w-sub">${esc(w.cond)} · 最高 ${fmtT(base + 4)}° 最低 ${fmtT(base - 5)}°</span></button>
    <button class="widget glass rise" data-app="calendar" data-widget="calendar" data-testid="widget-calendar" aria-label="日历小组件，${d.getMonth() + 1}月${d.getDate()}日${'周' + '日一二三四五六'[d.getDay()]}，${todayCount ? `今日 ${todayCount} 个日程` : '今日无日程'}${next ? `，最近：${eventWhen(next.date, todayISO)} ${esc(next.title)}` : ''}，打开日历${jig}">
      <span class="w-top"><span aria-hidden="true">📅</span> ${'周' + '日一二三四五六'[d.getDay()]} · ${d.getMonth() + 1}月${d.getDate()}日</span><b class="w-big" style="font-size:17px">${next ? esc(next.title) : '无日程'}</b><span class="w-sub">${next ? `${eventWhen(next.date, todayISO)}${todayCount ? ` · 今日 ${todayCount} 个日程` : ''}` : '点按添加日程'}</span></button>`;
  }
  const todayISO = localISO(new Date()); const day = ensureToday(S.health, todayISO);
  const pct = Math.round(ringPct(day.steps, S.health.goal) * 100);
  const t = TRACKS[S.music.track]!;
  return `<button class="widget glass rise" data-app="health" data-widget="health" data-testid="widget-health" aria-label="健康小组件，今日步数 ${day.steps} 步，目标 ${S.health.goal} 步，${pct}%，饮水 ${day.water} 毫升，打开健康${jig}">
      <span class="w-top"><span aria-hidden="true">❤️</span> 今日步数</span><b class="w-big">${day.steps}<small> / ${S.health.goal} 步</small></b>
      <span class="w-bar" aria-hidden="true"><i style="transform:${barScale(pct)}"></i></span><span class="w-sub">${pct}% · 💧 ${day.water} / ${S.health.waterGoal} ml</span></button>
    <button class="widget glass rise" data-app="music" data-widget="music" data-testid="widget-music" aria-label="音乐小组件，${S.music.playing ? '正在播放' : '已暂停'}：${esc(t.title)}，${esc(t.artist)}，打开音乐${jig}">
      <span class="w-top"><span aria-hidden="true">${S.music.playing ? '▶' : '⏸'}</span> ${S.music.playing ? '正在播放' : '已暂停'}</span><b class="w-big" style="font-size:17px">${esc(t.title)}</b><span class="w-sub">${esc(t.artist)}</span></button>`;
}
function homeHTML() {
  const pages = [0, 1].map(p => `<div class="page" data-page="${p}" ${p === S.homePage ? '' : 'inert'} style="transform:translateX(${(p - S.homePage) * 105}%);opacity:${p === S.homePage ? 1 : 0};pointer-events:${p === S.homePage ? 'auto' : 'none'}">
    ${widgetsHTML(p)}
    ${APPS.filter(a => a.page === p).map((a, i) => { const bd = badgeFor(a.id);
      return `<button class="appicon rise" style="animation-delay:${i * 35}ms" data-app="${a.id}" data-testid="app-${a.id}" aria-label="${S.jiggle ? `${a.name}（编辑模式，点击退出编辑）` : `打开${a.name}${bd.n ? `，${bd.n} ${bd.unit}` : ''}`}">
      ${bd.n ? `<span class="badge pop" data-testid="${a.id}-badge">${badgeText(bd.n)}</span>` : ''}${tileFor(a)}<span>${a.name}</span></button>`; }).join('')}</div>`).join('');
  const dock = APPS.filter(a => a.dock);
  return `<div class="view"><div class="wallpaper wp-${settings.wallpaper}" data-testid="wallpaper"></div><div class="home ${S.jiggle ? 'jiggle' : ''}" data-testid="home-screen"><h1 class="sr">主屏幕</h1>
    ${S.jiggle ? '<button class="jiggle-done glass" data-jiggle-done data-testid="jiggle-done">完成</button>' : ''}
    <div class="pages" id="pages">${pages}</div>
    <button class="searchpill glass" data-search aria-keyshortcuts="Control+K Meta+K" aria-label="搜索（快捷键 ${KBD.search}）">🔍 搜索</button>
    <div class="dots" role="group" aria-label="主屏页面">${[0, 1].map(p => `<button data-home-page="${p}" aria-label="第 ${p + 1} 页" ${p === S.homePage ? 'aria-current="page"' : ''}><i class="${p === S.homePage ? 'on' : ''}"></i></button>`).join('')}</div>
    <div class="dock glass">${dock.map(a => { const bd = badgeFor(a.id);
      return `<button class="appicon" data-app="${a.id}" data-testid="dock-${a.id}" aria-label="${S.jiggle ? `${a.name}（编辑模式，点击退出编辑）` : `打开${a.name}${bd.n ? `，${bd.n} ${bd.unit}` : ''}`}">${bd.n ? `<span class="badge pop">${badgeText(bd.n)}</span>` : ''}${tileFor(a)}</button>`; }).join('')}</div>
  </div></div>`;
}
function appHead(title: string, extra = '') {
  return `<div class="apphead"><button class="iconbtn" data-home aria-label="返回主屏">‹</button><h1>${title}</h1>${extra}</div>`;
}
function searchRow(a: { id: string; name: string; icon: string }) { const bd = badgeFor(a.id);
  return `<button class="listrow" data-app="${a.id}" aria-label="打开${a.name}${bd.n ? `，${bd.n} ${bd.unit}` : ''}">${a.icon} ${a.name}${bd.n ? `<span class="rowbadge">${badgeText(bd.n)}</span>` : ''}</button>`; }
// 全局内容搜索：只搜可打开且无重副作用的条目（砍商店/地图/天气/音乐切曲/回收站，DeepSeek 第23轮审查）；
// 文件正文仅查询≥2字才扫（防每键扫大正文），钱包只匹配尾号、结果只显尾号
function searchEntriesAll(query: string): SearchEntry[] {
  const out: SearchEntry[] = [];
  APPS.forEach((a, i) => { const bd = badgeFor(a.id);
    out.push({ source: '应用', kind: 'app', id: a.id, title: a.name, body: a.id, sub: bd.n ? `${bd.n} ${bd.unit}` : '应用', icon: a.icon, at: 0, order: i }); });
  S.notes.forEach((n, i) => out.push({ source: '备忘录', kind: 'note', id: n.id, title: n.title || '无标题', body: n.body, sub: noteWhen(n), icon: '📝', at: n.updatedAt, order: i }));
  S.mails.forEach((m, i) => out.push({ source: '邮件', kind: 'mail', id: m.id, title: m.subject || '（无主题）', body: `${m.from} ${m.body}`,
    sub: `${m.from}${m.folder === 'outbox' ? ' · 已排队' : m.folder === 'archived' ? ' · 已归档' : m.folder === 'sent' ? ' · 已发送' : ''}${m.read ? '' : ' · 未读'}`, icon: '✉️', at: m.at, order: i }));
  S.threads.forEach((t, i) => { const last = t.msgs[t.msgs.length - 1];
    out.push({ source: '信息', kind: 'thread', id: t.id, title: t.name, body: t.msgs.map(x => x.text).join(' '),
      sub: t.unread ? `${t.unread} 条未读` : '会话', icon: '💬', at: last?.at ?? 0, order: i }); });
  const scanBody = query.trim().length >= 2;
  S.files.filter(f => !f.trashed).forEach((f, i) => out.push({ source: '文件', kind: 'file', id: f.id, title: f.name,
    body: scanBody ? f.content : '', sub: `${KIND_META[f.kind].label} · ${fmtSize(f.size)}`, icon: KIND_META[f.kind].icon, at: f.updatedAt, order: i }));
  S.events.forEach((e, i) => out.push({ source: '日历', kind: 'event', id: e.id, title: e.title, body: e.date, sub: e.date, icon: '📅', at: 0, order: i }));
  S.wallet.cards.forEach((c, i) => out.push({ source: '钱包', kind: 'card', id: c.id, title: c.title, body: `尾号 ${c.code}`,
    sub: `${WALLET_KIND[c.kind].label} · 尾号 ${c.code}`, icon: WALLET_KIND[c.kind].icon, at: 0, order: i }));
  return out;
}
function openSearchHit(hit: SearchHit) { // 深链单点：重查条目存在→设目标 App 内部状态→openApp（关浮层+守卫）→成功后标已读/清未读→焦点落目标
  const gone = () => { toast('内容已不存在'); };
  switch (hit.kind) {
    case 'app': openApp(hit.id); return;
    case 'note': { const n = S.notes.find(x => x.id === hit.id); if (!n) return gone();
      noteQuery = ''; noteEdit = n.id; noteDraft = { title: n.title, body: n.body }; pendingNoteFocus = true; openApp('notes'); return; }
    case 'mail': { const m = S.mails.find(x => x.id === hit.id); if (!m) return gone();
      mailQuery = ''; mailCompose = false; mailFolder = m.folder === 'outbox' ? 'sent' : m.folder; mailOpen = m.id;
      openApp('mail'); m.read = true; render(); $('[data-mail-back]')?.focus(); return; }
    case 'thread': { const t = S.threads.find(x => x.id === hit.id); if (!t) return gone();
      msgThread = t.id; msgDraft = ''; msgNearBottom = true; pendingMsgFocus = true;
      openApp('messages'); t.unread = 0; render(); return; }
    case 'file': { const f = S.files.find(x => x.id === hit.id && !x.trashed); if (!f) return gone();
      fileQuery = ''; fileCat = 'all'; fileOpen = f.id; fileDraft = { name: f.name, content: f.content };
      openApp('files'); $('[data-file-back]')?.focus(); return; }
    case 'event': { const e = S.events.find(x => x.id === hit.id); if (!e) return gone();
      calSel = e.date; calMonth = new Date(Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)) - 1, 1);
      openApp('calendar'); $(`[data-cal-day="${e.date}"]`)?.focus(); return; }
    case 'card': { const c = S.wallet.cards.find(x => x.id === hit.id); if (!c) return gone();
      walletForm = false; walletOpen = c.id; openApp('wallet'); $('[data-wallet-back]')?.focus(); return; }
  }
}
function overlayHTML() {
  if (S.overlay === 'control') {
    const t = (k: string, icon: string, label: string) => { const on = Boolean((S.cc as unknown as Record<string, unknown>)[k]);
      const st = k === 'timer' ? (timerState.status === 'paused' ? '已暂停' : on ? '计时中' : '未运行') : k === 'rec' ? (on ? '录制中' : '未运行') : (on ? '开' : '关');
      return `<button class="cc-tile" data-cc="${k}" aria-pressed="${on}" aria-label="${label}，${st}" data-testid="cc-${k}"><span class="g">${icon}</span>${label}<small data-cc-state>${st}</small></button>`; };
    return `<div class="scrim" data-close-overlay></div><div class="sheet glass" role="dialog" aria-modal="true" aria-label="控制中心" data-testid="control-center">
      <h3 style="margin:2px 0 14px">控制中心</h3><div class="cc-grid">
      ${t('flight', '✈️', '飞行模式')}${t('wifi', '📶', 'Wi-Fi')}${t('bt', '🛜', '蓝牙')}${t('focus', '🌙', '专注模式')}
      ${t('torch', '🔦', '手电筒')}${t('timer', '⏱️', '计时器')}${t('rec', '⏺️', '屏幕录制')}<button class="cc-tile" data-cc="music-cc" aria-label="打开音乐" data-testid="cc-music-cc"><span class="g">🎵</span>音乐<small>打开 ›</small></button></div>
      <label class="rowline" for="cc-bright">☀️ 亮度 <b data-bright-val>${S.cc.bright}%</b></label>
      <input type="range" id="cc-bright" min="5" max="100" value="${S.cc.bright}" data-bright aria-label="亮度" aria-valuetext="${S.cc.bright}%">
      <label class="rowline" for="cc-vol">🔊 音量 <b data-vol-val>${S.cc.vol}%</b></label>
      <input type="range" id="cc-vol" min="0" max="100" value="${S.cc.vol}" data-vol aria-label="音量" aria-valuetext="${S.cc.vol}%">
      <div class="card" style="margin:10px 0 0"><b>${esc(TRACKS[S.music.track]!.title)}</b><p class="muted">${S.music.playing ? '正在播放' : '已暂停'} · ${esc(TRACKS[S.music.track]!.artist)}</p>
      <button class="primary" data-cc-play>${S.music.playing ? '⏸ 暂停' : '▶ 播放'}</button></div></div>`;
  }
  if (S.overlay === 'notifs') return `<div class="scrim" data-close-overlay></div><div class="sheet glass" role="dialog" aria-modal="true" aria-label="通知中心" data-testid="notification-center">
    <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">通知中心${S.notifs.length ? ` <span class="muted" style="font-size:13px">共 ${S.notifs.length} 条</span>` : ''}</h3>
    ${S.notifs.length ? '<button data-clear-all>清除全部</button>' : ''}</div>
    ${S.cc.focus ? '<p class="muted" data-testid="focus-banner" style="margin:8px 0">🌙 专注模式开启中：通知已静默，仍在此处全量查看，点按仍可打开对应应用</p>' : ''}
    ${S.notifs.length ? groupNotifs(S.notifs).map((g, gi) => `<section role="group" aria-labelledby="notif-group-${gi}" data-testid="notif-group">
      <h4 class="notif-group-title" id="notif-group-${gi}">${esc(g.app)} · ${g.items.length} 条</h4>
      ${g.items.map(n => notifCard(n, true)).join('')}</section>`).join('')
      : '<div class="empty" data-testid="notif-empty" tabindex="-1">🎉<br>没有新通知</div>'}</div>`;
  if (S.overlay === 'switcher') return `<div class="switcher" role="dialog" aria-modal="true" aria-label="多任务" data-testid="app-switcher"><div class="cards">
    ${S.recent.map(id => { const a = appById(id)!; return `<div class="taskcard spot" data-task="${id}">${tileFor(a)}<b style="font-size:21px">${a.name}</b>
      <p class="muted">上滑关闭 · 点击恢复</p><button class="primary" data-resume="${id}">恢复 ${a.name}</button>
      <button data-close-task="${id}" aria-label="关闭${a.name}">关闭 ✕</button></div>`; }).join('') || '<div class="empty" style="color:#fff">没有最近应用<br><button class="primary" data-switcher-home style="margin-top:14px">回主屏</button></div>'}</div></div>`;
  if (S.overlay === 'search') return `<div class="scrim" data-close-overlay></div><div class="sheet glass" role="dialog" aria-modal="true" aria-label="搜索" data-testid="search-sheet">
    <input class="field" data-search-input placeholder="搜索应用与内容…" aria-label="全局搜索" aria-describedby="search-count">
    <p class="muted" id="search-count" data-search-count aria-live="polite" style="margin:10px 2px 0">全部应用，共 ${APPS.length} 个 · 输入可搜备忘录/邮件/信息/文件/日历/钱包</p>
    <div data-search-results style="margin-top:6px">${APPS.map(a => searchRow(a)).join('')}</div></div>`;
  return '';
}
function islandExpandedHTML() {
  if (S.overlay !== 'island') return '';
  const modes: [string, string][] = [['idle', '空闲'], ['music', '音乐'], ['timer', '计时器'], ['record', '录音'], ['nav', '导航'], ['call', '通话']];
  return `<div class="scrim" data-close-overlay></div><div class="sheet glass" role="dialog" aria-modal="true" aria-label="灵动岛活动" data-testid="island-sheet" style="top:118px">
    <h3 style="margin-top:0">灵动岛活动</h3><div class="seg">${modes.map(([k, l]) => `<button data-island-mode="${k}" aria-pressed="${S.islandMode === k}">${l}</button>`).join('')}</div>
    <p class="muted">当前：${S.islandMode}。左右滑动灵动岛也可切换活动，点击收起。</p>
    ${S.islandMode === 'music' ? `<button class="primary" data-cc-play>${S.music.playing ? '⏸ 暂停' : '▶ 播放'} ${esc(TRACKS[S.music.track]!.title)}</button>` : ''}
    ${S.islandMode === 'timer' ? `<button class="primary" data-timer-reset>重置 5:00</button>` : ''}
    ${callMeta ? `<button class="primary" data-end-call data-testid="island-end-call" style="background:#d70015">挂断 ${esc(callMeta.number)}</button>` : ''}
    ${navState ? `<button class="primary" data-end-nav data-testid="island-end-nav" style="background:#d70015">结束导航（去${esc(placeById(navState.plan.placeId)!.name)}）</button>` : ''}</div>`;
}

let camMode = '照片', camZoom = 1, camFront = false;
let searchCountTimer = 0;
let galView = -1, galZoom = 1, galSelect = false; const galSel = new Set<number>();
let calMonth = new Date(); let calSel = localISO(new Date());
interface CalcHist { text: string; result: number }
const freshCalc = () => ({ cur: '0', acc: null as number | null, op: '', fresh: true, error: false, expr: '', lastOp: '', lastOperand: 0, hist: [] as CalcHist[] });
let calcState = freshCalc();
const NOTE_NEW = '\0new'; // uid 只产字母数字、校验层拒含 \0 的 id，哨兵不可能与真实 id 冲突
let noteEdit = ''; let noteDraft = { title: '', body: '' }; let noteQuery = ''; let pendingNoteFocus = false;
interface BrowserTab { hist: string[]; idx: number }
const freshTabs = (): BrowserTab[] => [{ hist: ['concept://home'], idx: 0 }, { hist: ['concept://home'], idx: 0 }];
let browserTab = 0; let browserTabs = freshTabs();
const curTab = () => browserTabs[browserTab]!;
// 信息/电话内存态（不持久化）：当前会话/草稿/拨号/通话/待回复。pendingReplies 独立于 cleanup 的 timers，re-render 不清掉回复
let msgThread = ''; let msgDraft = ''; let msgNearBottom = true; let pendingMsgFocus = false; let replySeq = 0;
const pendingReplies = new Map<string, number>();
let dialNumber = ''; let callMeta: { number: string } | null = null;
const REPLIES = ['收到，这个想法不错', '哈哈，确实丝滑', '好，就这么定', '等下我再看看细节', '概念演示而已，别当真哦'];
function msgWhen(at: number): string {
  if (!at) return '';
  const d = new Date(at); const hm = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return localISO(d) === localISO(new Date()) ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
function deliverReply(threadId: string) { // 到达矩阵：已删/reset 后丢弃；正看该会话不计未读；别处未读+1+播报；不抢焦点/草稿
  pendingReplies.delete(threadId);
  const t = S.threads.find(x => x.id === threadId); if (!t) return;
  const text = REPLIES[replySeq++ % REPLIES.length]!;
  t.msgs = [...t.msgs, { id: uid(), from: 'them' as const, text, at: Date.now() }].slice(-200);
  const viewing = S.screen === 'app' && S.app === 'messages' && msgThread === threadId && !S.overlay;
  if (!viewing) { t.unread = Math.min(999, t.unread + 1); announce('msg:' + threadId + ':' + Date.now(), `收到${t.name}的新消息`); }
  // 用户在其他 App 输入时不整页 render 抢焦点/清未保存输入，仅落盘，角标下次 render 更新
  if (viewing || S.screen !== 'app' || S.app === 'messages') render(); else persist();
}
function scheduleReply(threadId: string) {
  if (pendingReplies.has(threadId)) return; // 连发多条只回一条
  pendingReplies.set(threadId, window.setTimeout(() => deliverReply(threadId), 1000));
}
function endCallCore(): boolean { // 单一出口幂等：记记录+清态+岛按优先级回落；调用方决定 render
  if (!callMeta && S.islandMode !== 'call') return false;
  if (callMeta) {
    const dur = callStartedAt ? Math.max(0, Math.floor((Date.now() - callStartedAt) / 1000)) : 0;
    if (/^[0-9*#+]{1,20}$/.test(callMeta.number)) S.calls = [{ id: uid(), number: callMeta.number, at: Date.now(), dur }, ...S.calls].slice(0, 30);
    callMeta = null;
  }
  callStartedAt = 0; S.callSec = 0;
  if (S.islandMode === 'call') S.islandMode = 'idle';
  refreshIsland(); announce('call:ended', '通话已结束');
  return true;
}
function startCall(number: string) {
  if (callMeta) { toast('正在通话中'); return; }
  if (S.cc.flight) { toast('飞行模式开启中，无法拨打（模拟）'); return; } // 已通话中开飞行不挂断，仅拒新拨
  callMeta = { number }; dialNumber = '';
  requestIslandMode('call'); toast(`正在呼叫 ${number}（模拟，不拨打真实电话）`);
}

function calcHistHTML(): string {
  return calcState.hist.length ? calcState.hist.map((h, i) => `<button class="listrow" data-calc-hist-row="${i}" aria-label="历史 ${esc(h.text)}，点按填回结果"><span>${esc(h.text)}</span></button>`).join('')
    : '<p class="muted">暂无记录 · 支持键盘输入</p>';
}
function filteredNotes(): Note[] {
  const q = noteQuery.trim().toLowerCase();
  return S.notes.filter(n => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
}
function noteMetaHTML(): string {
  const n = filteredNotes().length;
  return `<p class="muted" aria-live="polite" data-testid="note-count" style="margin:8px 2px 0">${noteQuery.trim() ? `找到 ${n} 条` : `共 ${n} 条`}${noteQuery.trim() && !n ? ' <button data-note-clear-search>清除搜索</button>' : ''}</p>`;
}
function noteListHTML(): string {
  const list = filteredNotes();
  return list.length ? list.map(n => `<button class="card note-card spot" data-note="${n.id}" aria-label="备忘录 ${esc(n.title || '无标题')}，${esc(noteWhen(n))}"><b>${esc(n.title || '无标题')}</b>
        <p class="muted">${esc(noteWhen(n))} · ${esc(n.body.slice(0, 42))}</p></button>`).join('')
    : `<div class="empty">${noteQuery.trim() ? '没有匹配的备忘录' : '暂无备忘录'}</div>`;
}
// 邮件内存态（不持久化）：页签/当前邮件/写信草稿/搜索/发送防连点
let mailFolder = 'inbox' as 'inbox' | 'starred' | 'archived' | 'sent';
let mailOpen = ''; let mailCompose = false; let mailDraft = { to: '', subject: '', body: '' }; let mailQuery = ''; let lastMailSendAt = 0; let pendingMailFocus = false;
const MAIL_TABS: [typeof mailFolder, string][] = [['inbox', '收件箱'], ['starred', '星标'], ['archived', '已归档'], ['sent', '已发送']];
const mailInTab = (m: Mail, tab = mailFolder) => tab === 'starred' ? m.starred : tab === 'sent' ? (m.folder === 'sent' || m.folder === 'outbox') : m.folder === tab;
const mailTabCount = (tab: typeof mailFolder) => S.mails.filter(m => mailInTab(m, tab)).length;
function filteredMails(): Mail[] { const q = mailQuery.trim().toLowerCase(); // 搜索仅当前页签、匹配原始文本（非转义后）
  return S.mails.filter(m => mailInTab(m) && (!q || m.from.toLowerCase().includes(q) || m.subject.toLowerCase().includes(q) || m.body.toLowerCase().includes(q))); }
function mailMetaHTML(): string { const n = filteredMails().length;
  return `<p class="muted" aria-live="polite" data-testid="mail-count" style="margin:8px 2px 0">${mailQuery.trim() ? `找到 ${n} 封` : `共 ${n} 封`}${mailQuery.trim() && !n ? ' <button data-mail-clear-search>清除搜索</button>' : ''}</p>`; }
function mailListHTML(): string { const list = filteredMails();
  if (!list.length) return `<div class="empty" data-testid="mail-empty">${mailQuery.trim() ? '没有匹配的邮件' : '此页签暂无邮件'}</div>`;
  return list.map(m => `<div class="thread-row"><button class="thread-main" data-mail-open="${m.id}" aria-label="${m.folder === 'outbox' ? '已排队，等待发送，' : m.read ? '' : '未读，'}${m.starred ? '已加星标，' : ''}来自 ${esc(m.from)}，主题 ${esc(m.subject || '无主题')}，${esc(msgWhen(m.at))}">
    <span style="flex:1;min-width:0"><b>${m.read ? '' : '<span aria-hidden="true" style="color:#0a84ff">● </span>'}${esc(m.from)}</b>
    <span class="thread-preview">${esc(m.subject || '（无主题）')}${m.folder === 'outbox' ? ' · 已排队' : ''}</span>
    <span class="thread-preview">${esc(m.body.slice(0, 42))}</span></span>
    <span class="muted">${msgWhen(m.at)}</span></button>
    <button class="iconbtn" data-mail-star="${m.id}" aria-pressed="${m.starred}" aria-label="${m.starred ? '取消星标' : '加星标'}：${esc(m.subject || '无主题')}">${m.starred ? '★' : '☆'}</button></div>`).join(''); }
// 地图状态：收藏/最近持久化；导航只存内存（刷新不恢复防幽灵），进度由 startedAt 推导不累加
let mapQuery = ''; let mapCat = '全部'; let mapSel = 'park'; let mapMode = 'walk' as TravelMode;
let navState: { plan: RoutePlan; startedAt: number; lastStep: number } | null = null;
const MAP_CATS = ['全部', '收藏', '餐饮', '文化', '交通', '自然'];
function filteredPlaces() { const q = mapQuery.trim().toLowerCase();
  return PLACES.filter(x => (mapCat === '全部' || (mapCat === '收藏' ? S.maps.favs.includes(x.id) : x.cat === mapCat)) && (!q || x.name.toLowerCase().includes(q) || x.cat.includes(q))); }
function mapMetaHTML(): string { const n = filteredPlaces().length;
  return `<p class="muted" aria-live="polite" data-testid="map-count" style="margin:8px 2px 0">${mapQuery.trim() ? `找到 ${n} 个地点` : `共 ${n} 个地点`}${mapQuery.trim() && !n ? ' <button data-map-clear-search>清除搜索</button>' : ''}</p>`; }
function mapListHTML(): string { const list = filteredPlaces();
  if (!list.length) return `<div class="empty" data-testid="map-empty">${mapQuery.trim() ? '没有匹配的地点' : mapCat === '收藏' ? '还没有收藏地点，点地点旁的星标收藏' : '此分类暂无地点'}</div>`;
  return list.map(x => `<div class="listrow" style="${mapSel === x.id ? 'background:var(--surface2)' : ''}">
    <button data-map-place="${x.id}" aria-pressed="${mapSel === x.id}" aria-label="${x.name}，${x.cat}，${fmtDistance(x.dist)}，${x.dir}方向" style="flex:1;text-align:left;display:flex;gap:12px;align-items:center"><span style="font-size:22px">${x.icon}</span><span><b>${x.name}</b><br><span class="muted">${x.cat} · ${fmtDistance(x.dist)} · ${x.dir}</span></span></button>
    <button data-map-fav="${x.id}" aria-pressed="${S.maps.favs.includes(x.id)}" aria-label="${S.maps.favs.includes(x.id) ? '取消收藏' : '收藏'}${x.name}" style="font-size:19px;padding:8px">${S.maps.favs.includes(x.id) ? '⭐' : '☆'}</button></div>`).join(''); }
function navIslandText(): string { if (!navState) return '导航未开始';
  const pr = navProgress(navState.plan, Date.now() - navState.startedAt);
  const step = navState.plan.steps[pr.stepIdx]!;
  return pr.done ? `已到达${placeById(navState.plan.placeId)!.name}` : `${step.short} · 剩 ${fmtDistance(pr.remainM)}`; }
function endNav(reason: 'ended' | 'arrived'): boolean { // 单一出口幂等；岛按优先级回落，不误清计时/录制/通话
  if (!navState) return false;
  const name = placeById(navState.plan.placeId)!.name; const key = 'nav:' + reason + ':' + navState.startedAt;
  navState = null; if (S.islandMode === 'nav') S.islandMode = 'idle'; refreshIsland(); // 到达/结束回落，不残留占位（占位仅手动滑入）
  announce(key, reason === 'arrived' ? `已到达${name}` : `导航已结束（去${name}）`);
  return true; }
function startNav(placeId: string) { // 已有导航直接覆盖；recents 在开始时写（真实意图），去重截断置顶
  const place = placeById(placeId); if (!place) return;
  const switching = Boolean(navState && navState.plan.placeId !== placeId);
  navState = { plan: routePlan(place, mapMode), startedAt: Date.now(), lastStep: 0 };
  S.maps.recents = [placeId, ...S.maps.recents.filter(x => x !== placeId)].slice(0, 6);
  mapSel = placeId; refreshIsland(); render();
  announce('nav:start:' + navState.startedAt, `导航开始，去${place.name}，${TRAVEL_NAMES[mapMode]}约 ${navState.plan.etaMin} 分钟`);
  toast(switching ? `导航已切换到${place.name}（模拟）` : `导航开始：去${place.name}（模拟，灵动岛显示进度）`); }
function flushOutbox(): number { // 单一 reconcile 出口、幂等：飞行关则排队转已发送，调用方合并 toast
  if (S.cc.flight) return 0; let n = 0;
  S.mails.forEach(m => { if (m.folder === 'outbox') { m.folder = 'sent'; n++; } });
  if (n) announce('mail:flushed:' + Date.now(), `${n} 封排队邮件已发送`);
  return n; }
// 文件内存态（不持久化）：分类/搜索/排序/详情 id 可保留、编辑草稿离开丢弃
let heartDraft = ''; let heartErr = false;
let fileCat = 'all' as FileCat; let fileQuery = ''; let fileSort = 'recent' as FileSort;
let fileOpen = ''; let fileDraft: { name: string; content: string } | null = null;
let lastFileCreateAt = 0; let pendingFileFocus = false;
const FILE_CATS: [FileCat, string][] = [['all', '全部'], ['doc', '文档'], ['img', '图片'], ['audio', '音频'], ['fav', '收藏'], ['trash', '最近删除']];
const fileWhen = (at: number) => at ? msgWhen(at) : '未知时间';
const curFiles = () => visibleFiles(S.files, fileCat, fileQuery, fileSort);
const fileDirty = () => { const f = S.files.find(x => x.id === fileOpen); return Boolean(f && fileDraft && (fileDraft.name !== f.name || fileDraft.content !== f.content)); };
function fileMetaHTML(): string { const n = curFiles().length;
  return `<p class="muted" aria-live="polite" data-testid="file-count" style="margin:8px 2px 0">${fileQuery.trim() ? `找到 ${n} 个文件` : `共 ${n} 个文件`}${fileQuery.trim() && !n ? ' <button data-file-clear-search>清除搜索</button>' : ''}</p>`; }
function fileListHTML(): string { const list = curFiles();
  if (!list.length) return `<div class="empty" data-testid="file-empty">${fileQuery.trim() ? '没有匹配的文件' : fileCat === 'trash' ? '最近删除是空的' : fileCat === 'fav' ? '还没有收藏文件，点文件旁的星标收藏' : '此分类暂无文件'}</div>`;
  return list.map(f => { const meta = KIND_META[f.kind];
    return `<div class="thread-row"><button class="thread-main" data-file="${f.id}" aria-label="${esc(f.name)}，${meta.label}，${fmtSize(f.size)}，${f.trashed ? '删除于' : '修改于'} ${esc(fileWhen(f.trashed ? f.trashedAt : f.updatedAt))}${f.fav ? '，已收藏' : ''}">
    <span style="font-size:24px" aria-hidden="true">${meta.icon}</span>
    <span style="flex:1;min-width:0"><b>${esc(f.name)}</b>
    <span class="thread-preview">${meta.label} · ${fmtSize(f.size)} · ${esc(fileWhen(f.trashed ? f.trashedAt : f.updatedAt))}</span></span></button>
    ${f.trashed
      ? `<button class="iconbtn" data-file-restore="${f.id}" aria-label="恢复 ${esc(f.name)}">↩</button><button class="iconbtn" data-file-purge="${f.id}" aria-label="彻底删除 ${esc(f.name)}">✕</button>`
      : `<button class="iconbtn" data-file-fav="${f.id}" aria-pressed="${f.fav}" aria-label="${f.fav ? '取消收藏' : '收藏'} ${esc(f.name)}">${f.fav ? '★' : '☆'}</button><button class="iconbtn" data-file-del="${f.id}" aria-label="删除 ${esc(f.name)}（移到最近删除）">✕</button>`}
    </div>`; }).join(''); }
// 钱包内存态（不持久化）：详情 id 保留、加卡草稿离开丢弃；余额单一真源 card.balance，流水仅展示
let walletOpen = ''; let walletForm = false;
const freshWalletDraft = () => ({ title: '', kind: 'transit' as CardKind, code: '', expiry: '' });
let walletDraft = freshWalletDraft(); let walletErr = ''; let lastWalletActAt = 0;
const walletCardLabel = (c: WalletState['cards'][number], today: string) => {
  const ex = expiryStatus(c.expiry, today);
  return `${c.title}，${WALLET_KIND[c.kind].label}，尾号 ${c.code}，余额 ${moneyLabel(c.balance)}${S.wallet.defaultId === c.id ? '，默认卡' : ''}${ex.status === 'none' ? '' : '，' + ex.label}`;
};
function walletTxnHTML(t: WalletState['txns'][number]): string {
  const card = S.wallet.cards.find(c => c.id === t.cardId);
  return `<div class="listrow"><span style="flex:1;min-width:0"><b>${esc(t.label || '模拟交易')}</b><br><span class="muted">${card ? esc(card.title) : '已删除卡'} · ${esc(msgWhen(t.at))}</span></span>
    <b aria-label="${t.amount > 0 ? '收入' : '支出'} ${moneyLabel(Math.abs(t.amount))}">${t.amount > 0 ? '+' : ''}${fmtMoney(t.amount)}</b></div>`;
}
function walletApply(cardId: string, amount: number, label: string): boolean { // 单一出口：校验余额→改余额→写流水→带撤销 toast（txnId 精确移除+增量回滚，余额不足拒绝撤销）
  const card = S.wallet.cards.find(c => c.id === cardId); if (!card) return false;
  const next = card.balance + amount;
  if (next < 0) { toast(`余额不足：${card.title} 仅剩 ${fmtMoney(card.balance)}（模拟）`); return false; }
  if (next > BALANCE_MAX) { toast('余额已达上限（模拟）'); return false; }
  const txn = { id: uid(), cardId, label, amount, at: Date.now() };
  card.balance = next; S.wallet.txns = [txn, ...S.wallet.txns].slice(0, TXNS_MAX); // 全局上限丢最旧，余额不靠流水派生
  announce(`wallet:${cardId}:${next}`, `${card.title} 余额 ${moneyLabel(next)}`);
  render();
  let undone = false;
  toast(`${label} ${fmtMoney(amount)}，${card.title} 余额 ${fmtMoney(next)}（模拟）`, { label: '撤销', fn: () => {
    if (undone) return; undone = true;
    const t = S.wallet.txns.find(x => x.id === txn.id); const c = S.wallet.cards.find(x => x.id === cardId);
    if (!t || !c) return; // 流水已被上限挤掉/卡已删：no-op，不凭空改余额
    if (c.balance - t.amount < 0) { toast('余额不足，无法撤销该笔（后续消费已花掉）'); return; }
    c.balance -= t.amount; S.wallet.txns = S.wallet.txns.filter(x => x.id !== t.id); render();
    toast(`已撤销${label}，${c.title} 余额 ${fmtMoney(c.balance)}（模拟）`); } });
  return true;
}

// 商店内存态（不持久化）：页签/分类/搜索/详情；安装进度独立 Map+token，不进 cleanup timers，
// 离开 App/锁屏/开浮层继续，取消清 timer+token 丢弃迟到完成；飞行只拒新发起、不中断已开始、不排队
let storeTab = 'today' as StoreTab; let storeCat = '全部' as StoreCat | '全部'; let storeQuery = ''; let storeOpen = '';
interface InstallJob { kind: 'install' | 'update'; pct: number; token: number; handle: number }
const installing = new Map<string, InstallJob>(); let installSeq = 0;
let storeBatch: { ids: Set<string>; done: number } | null = null; // 全部更新合并一条 toast
const storeMeta = (a: StoreApp) => `${a.cat} · ★ ${a.rating.toFixed(1)} · ${a.sizeMB} MB · v${a.version}`;
const storeRowLabel = (a: StoreApp) => {
  const job = installing.get(a.id);
  const state = job ? (job.kind === 'install' ? '正在安装' : '正在更新')
    : isInstalled(S.storeApp, a.id) ? (hasUpdate(S.storeApp, a) ? `已安装 v${S.storeApp.installed[a.id]}，可更新到 v${a.version}` : `已安装 v${S.storeApp.installed[a.id]}`) : '未安装';
  return `${a.name}，${a.cat}，评分 ${a.rating.toFixed(1)} 分，${a.sizeMB} MB，${state}${S.storeApp.wishlist.includes(a.id) ? '，已加入心愿单' : ''}`;
};
function storeActHTML(a: StoreApp): string { // 按钮 label 随状态；安装/更新中只给取消（不可卸载）
  const job = installing.get(a.id);
  if (job) return `<span class="loadbar" style="width:72px" data-store-progress="${a.id}" role="progressbar" aria-label="${job.kind === 'install' ? '正在安装' : '正在更新'} ${esc(a.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${job.pct}" aria-valuetext="${job.kind === 'install' ? '正在安装' : '正在更新'} ${esc(a.name)}，${job.pct}%"><i style="transform:${barScale(job.pct)}"></i></span>
    <button data-store-cancel="${a.id}" aria-label="取消${job.kind === 'install' ? '安装' : '更新'} ${esc(a.name)}">取消</button>`;
  if (!isInstalled(S.storeApp, a.id)) return `<button class="primary" data-store-act="get:${a.id}" aria-label="获取 ${esc(a.name)}（模拟安装）">获取</button>`;
  if (hasUpdate(S.storeApp, a)) return `<button class="primary" data-store-act="update:${a.id}" aria-label="更新 ${esc(a.name)} 到 v${a.version}（模拟）">更新</button>
    <button data-store-act="open:${a.id}" aria-label="打开 ${esc(a.name)}（模拟）">打开</button>`;
  return `<button data-store-act="open:${a.id}" aria-label="打开 ${esc(a.name)}（模拟）">打开</button>`;
}
function storeListHTML(): string {
  const list = visibleApps(S.storeApp, storeTab, storeCat, storeQuery);
  if (!list.length) return `<div class="empty" data-testid="store-empty">${storeQuery.trim() ? '没有匹配的应用' : storeTab === 'installed' ? '还没有已安装应用，去「今日」获取' : storeTab === 'wishlist' ? '心愿单是空的，点应用旁的 ♡ 加入' : storeTab === 'updates' ? '全部应用已是最新版本' : '此分类暂无应用'}</div>`;
  return list.map(a => `<div class="thread-row"><button class="thread-main" data-store-open="${a.id}" aria-label="${esc(storeRowLabel(a))}">
    <span style="font-size:24px" aria-hidden="true">${a.icon}</span>
    <span style="flex:1;min-width:0"><b>${esc(a.name)}</b><span class="thread-preview">${esc(storeMeta(a))}${isInstalled(S.storeApp, a.id) && hasUpdate(S.storeApp, a) ? ` · 已装 v${S.storeApp.installed[a.id]}` : ''}</span></span></button>
    <button class="iconbtn" data-store-wish="${a.id}" aria-pressed="${S.storeApp.wishlist.includes(a.id)}" aria-label="${S.storeApp.wishlist.includes(a.id) ? '移出心愿单' : '加入心愿单'} ${esc(a.name)}">${S.storeApp.wishlist.includes(a.id) ? '♥' : '♡'}</button>
    ${storeActHTML(a)}</div>`).join('');
}
function storeCountText(): string {
  const n = visibleApps(S.storeApp, storeTab, storeCat, storeQuery).length;
  return storeQuery.trim() ? `找到 ${n} 个应用` : `共 ${n} 个应用`;
}
function finishInstall(id: string, token: number) { // 单一完成出口：token 不匹配（已取消/reset）丢弃，不依赖 DOM
  const job = installing.get(id); if (!job || job.token !== token) return;
  clearInterval(job.handle); installing.delete(id);
  const app = catalogById(id); if (!app) return;
  const wasFocusStore = Boolean((document.activeElement as HTMLElement | null)?.closest?.('[data-testid="app-store"]'));
  S.storeApp.installed[id] = app.version;
  announce(`store:${id}:${job.kind}:${Date.now()}`, job.kind === 'install' ? `${app.name} 已安装` : `${app.name} 已更新到 v${app.version}`);
  let batchMsg = ''; const inBatch = Boolean(storeBatch && storeBatch.ids.has(id));
  if (inBatch) { storeBatch!.ids.delete(id); storeBatch!.done++;
    if (!storeBatch!.ids.size) { batchMsg = `已更新 ${storeBatch!.done} 个应用（模拟）`; storeBatch = null; } }
  render();
  if (wasFocusStore) $(`[data-store-act="open:${id}"]`)?.focus();
  if (batchMsg) toast(batchMsg);
  else if (!inBatch) toast(job.kind === 'install' ? `${app.name} 已安装（模拟）` : `${app.name} 已更新到 v${app.version}（模拟）`);
}
function startInstall(id: string, kind: 'install' | 'update'): boolean {
  const app = catalogById(id); if (!app || installing.has(id)) return false; // 重复点忽略
  if (kind === 'install' && isInstalled(S.storeApp, id)) return false;
  if (kind === 'update' && !hasUpdate(S.storeApp, app)) return false;
  if (S.cc.flight) { toast('飞行模式已开启，无法获取/更新应用（本地模拟不排队，关闭飞行后再试）'); return false; }
  const token = ++installSeq;
  const job: InstallJob = { kind, pct: 0, token, handle: 0 };
  job.handle = window.setInterval(() => { // 独立 timer：cleanup/re-render 不清，离开商店继续
    const cur = installing.get(id); if (!cur || cur.token !== token) return;
    cur.pct = Math.min(100, cur.pct + 25);
    if (cur.pct >= 100) { finishInstall(id, token); return; }
    // 进度只直改节点（全量 re-render 会 detach 取消按钮，用户点不到）；不在商店页时只更新状态
    const bar = document.querySelector<HTMLElement>(`[data-store-progress="${id}"]`);
    if (bar) { bar.setAttribute('aria-valuenow', String(cur.pct));
      bar.setAttribute('aria-valuetext', `${cur.kind === 'install' ? '正在安装' : '正在更新'} ${app.name}，${cur.pct}%`);
      setBar(bar.querySelector('i'), cur.pct); }
  }, 150);
  installing.set(id, job);
  announce(`store:${id}:start:${token}`, kind === 'install' ? `正在安装 ${app.name}` : `正在更新 ${app.name}`);
  render();
  $(`[data-store-cancel="${id}"]`)?.focus();
  return true;
}
function cancelInstall(id: string) {
  const job = installing.get(id); if (!job) return;
  clearInterval(job.handle); installing.delete(id);
  const app = catalogById(id);
  if (storeBatch && storeBatch.ids.delete(id) && !storeBatch.ids.size) {
    const done = storeBatch.done; storeBatch = null;
    render(); if (done) toast(`已更新 ${done} 个应用（模拟）`); else toast(`已取消${job.kind === 'install' ? '安装' : '更新'} ${app?.name ?? ''}`);
  } else { render(); toast(`已取消${job.kind === 'install' ? '安装' : '更新'} ${app?.name ?? ''}`); }
  announce(`store:${id}:cancel:${job.token}`, `已取消${job.kind === 'install' ? '安装' : '更新'} ${app?.name ?? ''}`);
  $(`[data-store-act$=":${id}"]`)?.focus();
}
function uninstallApp(id: string) {
  const app = catalogById(id); if (!app || installing.has(id) || !isInstalled(S.storeApp, id)) return; // 安装中不可卸载
  const version = S.storeApp.installed[id]!;
  delete S.storeApp.installed[id]; // 不删心愿单
  if (storeOpen === id) storeOpen = ''; // 详情卸载回列表（同钱包删卡）
  render();
  const rows = $$('[data-store-open]'); (rows[0] ?? $('[data-testid="store-summary"]'))?.focus?.();
  let undone = false;
  toast(`已卸载 ${app.name}（模拟）`, { label: '撤销', fn: () => {
    if (undone) return; undone = true;
    if (isInstalled(S.storeApp, id) || installing.has(id)) { toast(`${app.name} 已重新安装，撤销已跳过`); return; } // 窗口内重装不覆盖
    S.storeApp.installed[id] = version; render(); $(`[data-store-open="${id}"]`)?.focus();
    toast(`已恢复 ${app.name} v${version}（模拟）`); } });
}
function appHTML(id: string): string {
  switch (id) {
    case 'camera': { const vis = galVisible(); const latest = vis[vis.length - 1];
      const shutterLabel = camMode === '视频' ? (camRec.on ? '停止录制' : '开始录制') : '拍照';
      return `<div class="appview" data-testid="app-camera">${appHead('相机', `<button class="iconbtn" data-cam-flip aria-label="切换前后摄" ${camRec.on ? 'disabled' : ''}>🔄</button>`)}
      <div class="viewfinder"><canvas id="cam-canvas" width="520" height="690" role="img" aria-label="模拟取景框"></canvas>
      ${camMode === '人像' ? '<div class="portrait-ring" aria-hidden="true"></div>' : ''}<div class="flash" id="cam-flash"></div>
      <span class="glass" style="position:absolute;top:12px;left:12px;border-radius:999px;padding:5px 11px;font-size:12px">${camFront ? '前置' : '后置'} · ${camZoom}x · ${camMode}</span>
      ${camRec.on ? `<span class="glass" data-testid="cam-rec" style="position:absolute;top:12px;right:12px;border-radius:999px;padding:5px 11px;font-size:12px;color:#ff453a">● <span data-cam-rec-time>${fmtDur(Math.floor((Date.now() - camRec.startedAt) / 1000))}</span></span>` : ''}</div>
      <div class="seg" style="justify-content:center">${['照片', '视频', '人像'].map(m => `<button data-cam-mode="${m}" aria-pressed="${camMode === m}" ${camRec.on ? 'disabled' : ''}>${m}</button>`).join('')}
      ${[1, 2].map(z => `<button data-cam-zoom="${z}" aria-pressed="${camZoom === z}">${z}x</button>`).join('')}</div>
      <div style="display:flex;align-items:center;justify-content:space-around;padding:8px 22px 34px">
      <button class="thumb" data-app="gallery" aria-label="打开相册${latest === undefined ? '（暂无照片）' : ''}">${latest === undefined ? '<i style="background:var(--line)"></i>' : `<i style="background:${grad(latest)}"></i>`}</button>
      <button class="shutter ${camRec.on ? 'recording' : ''}" data-shutter data-testid="shutter" aria-label="${shutterLabel}" aria-pressed="${camRec.on}" ${Date.now() - lastShotAt < 330 ? 'disabled' : ''}></button>
      <span class="muted" data-testid="shot-count">已拍 ${S.gallery.shots}</span></div></div>`; }
    case 'gallery': {
      const vis = galVisible(); const pos = vis.indexOf(galView);
      if (galView >= 0 && pos < 0) galView = -1;
      if (galView >= 0) { const meta = S.gallery.meta[galView]; const fav = S.gallery.favs.includes(galView);
        return `<div class="appview"><div class="viewer" data-testid="gallery-viewer">
        <div class="bar" style="padding-bottom:12px"><button data-gal-back aria-label="返回列表">‹</button>
        <span aria-live="polite" data-testid="gal-pos">第 ${pos + 1} 张，共 ${vis.length} 张${pos === 0 ? '（已是第一张）' : ''}${pos === vis.length - 1 ? '（已是最后一张）' : ''}</span>
        <button data-gal-fav aria-pressed="${fav}" aria-label="${fav ? '已收藏，点击取消收藏' : '收藏'}">${fav ? '❤️' : '🤍'}</button></div>
        <div class="big"><i style="background:${grad(galView)};transform:scale(${galZoom})"></i></div>
        ${meta ? `<p style="text-align:center;color:#ccc;margin:0" data-testid="gal-meta">${meta.mode} · ${meta.front ? '前置' : '后置'} · ${meta.zoom}x</p>` : ''}
        <div class="bar"><button data-gal-prev aria-label="上一张" ${pos === 0 ? 'disabled' : ''}>◀</button><button data-gal-zoom aria-label="缩放">🔍 ${galZoom}x</button>
        <button data-gal-share aria-label="分享">↗ 分享</button><button data-gal-del aria-label="删除这张">🗑 删除</button>
        <button data-gal-next aria-label="下一张" ${pos === vis.length - 1 ? 'disabled' : ''}>▶</button></div></div></div>`; }
      const favVis = S.gallery.favs.filter(i => vis.includes(i)).length;
      return `<div class="appview" data-testid="app-gallery">${appHead('相册', `<button class="iconbtn" data-gal-select aria-pressed="${galSelect}" aria-label="${galSelect ? '退出多选' : '多选'}">${galSelect ? '✓' : '☑'}</button>`)}
        <p class="muted" style="padding:0 18px">${vis.length} 张 · 收藏 ${favVis}${galSelect ? ` · 已选 <b data-testid="gal-sel-count">${galSel.size}</b>` : ''}（代码生成的渐变图）</p>
        ${galSelect ? `<div class="seg" style="padding:0 16px 10px"><button data-gal-fav-sel data-testid="gal-fav-sel" ${galSel.size ? '' : 'disabled'}>❤️ 收藏所选</button>
        <button data-gal-del-sel data-testid="gal-del-sel" ${galSel.size ? '' : 'disabled'}>🗑 删除所选</button></div>` : ''}
        <div class="scroll">${vis.length ? `<div class="grid3">${vis.map(i => { const fav = S.gallery.favs.includes(i); const sel = galSel.has(i);
          return `<button data-gal="${i}" ${galSelect ? `aria-pressed="${sel}"` : ''} aria-label="照片 ${i + 1}${fav ? '，已收藏' : ''}${galSelect ? (sel ? '，已选' : '，未选') : ''}"><i style="background:${grad(i)}"></i>${fav ? '<span class="fav">❤️</span>' : ''}${sel ? '<span class="fav" style="left:6px;right:auto">✅</span>' : ''}</button>`; }).join('')}</div>`
        : '<div class="empty" data-testid="gal-empty">🖼️<br>相册是空的，去相机拍一张吧</div>'}</div></div>`;
    }
    case 'settings': return `<div class="appview" data-testid="app-settings">${appHead('设置')}<div class="scroll">
      <div style="padding:2px 16px 6px"><input class="field" type="search" data-settings-search data-testid="settings-search" value="${esc(settingsQuery)}" placeholder="搜索设置项…" aria-label="搜索设置项">
      <p class="muted" aria-live="polite" data-settings-count>${settingsQuery.trim() ? (setMatchCount() ? `找到 ${setMatchCount()} 个设置卡片` : '无匹配设置') : ''}</p>
      <div class="empty" data-settings-empty ${setMatchCount() ? 'hidden' : ''}>🔍<br>无匹配设置<br><button class="primary" data-settings-clear data-testid="settings-clear">清除搜索</button></div></div>
      <div class="card spot" ${setCardAttr('外观 主题 动效 壁纸 theme wallpaper')}><b>外观主题</b><div class="seg">${(['light', 'dark', 'glass', 'oled'] as Theme[]).map(t => `<button data-theme="${t}" aria-pressed="${settings.theme === t}" data-testid="theme-${t}">${{ light: '浅色', dark: '深色', glass: '液态玻璃', oled: 'OLED' }[t]}</button>`).join('')}</div>
      <b>动效速度</b><div class="seg">${[0.5, 1, 1.5].map(v => `<button data-speed="${v}" aria-pressed="${settings.speed === v}">${v}x</button>`).join('')}</div>
      <b>壁纸</b><div class="wp-grid" role="group" aria-label="壁纸">${WALLPAPERS.map(w => { const sel = settings.wallpaper === w.id; return `<button class="wp-opt" data-wallpaper="${w.id}" data-testid="wallpaper-${w.id}" aria-pressed="${sel}" aria-label="壁纸：${w.name}${sel ? '，已选中' : ''}"><span class="wp-thumb wp-${w.id}" aria-hidden="true"><i class="wp-check" data-wp-check ${sel ? '' : 'hidden'}>✓</i></span><span>${w.name}</span></button>`; }).join('')}</div>
      <p class="muted">锁屏与主屏共用，预览为原色，实际背景带可读性遮罩；随设置一并备份。</p></div>
      <div class="card" ${setCardAttr('减少动态效果 音效 灵动岛 reduced sound island')}>
      <div class="rowline"><span>减少动态效果</span><button class="switch" role="switch" aria-checked="${settings.reduced}" data-set-toggle="reduced" aria-label="减少动态效果"></button></div>
      <div class="rowline"><span>音效</span><button class="switch" role="switch" aria-checked="${settings.sound}" data-set-toggle="sound" aria-label="音效"></button></div>
      <div class="rowline"><span>灵动岛活动</span><button data-open-island>选择 ›</button></div></div>
      <div class="card" role="group" aria-label="连接与状态" ${setCardAttr('连接 wifi 蓝牙 飞行 专注 手电筒 亮度 音量 bluetooth flight focus torch brightness volume')}><b>连接与状态</b>
      ${([['wifi', 'Wi-Fi'], ['bt', '蓝牙'], ['flight', '飞行模式'], ['focus', '专注模式'], ['torch', '手电筒']] as const).map(([k, label]) => `<div class="rowline"><span>${label}</span><button class="switch" role="switch" aria-checked="${S.cc[k]}" data-cc="${k}" data-testid="set-cc-${k}" aria-label="${label}"></button></div>`).join('')}
      <label class="rowline" for="set-bright">☀️ 亮度 <b data-bright-val>${S.cc.bright}%</b></label>
      <input type="range" id="set-bright" min="5" max="100" value="${S.cc.bright}" data-bright aria-label="亮度" aria-valuetext="${S.cc.bright}%">
      <label class="rowline" for="set-vol">🔊 音量 <b data-vol-val>${S.cc.vol}%</b></label>
      <input type="range" id="set-vol" min="0" max="100" value="${S.cc.vol}" data-vol aria-label="音量" aria-valuetext="${S.cc.vol}%">
      <p class="muted">与控制中心共用同一状态，任一处修改另一处同步（模拟）。</p></div>
      <div class="card" ${setCardAttr('存储 备份 导出 导入 清空 storage backup export import reset')}><b>存储</b><p class="muted">所有数据仅保存在本机浏览器（phone18: 命名空间）${store.persistent ? '' : '；当前 localStorage 不可用，本次状态不会保留'}。</p>
      ${(() => { const u = backupUsage(k => store.get(k)); return `<p class="muted" data-testid="storage-usage">当前用量：${u.blocks} 个数据块 · 约 ${fmtBytes(u.bytes)}（不含页面路由，非浏览器配额）</p>`; })()}
      <div class="seg" style="padding:0"><button data-backup-export data-testid="backup-export">导出备份</button>
      <button data-backup-import data-testid="backup-import">导入备份</button></div>
      <input type="file" accept=".json,application/json" data-backup-file data-testid="backup-file" class="sr" aria-label="选择备份文件" tabindex="-1">
      <p class="muted">备份文件含本机全部模拟数据（备忘录、信息、邮件、健康、钱包尾号等），请妥善保管；导入会覆盖备份中包含的数据块。</p>
      <button class="primary" data-reset data-testid="reset-data">清空本地数据</button></div>
      <div class="card" data-testid="kbd-guide" ${setCardAttr('键盘 快捷键 keyboard shortcuts')}><b>键盘快捷键</b><p class="muted">${KBD.search} 打开全局搜索 · ${KBD.home} 回主屏 · Esc 关闭浮层/返回上一级。锁屏、弹窗/浮层打开或在输入框打字时不触发；主屏左右方向键切页。</p></div>
      <div class="card" ${setCardAttr('关于 版本 离线 安装 about offline')}><b>关于</b><p class="muted">Phone 18 Concept 是非官方概念设计，不代表任何真实产品、规格或发布信息，与任何厂商无关联。图标与图片均为自制 / 代码生成。可添加到主屏幕作为应用打开，离线也能打开（数据仍只存本机浏览器）。</p></div>
      </div></div>`;
    case 'music': { const t = TRACKS[S.music.track]!; return `<div class="appview ${S.music.playing ? 'playing' : ''}" data-testid="app-music">${appHead('音乐')}<div class="scroll">
      <div class="disc-big"><i>🎵</i></div><div style="text-align:center"><b style="font-size:21px">${esc(t.title)}</b>
      <p class="muted">${esc(t.artist)} · 概念专辑</p></div>
      <div class="progress"><i data-music-bar style="transform:${barScale(progressPct(S.music.pos, t.dur))}"></i></div>
      <div style="padding:0 22px"><input type="range" data-seek data-testid="music-seek" min="0" max="${t.dur}" step="1" value="${Math.floor(S.music.pos)}" aria-label="播放进度" aria-valuetext="${fmtDur(Math.floor(S.music.pos))} / ${fmtDur(t.dur)}"></div>
      <div style="display:flex;justify-content:space-between;padding:0 22px" class="muted"><span data-music-pos>${fmtDur(Math.floor(S.music.pos))}</span><span>${fmtDur(t.dur)}</span></div>
      <div class="controls"><button data-track="-1" aria-label="上一首">⏮</button>
      <button class="play" data-play data-testid="play-btn" aria-label="${S.music.playing ? '暂停' : '播放'}">${S.music.playing ? '⏸' : '▶'}</button>
      <button data-track="1" aria-label="下一首">⏭</button></div>
      <div class="seg" style="justify-content:center;padding:10px 16px 0">
      <button data-repeat data-testid="music-repeat" aria-label="循环模式：${{ off: '不循环', all: '列表循环', one: '单曲循环' }[S.music.repeat]}，点按切换">${{ off: '➡️ 不循环', all: '🔁 列表循环', one: '🔂 单曲循环' }[S.music.repeat]}</button>
      <button data-shuffle data-testid="music-shuffle" aria-pressed="${S.music.shuffle}" aria-label="随机播放">🔀 随机${S.music.shuffle ? '开' : '关'}</button></div>
      <p class="muted" style="text-align:center;padding:14px 30px">${esc(t.lyric)}</p>
      <div class="card"><b>播放队列</b>${TRACKS.map((x, i) => { const cur = i === S.music.track; return `<button class="listrow" data-pick-track="${i}" ${cur ? 'aria-current="true"' : ''} aria-label="${esc(x.title)}，${esc(x.artist)}${cur ? (S.music.playing ? '，播放中，点按暂停' : '，已暂停，点按播放') : ''}">${cur ? (S.music.playing ? '▶' : '⏸') : '🎵'} ${esc(x.title)}${cur ? `<span class="muted">${S.music.playing ? '播放中' : '已暂停'}</span>` : ''}<span class="muted" style="margin-left:auto">${esc(x.artist)}</span></button>`; }).join('')}</div></div></div>`; }
    case 'weather': { const w = getCity(); const base = cityTempC(); const now = new Date();
      const todayISO = localISO(now), tomorrowISO = localISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
      const parts = (settings.reduced || document.documentElement.classList.contains('eco')) ? '' : Array.from({ length: w.kind === 'sun' ? 14 : 42 }, (_, i) =>
      `<span class="particle" style="left:${(i * 37) % 100}%;animation-duration:${2.4 + (i % 5) * .5}s;animation-delay:${(i % 9) * .35}s;${w.kind === 'rain' ? 'height:13px;width:2px;border-radius:2px' : ''}"></span>`).join('');
      const hourly = Array.from({ length: 8 }, (_, i) => { const d = new Date(now.getTime() + i * 3600000); const t = base + Math.round(Math.sin(i) * 3);
        return `<div aria-label="${localISO(d) === todayISO ? '今天' : '明天'} ${d.getHours()} 时，${fmtT(t)} 度${S.weather.unit === 'F' ? '华氏' : '摄氏'}">${localISO(d) === todayISO ? '' : '明天<br>'}${d.getHours()}时<br><span style="font-size:19px">${w.icon}</span><br>${fmtT(t)}°</div>`; }).join('');
      const daily = Array.from({ length: 7 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        return `<div class="rowline"><span>${dayLabel(d, todayISO, tomorrowISO)} <span class="muted">${d.getMonth() + 1}/${d.getDate()}</span></span><span>${w.icon}</span><span class="muted">${fmtT(base - 5 + (i % 3))}° — ${fmtT(base + 4 - (i % 2))}°${S.weather.unit}</span></div>`; }).join('');
      return `<div class="appview" data-testid="app-weather">${appHead('天气')}<div class="scroll">
      <div class="seg" style="padding:0 16px">${Object.keys(CITIES).map(c => `<button data-city="${c}" aria-pressed="${S.weather.city === c}">${c}</button>`).join('')}
      ${(['C', 'F'] as const).map(u => `<button data-wx-unit="${u}" data-testid="wx-unit-${u}" aria-pressed="${S.weather.unit === u}" aria-label="${u === 'C' ? '摄氏度' : '华氏度'}">°${u}</button>`).join('')}</div>
      <div class="wx-hero">${parts}<div style="font-size:19px;font-weight:700">${S.weather.city}</div>
      <div class="wx-temp"><span data-temp>${fmtT(base)}</span>°${S.weather.unit}</div><div>${w.icon} ${w.cond} · 最高 ${fmtT(base + 4)}° 最低 ${fmtT(base - 5)}°</div>
      <p class="muted" aria-live="polite" data-testid="wx-updated" style="margin:6px 0 0">${S.weather.updatedAt ? `更新于 ${new Date(S.weather.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}（模拟）` : '模拟数据 · 尚未刷新'}</p>
      <div class="hourly" style="margin-top:18px">${hourly}</div></div>
      <div class="card"><b>7 日预报</b>${daily}</div>
      <button class="primary" style="margin:0 16px 22px" data-wx-refresh>刷新天气（模拟）</button></div></div>`; }
    case 'calendar': { const y = calMonth.getFullYear(), m = calMonth.getMonth(); const first = new Date(y, m, 1).getDay(); const days = new Date(y, m + 1, 0).getDate();
      const today = localISO(new Date());
      const cells = [...Array(first).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
      const dayEvents = S.events.filter(e => e.date === calSel);
      return `<div class="appview" data-testid="app-calendar">${appHead('日历', `<button class="iconbtn" data-cal-today aria-label="回到今天">◎</button>`)}
      <div style="display:flex;justify-content:space-between;align-items:center;padding:0 18px"><button data-cal-nav="-1" aria-label="上个月" ${y <= 1970 && m === 0 ? 'disabled' : ''}>‹</button>
      <b style="font-size:18px" aria-live="polite" data-testid="cal-month">${y} 年 ${m + 1} 月</b><button data-cal-nav="1" aria-label="下个月" ${y >= 2100 && m === 11 ? 'disabled' : ''}>›</button></div>
      <div class="cal-grid">${['日', '一', '二', '三', '四', '五', '六'].map(d => `<span class="dow">${d}</span>`).join('')}
      ${cells.map(d => { if (!d) return '<span></span>'; const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const n = S.events.filter(e => e.date === ds).length;
        return `<button data-cal-day="${ds}" class="${ds === today ? 'today' : ''} ${ds === calSel ? 'sel' : ''}" aria-pressed="${ds === calSel}" ${ds === today ? 'aria-current="date"' : ''} aria-label="${y} 年 ${m + 1} 月 ${d} 日${ds === today ? '，今天' : ''}${ds === calSel ? '，已选中' : ''}${n ? `，${n} 个日程` : ''}">${d}${n ? '<span aria-hidden="true">·</span>' : ''}</button>`; }).join('')}</div>
      <div class="card" style="margin-top:14px"><b>${calSel} 日程</b>
      ${dayEvents.length ? dayEvents.map(e => `<div class="rowline"><span>📌 ${esc(e.title)}</span><button data-event-del="${e.id}" aria-label="删除日程「${esc(e.title)}」">✕</button></div>`).join('') : '<p class="muted">暂无日程</p>'}
      <div style="display:flex;gap:8px;margin-top:10px"><input class="field" data-event-input maxlength="60" placeholder="新建事件…" aria-label="新建事件">
      <button class="primary" data-event-add data-testid="event-add">添加</button></div></div></div>`; }
    case 'calculator': { const NAMES: Record<string, string> = { C: '清除', '⌫': '退格', '%': '百分号', '÷': '除', '×': '乘', '-': '减', '+': '加', '±': '取反', '.': '小数点', '=': '等于' };
      return `<div class="appview" data-testid="app-calculator">${appHead('计算器')}
      <div class="calc-expr" data-calc-expr aria-live="polite">${esc(calcState.expr)}</div>
      <div class="calc-out" data-calc-out>${calcState.error ? '错误：除数不能为零' : esc(calcState.cur)}</div>
      <div class="calc-grid">${['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '±', '0', '.', '='].map(k =>
        `<button data-calc="${k}" class="${'÷×-+='.includes(k) ? 'op' : 'C⌫%±'.includes(k) ? 'fn' : ''}" aria-label="计算器 ${NAMES[k] ?? k}">${k}</button>`).join('')}</div>
      <div class="scroll"><div class="card"><b>历史</b> <button data-calc-clear-hist style="float:right" ${calcState.hist.length ? '' : 'disabled'}>清空</button>
      <div data-calc-hist>${calcHistHTML()}</div></div></div></div>`; }
    case 'notes': {
      if (noteEdit) { const isNew = noteEdit === NOTE_NEW;
        return `<div class="appview" data-testid="note-editor">${appHead('备忘录', isNew ? '' : `<button class="iconbtn" data-note-del aria-label="删除备忘录">🗑</button>`)}
        <div style="padding:0 16px"><input class="field" data-note-title value="${esc(noteDraft.title)}" maxlength="80" placeholder="标题" aria-label="标题" style="font-weight:700;font-size:18px;margin-bottom:10px">
        <textarea class="field" data-note-body maxlength="5000" placeholder="写点什么…" aria-label="内容">${esc(noteDraft.body)}</textarea>
        <button class="primary" data-note-save data-testid="note-save" style="margin-top:12px">保存</button>
        <button data-note-back style="margin-left:8px">返回列表</button></div></div>`; }
      return `<div class="appview" data-testid="app-notes">${appHead('备忘录', `<button class="iconbtn" data-note-new data-testid="note-new" aria-label="新建备忘录">＋</button>`)}
        <div style="padding:0 16px 10px"><input class="field" data-note-search value="${esc(noteQuery)}" placeholder="搜索备忘录…" aria-label="搜索备忘录">
        <div data-note-meta>${noteMetaHTML()}</div></div>
        <div class="scroll" data-note-list>${noteListHTML()}</div></div>`; }
    case 'browser': { const tab = curTab(); const url = tab.hist[tab.idx]!;
      return `<div class="appview" data-testid="app-browser">${appHead('浏览器')}
      <div class="addr"><button class="iconbtn" data-b-back ${tab.idx === 0 ? 'disabled' : ''} aria-label="后退${tab.idx === 0 ? '（已到最前）' : `到 ${esc(tab.hist[tab.idx - 1]!)}`}">‹</button><button class="iconbtn" data-b-fwd ${tab.idx >= tab.hist.length - 1 ? 'disabled' : ''} aria-label="前进${tab.idx >= tab.hist.length - 1 ? '（已到最后）' : `到 ${esc(tab.hist[tab.idx + 1]!)}`}">›</button>
      <input class="field" data-b-url value="${esc(url)}" aria-label="地址"><button class="primary" data-b-go>前往</button></div>
      <div class="loadbar"><i data-b-load style="transform:${barScale(100)}"></i></div>
      <div class="seg" style="padding:10px 16px 0">${browserTabs.map((t, i) => `<button data-b-tab="${i}" aria-pressed="${browserTab === i}" aria-label="标签 ${i + 1}，当前页 ${esc(browserTitle(t.hist[t.idx]!))}">标签 ${i + 1}</button>`).join('')}</div>
      <div class="scroll"><div class="card spot"><b>${esc(browserTitle(url))}</b>
      <p class="muted">本地 Mock 页面，不请求外部网络。当前地址：${esc(url)}（标签 ${browserTab + 1}）</p></div>
      <div class="card"><b>书签</b>${[['concept://design', '🎨 设计实验室'], ['concept://weather', '🌤️ 概念天气'], ['concept://home', '🏠 概念主页']].map(([u, l]) =>
        `<button class="listrow" data-b-bookmark="${u}" ${u === url ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</div>
      <div class="card"><b>历史</b> <button data-b-clear-hist style="float:right" ${tab.hist.length > 1 ? '' : 'disabled'}>清空</button>
      ${tab.hist.map((h, i) => `<button class="listrow" data-b-hist="${i}" ${i === tab.idx ? 'aria-current="page"' : ''} aria-label="历史 ${esc(h)}${i === tab.idx ? '（当前页）' : ''}"><span>${i === tab.idx ? '● ' : ''}${esc(h)}</span></button>`).join('')}</div></div></div>`; }
    case 'messages': {
      const t = S.threads.find(x => x.id === msgThread);
      if (t) return `<div class="appview" data-testid="msg-thread-view">
        <div class="apphead"><button class="iconbtn" data-msg-back aria-label="返回会话列表">‹</button><h1>${esc(t.name)}</h1></div>
        <div class="chat-log" data-msg-log role="log" aria-live="off" aria-label="与${esc(t.name)}的对话">
        ${t.msgs.map(m => `<div class="bubble ${m.from}"><span class="sr">${m.from === 'me' ? '我' : esc(t.name)}：</span>${esc(m.text)}<small>${msgWhen(m.at)}</small></div>`).join('') || '<div class="empty">暂无消息，发一条试试</div>'}</div>
        <div class="composer"><input class="field" data-msg-input maxlength="500" value="${esc(msgDraft)}" placeholder="发送消息（模拟）…" aria-label="消息输入">
        <button class="primary" data-msg-send data-testid="msg-send" ${msgDraft.trim() ? '' : 'disabled'}>发送</button></div></div>`;
      const sorted = [...S.threads].sort((a, b) => (b.msgs[b.msgs.length - 1]?.at ?? 0) - (a.msgs[a.msgs.length - 1]?.at ?? 0));
      return `<div class="appview" data-testid="app-messages">${appHead('信息')}
        <p class="muted" style="padding:0 18px" data-testid="msg-summary">${unreadTotal() ? `${unreadTotal()} 条未读` : '没有未读消息'} · 本地模拟，不发送真实短信</p>
        <div class="scroll">${sorted.length ? sorted.map(x => { const last = x.msgs[x.msgs.length - 1];
          return `<div class="thread-row"><button class="thread-main" data-msg-thread="${x.id}" aria-label="与${esc(x.name)}的会话${x.unread ? `，${x.unread} 条未读` : ''}${last ? `，最后一条：${esc(last.text.slice(0, 30))}` : ''}">
          <span class="avatar" style="background:linear-gradient(145deg,hsl(${x.hue} 85% 60%),hsl(${x.hue + 40} 80% 45%))" aria-hidden="true">${esc(x.name.slice(0, 1))}</span>
          <span style="flex:1;min-width:0"><b>${esc(x.name)}</b><span class="thread-preview">${last ? esc(last.text) : '暂无消息'}</span></span>
          <span class="muted">${last ? msgWhen(last.at) : ''}</span>${x.unread ? `<span class="unread-dot" data-testid="unread-${x.id}">${x.unread}</span>` : ''}</button>
          <button class="iconbtn" data-msg-del="${x.id}" aria-label="删除与${esc(x.name)}的会话">✕</button></div>`; }).join('')
        : '<div class="empty" data-testid="msg-empty">💬<br>暂无会话</div>'}</div></div>`; }
    case 'phone': {
      if (callMeta) return `<div class="appview" data-testid="app-phone">${appHead('电话')}
        <div class="scroll" style="text-align:center;padding-top:36px">
        <div style="font-size:54px" aria-hidden="true">📞</div>
        <b style="font-size:26px" data-testid="call-number">${esc(callMeta.number)}</b>
        <p class="muted">通话中（模拟，不拨打真实电话）· <span data-call-time data-testid="call-time">${fmtDur(S.callSec)}</span></p>
        <button class="primary" data-end-call data-testid="end-call" style="background:#d70015;margin-top:18px">挂断</button>
        <p class="muted">灵动岛同步显示通话时长，滑切离开通话也会挂断并记录。</p></div></div>`;
      return `<div class="appview" data-testid="app-phone">${appHead('电话')}
        <div class="scroll">
        <div class="dial-num" data-dial-num aria-live="polite" aria-label="已输入号码">${esc(dialNumber) || '<span class="muted">输入号码</span>'}</div>
        ${S.cc.flight ? '<p class="muted" style="text-align:center" data-testid="flight-hint">✈️ 飞行模式开启中，无法拨打</p>' : ''}
        <div class="keypad">${['1','2','3','4','5','6','7','8','9','*','0','#','+'].map(k =>
          `<button data-dial="${k}" aria-label="拨号键 ${k}">${k}</button>`).join('')}
          <button data-dial-back aria-label="删除一位" ${dialNumber ? '' : 'disabled'}>⌫</button>
          <button class="call-btn" data-dial-call data-testid="dial-call" aria-label="拨打${dialNumber ? ' ' + esc(dialNumber) : ''}" ${dialNumber ? '' : 'disabled'}>📞 拨打</button></div>
        <div class="card"><b>最近通话</b> <button data-calls-clear style="float:right" ${S.calls.length ? '' : 'disabled'}>清空</button>
        ${S.calls.length ? S.calls.map(c => `<button class="listrow" data-call-fill="${esc(c.number)}" aria-label="最近通话 ${esc(c.number)}，${msgWhen(c.at)}，时长 ${fmtDur(c.dur)}，点按填回号码"><span>📞 ${esc(c.number)}</span><span class="muted" style="margin-left:auto">${msgWhen(c.at)} · ${fmtDur(c.dur)}</span></button>`).join('')
        : '<p class="muted">暂无通话记录</p>'}</div>
        <p class="muted" style="text-align:center">模拟拨号，不拨打真实电话 · 支持键盘输入</p></div></div>`; }
    case 'clock': {
      const remain = timerRemainSec();
      const tStat = timerState.status === 'running' ? '计时中' : timerState.status === 'paused' ? '已暂停' : '未运行';
      return `<div class="appview" data-testid="app-clock">${appHead('时钟')}<div class="scroll">
      <div class="card"><b>世界时钟</b>${WORLD.map(w => `<div class="listrow"><span>${w.name}</span><span class="muted" style="margin-left:auto" data-world-clock="${w.tz || 'local'}">${worldTime(w.tz)}</span></div>`).join('')}</div>
      <div class="card"><b>计时器</b> <span class="muted" data-testid="timer-status">${tStat}</span>
        <div style="font-size:40px;text-align:center" data-timer-remain data-testid="timer-remain" aria-label="剩余 ${Math.floor(remain / 60)} 分 ${remain % 60} 秒">${fmtDur(remain)}</div>
        <div class="seg" style="justify-content:center">${[60, 300, 600, 1500].map(sec => `<button data-timer-preset="${sec}" aria-label="${sec / 60} 分钟计时器">${sec / 60} 分钟</button>`).join('')}</div>
        <div class="seg" style="justify-content:center;margin-top:8px">
        ${timerState.status === 'running' ? '<button class="primary" data-timer-pause data-testid="timer-pause">暂停</button>' : ''}
        ${timerState.status === 'paused' ? '<button class="primary" data-timer-resume data-testid="timer-resume">继续</button>' : ''}
        ${timerState.status !== 'idle' ? '<button data-timer-cancel data-testid="timer-cancel">取消计时</button>' : ''}
        </div><p class="muted">启动后灵动岛同步倒计时；暂停仍占岛显示已暂停，滑切离开灵动岛计时会取消。</p></div>
      <div class="card"><b>秒表</b> <span class="muted">不持久化，不上灵动岛</span>
        <div style="font-size:40px;text-align:center" data-sw-time data-testid="sw-time">${fmtSw(swElapsedMs())}</div>
        <div class="seg" style="justify-content:center">
        ${sw.status === 'running' ? '<button class="primary" data-sw-act="pause" data-testid="sw-pause">暂停</button><button data-sw-act="lap" data-testid="sw-lap">计次</button>' : `<button class="primary" data-sw-act="start" data-testid="sw-start">${sw.status === 'paused' ? '继续' : '开始'}</button>`}
        ${sw.status !== 'idle' ? '<button data-sw-act="reset" data-testid="sw-reset">复位</button>' : ''}</div>
        ${sw.laps.length ? `<div data-testid="sw-laps">${sw.laps.map((l, i) => `<div class="listrow"><span>计次 ${i + 1}</span><span class="muted" style="margin-left:auto">${fmtSw(l)}</span></div>`).join('')}</div>` : ''}</div>
      <div class="card"><b>闹钟</b> <span class="muted" data-testid="alarm-summary">${S.alarms.filter(a => a.enabled).length} 个已开启 · 本地模拟</span>
        ${S.alarms.length ? S.alarms.map(a => `<div class="listrow"><span><b>${a.time}</b> ${esc(a.label) || '闹钟'}</span>
          <span style="margin-left:auto;display:flex;gap:8px;align-items:center"><button class="switch" role="switch" aria-checked="${a.enabled}" data-alarm-toggle="${a.id}" aria-label="闹钟 ${a.time} ${esc(a.label)}"></button>
          <button data-alarm-del="${a.id}" aria-label="删除闹钟 ${a.time} ${esc(a.label)}">✕</button></span></div>`).join('') : '<p class="muted">暂无闹钟</p>'}
        <div style="display:flex;gap:8px;margin-top:10px"><input class="field" type="time" data-alarm-time value="${esc(alarmDraft.time)}" aria-label="闹钟时间" style="flex:1">
        <input class="field" data-alarm-label maxlength="30" value="${esc(alarmDraft.label)}" placeholder="标签" aria-label="闹钟标签" style="flex:1">
        <button class="primary" data-alarm-add data-testid="alarm-add">添加</button></div></div>
      </div></div>`; }
    case 'mail': {
      if (mailCompose) return `<div class="appview" data-testid="mail-compose">
        <div class="apphead"><button class="iconbtn" data-mail-compose-back aria-label="返回邮件列表">‹</button><h1>写邮件</h1></div>
        <div style="padding:0 16px" class="scroll">
        <input class="field" data-mail-to maxlength="60" value="${esc(mailDraft.to)}" placeholder="收件人邮箱" aria-label="收件人邮箱" style="margin-bottom:10px">
        <input class="field" data-mail-subject maxlength="80" value="${esc(mailDraft.subject)}" placeholder="主题（可空）" aria-label="主题" style="margin-bottom:10px">
        <textarea class="field" data-mail-body maxlength="3000" placeholder="正文（可空）" aria-label="正文">${esc(mailDraft.body)}</textarea>
        ${S.cc.flight ? '<p class="muted" data-testid="mail-flight-hint">✈️ 飞行模式开启中，发送后将排队，关闭飞行后自动发出（模拟）</p>' : ''}
        <button class="primary" data-mail-send data-testid="mail-send" style="margin-top:12px">发送（模拟）</button>
        <p class="muted">本地模拟，不发送真实邮件。草稿不保存，离开将丢弃。</p></div></div>`;
      const cur = S.mails.find(m => m.id === mailOpen);
      if (cur) return `<div class="appview" data-testid="mail-detail">
        <div class="apphead"><button class="iconbtn" data-mail-back aria-label="返回邮件列表">‹</button><h1>邮件</h1>
        <button class="iconbtn" data-mail-star="${cur.id}" aria-pressed="${cur.starred}" aria-label="${cur.starred ? '取消星标' : '加星标'}">${cur.starred ? '★' : '☆'}</button></div>
        <div class="scroll" style="padding:0 18px">
        <h2 style="margin:8px 0">${esc(cur.subject || '（无主题）')}</h2>
        <p class="muted">${esc(cur.from)} · ${esc(msgWhen(cur.at))}${cur.folder === 'outbox' ? ' · 已排队，等待发送' : ''}${cur.read ? '' : ' · 未读'}</p>
        <p style="white-space:pre-wrap;line-height:1.6">${esc(cur.body) || '<span class="muted">（无正文）</span>'}</p>
        <div class="seg" style="flex-wrap:wrap;margin-top:18px">
        ${cur.folder === 'inbox' ? '<button data-mail-archive data-testid="mail-archive">归档</button>' : ''}
        ${cur.folder === 'archived' ? '<button data-mail-archive data-testid="mail-archive">取消归档</button>' : ''}
        <button data-mail-toggle-read data-testid="mail-toggle-read">${cur.read ? '标为未读' : '标为已读'}</button>
        <button data-mail-del data-testid="mail-del" aria-label="删除来自 ${esc(cur.from)} 的邮件">删除</button></div></div></div>`;
      return `<div class="appview" data-testid="app-mail">${appHead('邮件', `<button class="iconbtn" data-mail-new data-testid="mail-new" aria-label="写邮件">✎</button>`)}
        <p class="muted" style="padding:0 18px" data-testid="mail-summary">${mailUnread() ? `${mailUnread()} 封未读` : '没有未读邮件'} · 本地模拟，不收发真实邮件</p>
        <div class="seg" role="tablist" aria-label="邮件文件夹" style="padding:0 16px">${MAIL_TABS.map(([k, l]) =>
          `<button role="tab" data-mail-tab="${k}" aria-selected="${mailFolder === k}" tabindex="${mailFolder === k ? 0 : -1}" aria-label="${l}，${mailTabCount(k)} 封">${l} ${mailTabCount(k)}</button>`).join('')}</div>
        <div style="padding:10px 16px 6px"><input class="field" type="search" data-mail-search value="${esc(mailQuery)}" placeholder="搜索当前页签…" aria-label="搜索邮件">
        <div data-mail-meta>${mailMetaHTML()}</div></div>
        <div class="scroll" data-mail-list role="tabpanel" aria-label="${MAIL_TABS.find(t => t[0] === mailFolder)![1]}">${mailListHTML()}</div></div>`; }
    case 'maps': { const sel = placeById(mapSel) ?? PLACES[0]!; const plan = routePlan(sel, mapMode);
      const nav = navState; const navPlace = nav ? placeById(nav.plan.placeId)! : null;
      const pr = nav ? navProgress(nav.plan, Date.now() - nav.startedAt) : null;
      return `<div class="appview" data-testid="app-maps">${appHead('地图')}<div class="scroll">
      <p class="muted" style="padding:0 18px" data-testid="map-summary">本地模拟地图，不定位、不联网${S.cc.flight ? ' · ✈️ 飞行模式中，离线数据可用' : ''}</p>
      <div class="mapbox" role="group" aria-label="模拟街区图">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="100" fill="#dcefe0"/><ellipse cx="14" cy="14" rx="20" ry="13" fill="#a8d8f0"/><path d="M0 78 Q30 68 55 76 T100 70 L100 100 L0 100 Z" fill="#bfe3f5"/><g stroke="#fff" stroke-width="3.2"><path d="M50 100 L50 0"/><path d="M0 46 L100 40"/><path d="M12 100 L78 0"/><path d="M0 22 L100 28"/></g><g stroke="#f5c86e" stroke-width="1.4"><path d="M50 100 L50 0"/><path d="M0 46 L100 40"/></g>
        <polyline points="50,72 ${(50 + sel.x) / 2},${(72 + sel.y) / 2} ${sel.x},${sel.y}" fill="none" stroke="#0a84ff" stroke-width="2.2" stroke-dasharray="3 2"/></svg>
        <span class="map-me" style="left:50%;top:72%" aria-hidden="true"></span>
        ${PLACES.map(x => `<button class="mappin ${mapSel === x.id ? 'sel' : ''}" style="left:${x.x}%;top:${x.y}%" data-map-place="${x.id}" data-testid="pin-${x.id}" aria-pressed="${mapSel === x.id}" aria-label="${x.name}，${fmtDistance(x.dist)}，${x.dir}方向">${x.icon}</button>`).join('')}
      </div>
      ${nav && navPlace && pr ? `<div class="card" data-testid="nav-card"><b>🧭 导航中：去${navPlace.name}</b>
        <p class="muted" style="margin:6px 0"><span data-nav-step>${esc(nav.plan.steps[pr.stepIdx]!.text)}</span> · 剩 <span data-nav-remain>${fmtDistance(pr.remainM)}</span> · ${TRAVEL_NAMES[nav.plan.mode]}</p>
        <div class="loadbar"><i data-nav-bar style="transform:${barScale((1 - pr.remainM / nav.plan.total) * 100)}"></i></div>
        <button class="primary" data-end-nav data-testid="end-nav" style="background:#d70015;margin-top:10px">结束导航</button></div>` : ''}
      <div style="padding:0 16px 6px"><input class="field" type="search" data-map-search data-testid="map-search" value="${esc(mapQuery)}" placeholder="搜索地点…" aria-label="搜索地点">
      <div data-map-meta>${mapMetaHTML()}</div></div>
      <div class="seg" style="padding:0 16px 8px" role="group" aria-label="地点分类">${MAP_CATS.map(c => `<button data-map-cat="${c}" aria-pressed="${mapCat === c}">${c}</button>`).join('')}</div>
      ${S.maps.recents.length && !mapQuery.trim() ? `<p class="muted" style="padding:0 18px" data-testid="map-recents">最近：${S.maps.recents.map(id => `<button data-map-place="${id}" style="text-decoration:underline">${placeById(id)!.name}</button>`).join(' · ')}</p>` : ''}
      <div data-map-list>${mapListHTML()}</div>
      <div class="card" data-testid="map-detail" style="margin-top:12px"><b style="font-size:18px">${sel.icon} ${sel.name}</b>
        <p class="muted" style="margin:6px 0">${sel.cat} · ${fmtDistance(sel.dist)} · ${sel.dir}方向<br>${sel.desc}</p>
        <div class="seg" role="group" aria-label="出行方式">${(['walk', 'bike', 'drive'] as TravelMode[]).map(m => `<button data-map-mode="${m}" aria-pressed="${mapMode === m}">${{ walk: '🚶 步行', bike: '🚲 骑行', drive: '🚗 驾车' }[m]}</button>`).join('')}</div>
        <p class="muted" data-testid="map-eta">${TRAVEL_NAMES[mapMode]}约 ${plan.etaMin} 分钟 · 全程 ${fmtDistance(plan.total)}</p>
        <div data-testid="map-steps">${plan.steps.map((st, i) => `<div class="listrow" data-nav-step-item="${i}"><span>${i + 1}. ${esc(st.text)}</span><span class="muted" style="margin-left:auto">${fmtDistance(st.dist)}</span></div>`).join('')}</div>
        ${nav && nav.plan.placeId === sel.id ? '<p class="muted">正在导航到此地，进度见上方与灵动岛。</p>' : `<button class="primary" data-map-start="${sel.id}" data-testid="map-start" style="margin-top:10px">${nav ? '切换导航到此地' : '开始导航'}（模拟）</button>`}
      </div></div></div>`; }
    case 'files': {
      const cur = S.files.find(f => f.id === fileOpen);
      if (cur) { if (!fileDraft) fileDraft = { name: cur.name, content: cur.content };
        const meta = KIND_META[cur.kind];
        return `<div class="appview" data-testid="file-detail">
        <div class="apphead"><button class="iconbtn" data-file-back aria-label="返回文件列表">‹</button><h1>文件</h1>
        ${cur.trashed ? '' : `<button class="iconbtn" data-file-fav="${cur.id}" aria-pressed="${cur.fav}" aria-label="${cur.fav ? '取消收藏' : '收藏'}">${cur.fav ? '★' : '☆'}</button>`}</div>
        <div class="scroll" style="padding:0 18px">
        <div style="text-align:center;font-size:54px" aria-hidden="true">${meta.icon}</div>
        <p class="muted" style="text-align:center" data-testid="file-meta">${meta.label} · ${fmtSize(cur.size)} · 修改于 ${esc(fileWhen(cur.updatedAt))}${cur.trashed ? ` · 删除于 ${esc(fileWhen(cur.trashedAt))}` : ''}</p>
        ${cur.trashed ? `<h2 style="text-align:center;margin:8px 0">${esc(cur.name)}</h2>
        <p class="muted" style="text-align:center">此文件在最近删除中，仍占用存储空间；彻底删除后释放。</p>
        <div class="seg" style="justify-content:center"><button class="primary" data-file-restore="${cur.id}" data-testid="file-restore">恢复</button>
        <button data-file-purge="${cur.id}" data-testid="file-purge">彻底删除</button></div>`
        : `<input class="field" data-file-name maxlength="60" value="${esc(fileDraft.name)}" aria-label="文件名" style="font-weight:700;margin-bottom:10px">
        ${cur.kind === 'doc' ? `<textarea class="field" data-file-content maxlength="20000" aria-label="文件内容" placeholder="写点什么…">${esc(fileDraft.content)}</textarea>`
          : `<p class="muted" style="text-align:center">本地模拟${meta.label}，无真实文件内容可预览。</p>`}
        <div class="seg" style="flex-wrap:wrap;margin-top:14px">
        <button class="primary" data-file-save data-testid="file-save">保存修改</button>
        <button data-file-dup data-testid="file-dup">复制一份</button>
        <button data-file-del="${cur.id}" data-testid="file-del">删除</button></div>
        <p class="muted">重命名/编辑保存不可撤销；删除可撤销。未保存修改离开将丢弃。本地模拟，不读取真实文件。</p>`}
        </div></div>`; }
      const used = storageUsed(S.files); const trash = trashUsed(S.files);
      const pct = Math.min(100, Math.max(0, used / FILE_QUOTA * 100));
      return `<div class="appview" data-testid="app-files">${appHead('文件', `<button class="iconbtn" data-file-new data-testid="file-new" aria-label="新建文本文件">＋</button>`)}
        <p class="muted" style="padding:0 18px" data-testid="file-summary">本地模拟文件，不读取真实文件系统</p>
        <div class="card" style="margin-top:0"><b>存储</b> <span class="muted" data-testid="file-storage">已用 ${fmtSize(used)} / ${fmtSize(FILE_QUOTA)}（含最近删除 ${fmtSize(trash)}）</span>
        <div class="loadbar" style="margin:10px 0 2px" role="progressbar" aria-label="存储已用" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="transform:${barScale(pct)}"></i></div></div>
        <div class="seg" style="padding:0 16px" role="group" aria-label="文件分类">${FILE_CATS.map(([k, l]) =>
          `<button data-file-cat="${k}" aria-pressed="${fileCat === k}">${l}</button>`).join('')}</div>
        <div style="padding:2px 16px 6px"><input class="field" type="search" data-file-search value="${esc(fileQuery)}" placeholder="搜索当前分类…" aria-label="搜索文件">
        <div data-file-meta>${fileMetaHTML()}</div></div>
        <div class="seg" style="padding:0 16px 8px" role="group" aria-label="排序方式">${([['recent', '最近修改'], ['name', '名称'], ['size', '大小']] as [FileSort, string][]).map(([k, l]) =>
          `<button data-file-sort="${k}" aria-pressed="${fileSort === k}">${l}</button>`).join('')}
        ${fileCat === 'trash' && S.files.some(f => f.trashed) ? '<button data-file-empty-trash data-testid="file-empty-trash" style="margin-left:auto">清空最近删除</button>' : ''}</div>
        <div class="scroll" data-file-list>${fileListHTML()}</div></div>`; }
    case 'health': { const today = localISO(new Date()); const day = ensureToday(S.health, today);
      const pct = ringPct(day.steps, S.health.goal); const C = 2 * Math.PI * 52;
      const win = weekWindow(S.health, today); const stats = weekStats(S.health, today);
      const barMax = Math.max(S.health.goal, stats.max, 1);
      const wk = '日一二三四五六';
      const wdOf = (i: number) => wk[(new Date(today + 'T12:00:00').getDay() - 6 + i + 7) % 7];
      const chartLabel = '近7天步数：' + win.map((d, i) => `${i === 6 ? '今天' : '周' + wdOf(i)} ${d ? d.steps + ' 步' : '无记录'}`).join('，') + `；平均 ${stats.avg} 步，达标 ${stats.met} 天`;
      const stepBtn = (act: string, label: string, dis: boolean) => `<button data-health-act="${act}" aria-label="${label}" ${dis ? 'disabled' : ''}>${label}</button>`;
      return `<div class="appview" data-testid="app-health">${appHead('健康')}<div class="scroll">
      <div class="card" style="text-align:center">
        <div role="progressbar" aria-label="今日步数" aria-valuemin="0" aria-valuemax="${S.health.goal}" aria-valuenow="${Math.min(day.steps, S.health.goal)}" aria-valuetext="已走 ${day.steps} 步，目标 ${S.health.goal} 步，${Math.round(pct * 100)}%" style="position:relative;width:140px;height:140px;margin:4px auto">
          <svg width="140" height="140" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="52" fill="none" stroke="var(--line)" stroke-width="13"/>
          <circle cx="70" cy="70" r="52" fill="none" stroke="#ff375f" stroke-width="13" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 70 70)"/></svg>
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><b style="font-size:30px" data-testid="health-steps">${day.steps}</b><span class="muted">步 / 目标 ${S.health.goal}${day.steps >= S.health.goal ? ' · 已达标 🎉' : ''}</span></div>
        </div>
        <div class="seg" style="justify-content:center">${stepBtn('steps-500', '减少 500 步', day.steps <= 0)}${stepBtn('steps+500', '增加 500 步', day.steps >= STEPS_MAX)}</div>
      </div>
      <div class="card"><b>💧 饮水</b> <span data-testid="health-water">${day.water} / ${S.health.waterGoal} ml</span>
        <div class="loadbar" style="margin:10px 0" role="progressbar" aria-label="今日饮水" aria-valuemin="0" aria-valuemax="${S.health.waterGoal}" aria-valuenow="${Math.min(day.water, S.health.waterGoal)}" aria-valuetext="已喝 ${day.water} 毫升，目标 ${S.health.waterGoal} 毫升"><i style="transform:${barScale(day.water / S.health.waterGoal * 100)}"></i></div>
        <div class="seg" style="margin:0">${stepBtn('water-250', '减少一杯 250 毫升', day.water <= 0)}<button class="primary" data-health-act="water+250" data-testid="health-drink" ${day.water >= WATER_MAX ? 'disabled' : ''}>喝一杯 +250ml</button></div></div>
      <div class="card"><b>😴 睡眠</b> <span data-testid="health-sleep">${fmtSleep(day.sleepMin)}</span>
        <div class="seg">${stepBtn('sleep-30', '减少 30 分钟睡眠', day.sleepMin <= 0)}${stepBtn('sleep+30', '增加 30 分钟睡眠', day.sleepMin >= SLEEP_MAX)}</div>
        <b>❤️ 心率</b> <span data-testid="health-heart">${day.heart ? day.heart + ' 次/分' : '未记录'}</span>
        <div class="seg" style="align-items:center"><input class="field" style="flex:1" type="number" inputmode="numeric" min="30" max="220" data-health-heart-input value="${esc(heartDraft)}" placeholder="30–220，空=未记录" aria-label="心率（次/分）" ${heartErr ? 'aria-invalid="true" aria-describedby="health-heart-err"' : ''}>
        <button data-health-act="heart-save" data-testid="health-heart-save">保存心率</button></div>
        ${heartErr ? '<p id="health-heart-err" role="alert" style="color:var(--danger);margin:4px 0 0">心率须在 30–220 之间，或留空表示未记录</p>' : ''}</div>
      <div class="card"><b>近 7 天步数</b> <span class="muted" data-testid="health-week">平均 ${stats.avg} 步 · 达标 ${stats.met} 天${stats.max ? ` · 最高 ${stats.max} 步` : ''}</span>
        <div role="img" aria-label="${esc(chartLabel)}" style="display:flex;align-items:flex-end;gap:8px;height:110px;margin-top:12px">
        ${win.map((d, i) => { const h = d ? Math.max(3, d.steps / barMax * 84) : 3; const met = d !== null && d.steps >= S.health.goal;
          return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px" aria-hidden="true"><span class="muted" style="font-size:11px">${d ? Math.round(d.steps / 100) / 10 + 'k' : '—'}</span>
          <div style="width:100%;max-width:30px;height:${h}px;border-radius:7px;background:${i === 6 ? '#ff375f' : met ? '#30d158' : 'var(--line)'};${i === 6 ? 'outline:2px solid currentColor;outline-offset:1px' : ''}"></div>
          <span class="muted" style="font-size:11px">${i === 6 ? '今天' : '周' + wdOf(i)}</span></div>`; }).join('')}
        </div></div>
      <div class="card"><b>目标设置</b>
        <p class="muted" style="margin:8px 0 4px">步数目标 <b data-testid="health-goal">${S.health.goal}</b> 步</p>
        <div class="seg" style="margin-top:0">${stepBtn('goal-1000', '步数目标减少 1000', S.health.goal <= 1000)}${stepBtn('goal+1000', '步数目标增加 1000', S.health.goal >= 30000)}</div>
        <p class="muted" style="margin:8px 0 4px">饮水目标 <b data-testid="health-water-goal">${S.health.waterGoal}</b> ml</p>
        <div class="seg" style="margin-top:0">${stepBtn('wgoal-250', '饮水目标减少 250 毫升', S.health.waterGoal <= 250)}${stepBtn('wgoal+250', '饮水目标增加 250 毫升', S.health.waterGoal >= 10000)}</div></div>
      <p class="muted" style="padding:0 18px 18px">本地模拟数据，不连接真实健康设备，不构成健康建议。步数/睡眠用反向按钮调整；饮水 +250 可撤销。</p>
      </div></div>`; }
    case 'wallet': { const today = localISO(new Date()); const cards = sortedCards(S.wallet);
      const cur = S.wallet.cards.find(c => c.id === walletOpen);
      if (cur) { const ex = expiryStatus(cur.expiry, today); const mine = S.wallet.txns.filter(t => t.cardId === cur.id);
        const canTop = cur.kind === 'transit' || cur.kind === 'member';
        return `<div class="appview" data-testid="app-wallet">${appHead('钱包', '<button class="iconbtn" data-wallet-back aria-label="返回卡包列表">‹</button>')}<div class="scroll">
        <div class="card spot" style="text-align:center;padding:24px 18px"><div style="font-size:44px" aria-hidden="true">${WALLET_KIND[cur.kind].icon}</div>
          <b style="font-size:20px">${esc(cur.title)}</b>${S.wallet.defaultId === cur.id ? ' <span class="muted">· 默认卡</span>' : ''}
          <p class="muted" style="margin:6px 0">${WALLET_KIND[cur.kind].label} · 尾号 ${cur.code} · ${ex.label}</p>
          <b style="font-size:30px" data-testid="wallet-balance" aria-label="余额 ${moneyLabel(cur.balance)}">${fmtMoney(cur.balance)}</b>
          <p class="muted">模拟余额，不产生真实支付</p>
          ${canTop ? `<div class="seg" style="justify-content:center">
            <button data-wallet-act="top10" data-testid="wallet-top10">模拟充值 ¥10</button>
            <button data-wallet-act="top50" data-testid="wallet-top50">模拟充值 ¥50</button>
            <button data-wallet-act="spend5" data-testid="wallet-spend5" ${cur.balance < 500 ? 'disabled' : ''}>模拟消费 ¥5</button></div>`
          : cur.kind === 'coupon' ? `<div class="seg" style="justify-content:center"><button class="primary" data-wallet-act="redeem" data-testid="wallet-redeem" ${cur.balance <= 0 ? 'disabled' : ''}>模拟核销（抵扣 ${fmtMoney(cur.balance)}）</button></div>`
          : '<p class="muted">入场时出示尾号（模拟票证，无真实效力）</p>'}
          <div class="seg" style="justify-content:center">
            ${S.wallet.defaultId !== cur.id ? '<button data-wallet-act="default" data-testid="wallet-set-default">设为默认卡</button>' : ''}
            <button data-wallet-act="delete" data-testid="wallet-delete" aria-label="删除 ${esc(cur.title)}">删除此卡</button></div></div>
        <div class="card"><b>本卡交易记录</b>${mine.length ? mine.map(walletTxnHTML).join('') : '<p class="muted">暂无记录</p>'}</div>
        </div></div>`; }
      return `<div class="appview" data-testid="app-wallet">${appHead('钱包', '<button class="iconbtn" data-wallet-add-toggle data-testid="wallet-add-toggle" aria-expanded="' + walletForm + '" aria-label="' + (walletForm ? '收起添加卡片' : '添加卡片') + '">＋</button>')}<div class="scroll">
      <p class="muted" style="padding:4px 18px 0" data-testid="wallet-disclaimer">本地模拟卡包：余额与交易均为模拟，不产生真实支付，不保存完整卡号（仅尾号）。</p>
      ${walletForm ? `<div class="card"><b>添加卡片（模拟）</b>
        <input class="field" style="margin-top:10px" data-wallet-title value="${esc(walletDraft.title)}" placeholder="名称，如：健身房会员卡" aria-label="卡片名称" maxlength="30" ${walletErr === 'title' ? 'aria-invalid="true" aria-describedby="wallet-err"' : ''}>
        <div class="seg" role="group" aria-label="卡片类型">${WALLET_KINDS.map(k => `<button data-wallet-kind="${k}" aria-pressed="${walletDraft.kind === k}">${WALLET_KIND[k].icon} ${WALLET_KIND[k].label}</button>`).join('')}</div>
        <input class="field" data-wallet-code value="${esc(walletDraft.code)}" placeholder="尾号 4 位数字" aria-label="尾号 4 位数字" inputmode="numeric" maxlength="4" ${walletErr === 'code' ? 'aria-invalid="true" aria-describedby="wallet-err"' : ''}>
        <label class="muted" style="display:block;margin:10px 0 4px">有效期（可选）<input class="field" type="date" data-wallet-expiry value="${esc(walletDraft.expiry)}" aria-label="有效期（可选）" ${walletErr === 'expiry' ? 'aria-invalid="true" aria-describedby="wallet-err"' : ''}></label>
        ${walletErr ? `<p id="wallet-err" role="alert" style="color:var(--danger);margin:6px 0">${walletErr === 'title' ? '请填写卡片名称' : walletErr === 'code' ? '尾号须为 4 位数字' : '有效期格式不正确'}</p>` : ''}
        <div class="seg"><button class="primary" data-wallet-add data-testid="wallet-add">添加</button>
        <button data-wallet-add-cancel>取消</button></div></div>` : ''}
      ${cards.length ? cards.map(c => { const ex = expiryStatus(c.expiry, today);
        return `<div class="thread-row"><button class="thread-main" data-wallet-card="${c.id}" aria-label="${esc(walletCardLabel(c, today))}">
          <span style="font-size:24px" aria-hidden="true">${WALLET_KIND[c.kind].icon}</span>
          <span style="flex:1;min-width:0"><b>${esc(c.title)}</b>${S.wallet.defaultId === c.id ? ' <span class="muted">· 默认</span>' : ''}
          <span class="thread-preview">${WALLET_KIND[c.kind].label} · 尾号 ${c.code}${ex.status === 'expired' || ex.status === 'today' || ex.status === 'soon' ? ' · ' + ex.label : ''}</span></span>
          <b>${fmtMoney(c.balance)}</b></button>
          ${S.wallet.defaultId !== c.id ? `<button class="iconbtn" data-wallet-default="${c.id}" aria-label="将 ${esc(c.title)} 设为默认卡">☆</button>` : ''}</div>`; }).join('')
        : '<div class="empty" data-testid="wallet-empty">卡包是空的，点右上角 ＋ 添加模拟卡片</div>'}
      <div class="card"><b>全部交易记录</b>${S.wallet.txns.length ? S.wallet.txns.map(walletTxnHTML).join('') : '<p class="muted">暂无记录，充值/消费后显示在这里（模拟）</p>'}</div>
      </div></div>`; }
    case 'store': {
      const cur = catalogById(storeOpen);
      if (cur) { const wished = S.storeApp.wishlist.includes(cur.id);
        return `<div class="appview" data-testid="app-store">${appHead('商店', '<button class="iconbtn" data-store-back aria-label="返回商店列表">‹</button>')}<div class="scroll">
        <div class="card spot" style="text-align:center;padding:24px 18px"><div style="font-size:48px" aria-hidden="true">${cur.icon}</div>
          <b style="font-size:20px">${esc(cur.name)}</b>
          <p class="muted" style="margin:6px 0">${esc(storeMeta(cur))}${isInstalled(S.storeApp, cur.id) ? ` · 已装 v${S.storeApp.installed[cur.id]}` : ''}</p>
          <p>${esc(cur.desc)}</p>
          <div class="seg" style="justify-content:center;align-items:center">${storeActHTML(cur)}
            <button data-store-wish="${cur.id}" aria-pressed="${wished}" aria-label="${wished ? '移出心愿单' : '加入心愿单'} ${esc(cur.name)}">${wished ? '♥ 已在心愿单' : '♡ 加入心愿单'}</button>
            ${isInstalled(S.storeApp, cur.id) && !installing.has(cur.id) ? `<button data-store-uninstall="${cur.id}" data-testid="store-uninstall" aria-label="卸载 ${esc(cur.name)}">卸载</button>` : ''}</div>
          <p class="muted">本地模拟商店：获取/更新/卸载均为模拟，不下载真实应用，不产生真实交易。</p></div>
        </div></div>`; }
      const ups = updatesList(S.storeApp);
      const TABS: [StoreTab, string][] = [['today', '今日'], ['installed', '已安装'], ['wishlist', '心愿单'], ['updates', `更新${ups.length ? ` (${ups.length})` : ''}`]];
      return `<div class="appview" data-testid="app-store">${appHead('商店')}<div class="scroll">
      <p class="muted" style="padding:4px 18px 0" data-testid="store-summary" tabindex="-1">本地模拟商店：目录与安装均为模拟，不下载真实应用，不产生真实交易。${S.cc.flight ? '飞行模式已开启，获取/更新暂不可用（不排队）。' : ''}</p>
      <div class="seg" style="padding:0 16px" role="group" aria-label="商店页签">${TABS.map(([k, l]) =>
        `<button data-store-tab="${k}" aria-pressed="${storeTab === k}">${l}</button>`).join('')}</div>
      ${storeTab === 'today' ? `<div class="seg" style="padding:0 16px" role="group" aria-label="应用分类">${(['全部', ...STORE_CATS] as const).map(c =>
        `<button data-store-cat="${c}" aria-pressed="${storeCat === c}">${c}</button>`).join('')}</div>` : ''}
      <div style="padding:2px 16px 6px"><input class="field" type="search" data-store-search value="${esc(storeQuery)}" placeholder="搜索应用…" aria-label="搜索应用">
      <p class="muted" aria-live="polite" data-store-count style="margin:8px 2px 0">${storeCountText()}${storeQuery.trim() ? ' <button data-store-clear-search>清除搜索</button>' : ''}</p></div>
      ${storeTab === 'updates' && ups.length ? `<div class="seg" style="padding:0 16px 8px"><button class="primary" data-store-update-all data-testid="store-update-all">全部更新（${ups.length}）</button></div>` : ''}
      <div data-store-list>${storeListHTML()}</div>
      </div></div>`; }
    default: { const a = appById(id); if (!a) return `<div class="appview">${appHead('应用')}<div class="empty">应用不存在</div></div>`;
      return `<div class="appview" data-testid="app-${id}">${appHead(a.name)}<div class="scroll">
      <div class="card spot" style="text-align:center;padding:30px 18px"><div style="font-size:56px">${a.icon}</div>
      <b style="font-size:20px">${a.name}（概念占位）</b><p class="muted">这是概念模拟的占位应用，不提供真实服务。</p>
      <button class="primary" data-mock-act data-testid="mock-act">点我试试</button>
      <p class="muted" data-mock-count>已互动 0 次</p></div>
      </div></div>`; }
  }
}

function selectorFor(el: Element | null): string {
  if (!el || el === document.body) return '';
  const d = (el as HTMLElement).dataset || {};
  if (d.testid) return `[data-testid="${d.testid}"]`;
  for (const k of ['zone','cc','clearNotif','islandMode','theme','speed','lockAct','app','bright','vol','search','openSwitcher','goLock','goHome','setToggle','camMode','camZoom','city','calDay','calc','note','bTab','pickTrack','track','gal','reset','task','resume','closeTask','homePage','wxUnit','calNav','eventDel','eventInput','bBookmark','bHist','calcHistRow','msgThread','msgDel','dial','callFill','timerPreset','swAct','alarmToggle','alarmDel','mailOpen','mailStar','mailTab','mapPlace','mapCat','mapMode','mapFav','mapStart','file','fileFav','fileCat','fileSort','fileDel','fileRestore','filePurge','healthAct','walletCard','walletAct','walletKind','walletDefault','storeOpen','storeAct','storeCancel','storeWish','storeTab','storeCat','storeSearch','notifOpen']) {
    if (k in d) { const attr = 'data-' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()); return d[k] ? `[${attr}="${d[k]}"]` : `[${attr}]`; }
  }
  const label = el.getAttribute('aria-label');
  if (label) return `[aria-label="${label.replace(/"/g, '')}"]`;
  return '';
}
function render() {
  if (S.jiggle && (S.screen !== 'home' || S.overlay)) S.jiggle = false;
  if (settingsQuery && !(S.screen === 'app' && S.app === 'settings')) settingsQuery = ''; // 离开设置页清查询（浮层覆盖时 app 仍为 settings，保留）
  if (noteEdit && !(S.screen === 'app' && S.app === 'notes')) { noteEdit = ''; noteDraft = { title: '', body: '' }; } // 离开备忘录（锁屏/主屏/切 App）草稿不残留
  if (camRec.on && !(S.screen === 'app' && S.app === 'camera' && !S.overlay)) pendingToast = stopCamRec();
  if (msgThread && !S.threads.some(t => t.id === msgThread)) { msgThread = ''; msgDraft = ''; }
  if (mailOpen && !S.mails.some(m => m.id === mailOpen)) mailOpen = '';
  if (walletOpen && !S.wallet.cards.some(c => c.id === walletOpen)) walletOpen = '';
  if (storeOpen && !catalogById(storeOpen)) storeOpen = '';
  if (walletForm && !(S.screen === 'app' && S.app === 'wallet' && !S.overlay)) { // 离开钱包/开浮层：加卡草稿统一丢弃
    if (walletDraft.title.trim() || walletDraft.code.trim() || walletDraft.expiry) pendingToast = '加卡草稿已丢弃';
    walletForm = false; walletDraft = freshWalletDraft(); walletErr = ''; }
  if (fileOpen && !S.files.some(f => f.id === fileOpen)) { fileOpen = ''; fileDraft = null; }
  if (fileDraft && !(S.screen === 'app' && S.app === 'files' && !S.overlay)) { // 离开文件/开浮层：详情 id 保留，编辑草稿统一丢弃
    if (fileDirty()) pendingToast = '文件未保存修改已丢弃'; fileDraft = null; }
  if (mailCompose && !(S.screen === 'app' && S.app === 'mail' && !S.overlay)) { // 所有离开入口统一丢弃草稿（render 兜底）
    const dirty = mailDraft.to.trim() || mailDraft.subject.trim() || mailDraft.body.trim(); const snap = { ...mailDraft };
    mailCompose = false; mailDraft = { to: '', subject: '', body: '' };
    if (dirty) pendingToast = '邮件草稿已丢弃'; void snap; }
  const focusSel = selectorFor(document.activeElement);
  cleanup(); applySettings();
  const onLight = S.screen === 'app';
  const view = S.screen === 'lock' ? lockHTML() : S.screen === 'home' ? homeHTML() : appHTML(S.app);
  document.getElementById('app')!.innerHTML = `
  <header class="topbar"><div class="brand">Phone 18 Concept<small>概念网页模拟器 · 非官方概念设计，点击、滑动、拖拽体验手机交互</small></div>
    <div class="seg" role="group" aria-label="主题">${(['light', 'dark', 'glass', 'oled'] as Theme[]).map(t => `<button data-theme="${t}" aria-pressed="${settings.theme === t}">${{ light: '浅色', dark: '深色', glass: '玻璃', oled: 'OLED' }[t]}</button>`).join('')}</div></header>
  <main class="stage"><div class="device-wrap"><div class="device"><div class="screen" id="screen" style="filter:brightness(${0.55 + S.cc.bright / 100 * 0.55})">
    ${view}
    <div class="statusbar ${onLight ? 'on-light' : ''}"><span data-clock>${nowTime()}</span><span aria-hidden="true" data-testid="status-icons">${S.cc.rec ? '<i class="rec-dot"></i>' : ''}${S.cc.flight ? '✈️' : '📶'}${S.cc.wifi && !S.cc.flight ? ' Wi-Fi' : ''}${S.cc.focus ? ' 🌙' : ''}<span class="sb-low">${S.cc.bt ? ' 🛜' : ''}${S.cc.torch ? ' 🔦' : ''}</span> 🔋86%</span><span class="sr" data-testid="status-summary">${[S.cc.flight ? '飞行模式' : S.cc.wifi ? 'Wi-Fi 已连接' : 'Wi-Fi 未连接', S.cc.bt ? '蓝牙已开启' : '', S.cc.focus ? '专注模式已开启' : '', S.cc.torch ? '手电筒已开启' : '', S.cc.rec ? '正在录制屏幕' : '', '电量 86%'].filter(Boolean).join('，')}</span>
      <span class="zones"><button data-zone="notifs" aria-label="打开通知中心"></button><button data-zone="island" aria-label="灵动岛"></button><button data-zone="control" aria-label="打开控制中心"></button></span></div>
    <button class="island ${S.overlay === 'island' ? 'expanded' : ''}" data-island data-testid="island" aria-label="灵动岛，当前 ${S.islandMode}">${islandLabel()}</button>
    ${overlayHTML()}${islandExpandedHTML()}${resetOpen ? `<div class="modal-wrap"><div class="modal" role="alertdialog" aria-modal="true" aria-label="清空确认" data-testid="reset-dialog"><h3>清空本地数据？</h3>
      <p class="muted">将清除本机全部本地模拟数据（系统设置、控制中心、通知与各应用数据、最近使用），恢复初始 Mock 并回到主屏。</p>
      <button class="primary" data-confirm-reset>确认清空</button> <button data-cancel-reset>取消</button></div></div>` : ''}${pendingImport ? `<div class="modal-wrap"><div class="modal" role="alertdialog" aria-modal="true" aria-label="导入确认" data-testid="import-dialog"><h3>导入备份？</h3>
      <p class="muted">将覆盖备份中包含的 ${pendingImport.entries.length} 个数据块（文件约 ${fmtBytes(pendingImport.bytes)}${pendingImport.ignored ? `，忽略 ${pendingImport.ignored} 个未知项` : ''}），未包含的数据保持不变。导入后页面会刷新。</p>
      <button class="primary" data-confirm-import data-testid="confirm-import">确认导入并覆盖</button> <button data-cancel-import>取消</button></div></div>` : ''}
    <button class="homebar ${onLight ? 'on-light' : ''}" data-homebar data-testid="homebar" aria-label="手势条：点击回主屏，上滑多任务"><i></i></button>
  </div></div></div>
  <aside class="panel glass spot" aria-label="控制面板"><h2>控制台</h2>
    <p>当前屏幕：<b data-testid="cur-screen">${S.screen === 'app' ? appById(S.app)?.name || S.app : S.screen}</b> · 主题 ${settings.theme} · 动效 ${settings.speed}x · 壁纸 ${wallpaperName()}</p>
    <p>手势：锁屏上滑解锁 · 左上角下拉通知 · 右上角下拉控制中心 · 手势条上滑多任务 · 主屏左右滑切页 · 长按图标抖动。</p>
    <div class="rowline"><span>减少动态效果</span><button class="switch" role="switch" aria-checked="${settings.reduced}" data-set-toggle="reduced" aria-label="减少动态效果"></button></div>
    <div class="rowline"><span>音效</span><button class="switch" role="switch" aria-checked="${settings.sound}" data-set-toggle="sound" aria-label="音效"></button></div>
    <b style="display:block;margin-top:12px">动效速度</b>
    <div class="seg">${[0.5, 1, 1.5].map(v => `<button data-speed="${v}" aria-pressed="${settings.speed === v}">${v}x</button>`).join('')}</div>
    <div class="seg"><button data-go-lock>🔒 锁屏</button><button data-go-home aria-keyshortcuts="Control+Shift+H Meta+Shift+H">🏠 主屏</button><button data-open-switcher>🗂 多任务</button></div>
    <p class="kbd-hint" data-testid="kbd-hint">快捷键：${KBD.search} 搜索 · ${KBD.home} 主屏 · Esc 返回。非官方概念：不代表任何真实产品，与任何厂商无关联。数据仅存本机。</p></aside></main>`;
  bind(); startLoops(); persist();
  if (S.islandMode !== lastRenderedMode) { const first = lastRenderedMode === ''; lastRenderedMode = S.islandMode; if (!first) announce('mode:' + S.islandMode, MODE_NAMES[S.islandMode]!); }
  if (pendingToast) { const m = pendingToast; pendingToast = ''; toast(m); }
  if (focusSel && document.activeElement === document.body && !pendingFocus && !pendingRestore) $(focusSel)?.focus();
}
function startTimer(sec = 300) { timerState = { status: 'running', endsAt: Date.now() + sec * 1000, remainingMs: 0 }; timerEndsAt = timerState.endsAt; S.cc.timer = true; S.timerSec = sec; }
function stopTimer() { timerState = { status: 'idle', endsAt: 0, remainingMs: 0 }; timerEndsAt = 0; S.cc.timer = false; }
function pauseTimer() { if (timerState.status !== 'running') return; timerState = { status: 'paused', endsAt: 0, remainingMs: Math.max(0, timerState.endsAt - Date.now()) }; timerEndsAt = 0; S.timerSec = Math.ceil(timerState.remainingMs / 1000); announce('timer:paused', '计时器已暂停'); }
function resumeTimer() { if (timerState.status !== 'paused') return; timerState = { status: 'running', endsAt: Date.now() + timerState.remainingMs, remainingMs: 0 }; timerEndsAt = timerState.endsAt; announce('timer:resumed', '计时器继续'); }
function checkAlarms() { // 到点/后台过点补触发一次；lastFired 日期键持久化去重，多闹钟合并一条
  const now = new Date(); const hm = now.toTimeString().slice(0, 5); const today = localISO(now);
  const due = S.alarms.filter(a => a.enabled && a.time <= hm && a.lastFired !== today);
  if (!due.length) return;
  due.forEach(a => { a.lastFired = today; }); persist();
  const text = due.map(a => `${a.time} ${a.label || '闹钟'}`).join('、');
  announce('alarm:' + today + ':' + due.map(a => a.id).join(','), `闹钟响了：${text}`);
  toast(`⏰ 闹钟：${text}`); blip(settings.sound, 880);
}
function syncMusicPos() { // 锚点为真源：pos 由 anchorPos+elapsed 推导，墙钟回拨 clamp 非负
  if (S.music.playing && musicAnchorAt) { const t = TRACKS[S.music.track]!; S.music.pos = Math.min(t.dur, S.music.pos + Math.max(0, (Date.now() - musicAnchorAt) / 1000)); musicAnchorAt = Date.now(); }
}
function reanchorMusic() { musicAnchorAt = S.music.playing ? Date.now() : 0; }
function tickOnce() { // 1s interval 与 visibilitychange 回前台共用；过期/播完只触发一次，不补多首/多秒
  const tISO = localISO(new Date());
  if (tISO !== lastToday) { if (calSel === lastToday) calSel = tISO; lastToday = tISO; ensureToday(S.health, tISO); render(); return; } // 跨午夜单点：补今日健康记录（幂等），不播报不抢焦点
  $$('[data-clock]').forEach(e => e.textContent = nowTime());
  $$('[data-tile-clock]').forEach(e => e.textContent = nowTime()); // 时钟图标只改文本节点，不整页 render 抢焦点
  $$('[data-world-clock]').forEach(e => { const tz = (e as HTMLElement).dataset.worldClock!; e.textContent = worldTime(tz === 'local' ? '' : tz); }); // 只改文本节点，不整页 render 抢焦点
  checkAlarms();
  const lc = $('[data-testid=lock-clock]'); if (lc) lc.textContent = nowTime();
  if (S.music.playing && !seeking) {
    syncMusicPos(); const t = TRACKS[S.music.track]!;
    if (S.music.pos >= t.dur) { onTrackEnd(); reanchorMusic(); render(); return; }
    setBar($('[data-music-bar]'), progressPct(S.music.pos, t.dur));
    const pos = $('[data-music-pos]'); if (pos) pos.textContent = fmtDur(Math.floor(S.music.pos));
    const seek = $<HTMLInputElement>('[data-seek]'); if (seek) { seek.value = String(Math.floor(S.music.pos)); seek.setAttribute('aria-valuetext', `${fmtDur(Math.floor(S.music.pos))} / ${fmtDur(t.dur)}`); }
    const before = S.islandMode; refreshIsland();
    if (S.islandMode !== before) { const isl = $('[data-island]'); if (isl) { isl.innerHTML = islandLabel(); isl.setAttribute('aria-label', `灵动岛，当前 ${S.islandMode}`); } lastRenderedMode = S.islandMode; announce('mode:' + S.islandMode, MODE_NAMES[S.islandMode]!); }
    if (Date.now() - lastMusicPersist > 5000) { lastMusicPersist = Date.now(); persist(); } // tick 落盘节流 5s；用户操作/隐藏/关页即时补写
  }
  if (camRec.on) { const e = $('[data-cam-rec-time]'); if (e) e.textContent = fmtDur(Math.max(0, Math.floor((Date.now() - camRec.startedAt) / 1000))); }
  if (S.cc.rec && recStartedAt) { const e = $('[data-testid=island-rec]'); if (e) e.textContent = `录制中 ${fmtDur(Math.max(0, Math.floor((Date.now() - recStartedAt) / 1000)))}`; }
  if (S.cc.timer && timerEndsAt) {
    const remain = Math.ceil((timerEndsAt - Date.now()) / 1000);
    if (remain <= 0) { stopTimer(); S.timerSec = 0; refreshIsland(); announce('timer:done', '计时器时间到'); render(); toast('计时器时间到'); return; }
    S.timerSec = remain; const e = $('[data-testid=island-timer]'); if (e) e.textContent = fmtDur(remain);
    const tr = $('[data-timer-remain]'); if (tr) tr.textContent = fmtDur(remain);
  }
  if (navState) { const pr = navProgress(navState.plan, Date.now() - navState.startedAt);
    if (pr.done) { const nm = placeById(navState.plan.placeId)!.name; endNav('arrived'); render(); toast(`已到达${nm}（模拟）`); blip(settings.sound, 880); return; }
    if (pr.stepIdx !== navState.lastStep) { navState.lastStep = pr.stepIdx; // 跳步只播当前步一次，不补播
      announce('nav:step:' + navState.startedAt + ':' + pr.stepIdx, navState.plan.steps[pr.stepIdx]!.text); }
    const islN = $('[data-testid=island-nav]'); if (islN && S.islandMode === 'nav' && S.overlay !== 'island') islN.textContent = navIslandText(); // 只改文本节点
    const st = $('[data-nav-step]'); if (st) st.textContent = navState.plan.steps[pr.stepIdx]!.text;
    const rm = $('[data-nav-remain]'); if (rm) rm.textContent = fmtDistance(pr.remainM);
    setBar($('[data-nav-bar]'), (1 - pr.remainM / navState.plan.total) * 100);
    $$('[data-nav-step-item]').forEach((el, i) => { const on = i === pr.stepIdx; el.classList.toggle('nav-cur', on); if (on) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current'); });
  }
  if (callMeta && callStartedAt) { S.callSec = Math.max(0, Math.floor((Date.now() - callStartedAt) / 1000));
    const isl = $('[data-island]'); if (isl && S.islandMode === 'call' && S.overlay !== 'island') isl.innerHTML = islandLabel();
    const ct = $('[data-call-time]'); if (ct) ct.textContent = fmtDur(S.callSec); } // 按选择器重查，不持旧节点
}
function startLoops() {
  every(1000, tickOnce);
  every(100, () => { const e = $('[data-sw-time]'); if (e && sw.status === 'running') e.textContent = fmtSw(swElapsedMs()); });
  const canvas = $<HTMLCanvasElement>('#cam-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d')!; let t0 = performance.now(); let raf = 0; let dead = false;
    let gradCache: { front: boolean; g: CanvasGradient } | null = null; let lastDraw = 0;
    const draw = (now: number) => {
      if (dead) return;
      if (document.hidden) { raf = window.setTimeout(() => draw(performance.now()), 500) as unknown as number; return; } // 隐藏不绘（录制计时走时间戳，不受影响）
      if (document.documentElement.classList.contains('eco') && now - lastDraw < 66) { raf = requestAnimationFrame(draw); return; } // eco 限 ~15fps
      lastDraw = now; const t = (now - t0) / 1000;
      ctx.save(); ctx.translate(260, 345); ctx.scale(camZoom * (camFront ? -1 : 1), camZoom); ctx.translate(-260, -345);
      if (!gradCache || gradCache.front !== camFront) { const g = ctx.createLinearGradient(0, 0, 0, 690); g.addColorStop(0, camFront ? '#fda4af' : '#7dd3fc'); g.addColorStop(.55, '#a5b4fc'); g.addColorStop(1, '#166534'); gradCache = { front: camFront, g }; }
      const g = gradCache.g;
      ctx.fillStyle = g; ctx.fillRect(0, 0, 520, 690);
      ctx.fillStyle = 'rgba(255,235,160,.95)'; ctx.beginPath(); ctx.arc(400 + Math.sin(t * .6) * 26, 130, 44, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(20,60,40,.75)';
      ctx.beginPath(); ctx.moveTo(0, 520); ctx.lineTo(150, 330); ctx.lineTo(300, 520); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(200, 540); ctx.lineTo(380, 360); ctx.lineTo(520, 540); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(14,80,120,.85)'; ctx.fillRect(0, 540, 520, 150);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(520 * i / 3, 0); ctx.lineTo(520 * i / 3, 690); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 690 * i / 3); ctx.lineTo(520, 690 * i / 3); ctx.stroke(); }
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3; const fx = 260 + Math.sin(t) * 60, fy = 330 + Math.cos(t * .8) * 40;
      ctx.strokeRect(fx - 52, fy - 52, 104, 104); ctx.restore();
      if (!settings.reduced && !document.hidden) raf = requestAnimationFrame(draw); else raf = window.setTimeout(() => draw(performance.now()), 900) as unknown as number;
    };
    raf = requestAnimationFrame(draw);
    rafCleanup = () => { dead = true; cancelAnimationFrame(raf); clearTimeout(raf); };
  }
}
function setOverlay(o: typeof S.overlay) {
  const next = S.overlay === o ? '' : o;
  if (next && !S.overlay) { triggerSel = selectorFor(document.activeElement); pendingFocus = true; }
  if (!next && S.overlay) pendingRestore = true;
  S.overlay = next; render();
}
function restoreNotif(gone: Notif, anchorId: string | null) { // 平铺锚点恢复：分组派生自动回原组原位，组空重建
  const at = anchorId ? S.notifs.findIndex(n => n.id === anchorId) : -1;
  if (at >= 0) S.notifs.splice(at + 1, 0, gone); else S.notifs.unshift(gone);
}
function removeNotif(id: string) {
  const idx = S.notifs.findIndex(n => n.id === id); if (idx < 0) return;
  const anchorId = idx > 0 ? S.notifs[idx - 1]!.id : null;
  const [gone] = S.notifs.splice(idx, 1); render();
  // 焦点不落 body：落相邻通知主体/清除按钮，无通知落空态
  ($('[data-notif-open]') || $('[data-clear-notif]') || $('[data-testid="notif-empty"]'))?.focus();
  let undone = false;
  toast('通知已清除', { label: '撤销', fn: () => {
    if (undone || S.notifs.some(n => n.id === gone!.id)) return; undone = true;
    restoreNotif(gone!, anchorId); render();
    $(`[data-notif-open="${gone!.id}"]`)?.focus();
  } });
}
function openNotif(id: string) { // 点通知：消费该条（可撤销）+深链打开对应 App 首页（无条目 id 不定位条目）；不改 App 未读/已读真源
  const idx = S.notifs.findIndex(n => n.id === id); if (idx < 0) return;
  const n = S.notifs[idx]!; const appId = notifAppId(n.app, APPS); if (!appId) return;
  if (!S.unlocked) { toast('请先解锁后打开'); return; } // 锁屏态通知中心内也不深链/不消费（守卫延伸）
  const anchorId = idx > 0 ? S.notifs[idx - 1]!.id : null;
  const [gone] = S.notifs.splice(idx, 1);
  openApp(appId); // 关浮层+打开 App；专注模式下同样允许（专注只静默不阻止主动查看）
  $('[data-home]')?.focus(); // 焦点落 App 首元素（返回主屏），不落 body
  let undone = false;
  toast(`已打开${n.app}，该通知已消费`, { label: '撤销', fn: () => {
    if (undone || S.notifs.some(x => x.id === gone!.id)) return; undone = true;
    restoreNotif(gone!, anchorId); render(); // 已在 App 内恢复不抢焦点，下次开通知中心可见
    $('[data-home]')?.focus();
  } });
}
function refreshIsland(keepManual = false) { // 单点优先级全序：录制 > 通话 > 计时(含暂停占岛) > 导航(活动路线) > 音乐(播放中) > 手动占位(idle/music/nav未开始)
  if (S.cc.rec) S.islandMode = 'record';
  else if (callMeta) S.islandMode = 'call';
  else if (S.cc.timer) S.islandMode = 'timer';
  else if (navState) S.islandMode = 'nav';
  else if (S.music.playing) { if (S.islandMode !== 'nav') S.islandMode = 'music'; } // nav 占位手动保留，音乐继续播
  else if (S.islandMode === 'record' || S.islandMode === 'timer' || S.islandMode === 'call' || (S.islandMode === 'music' && !keepManual)) S.islandMode = 'idle';
  // nav 无路线=占位态保留；music 仅手动滑入保留，暂停回落 idle（round5 语义）
}
function requestIslandMode(mode: typeof S.islandMode) { // 滑切与模式按钮统一入口：离开副作用模式先清理，显示仍过优先级 record>timer
  const prev = S.islandMode;
  if (prev !== mode) {
    if (prev === 'record' && S.cc.rec) { S.cc.rec = false; recStartedAt = 0; announce('record:stopped', '录制已停止'); }
    if (prev === 'timer' && S.cc.timer) stopTimer();
    if (prev === 'call') endCallCore(); // 滑切/按钮离开通话=挂断并记录（幂等）
    if (prev === 'nav' && navState) endNav('ended'); // 滑切离开导航=放弃路线；切 App 不走这里，导航后台继续
  }
  if (mode === 'timer' && !S.cc.timer) startTimer(300);
  if (mode === 'record' && !S.cc.rec) { S.cc.rec = true; recStartedAt = Date.now(); }
  if (mode === 'call' && prev !== 'call') { callStartedAt = Date.now(); S.callSec = 0; if (!callMeta) callMeta = { number: '模拟通话' }; }
  S.islandMode = mode; // nav 无路线进入占位态（不造假路线、不自动开始）；有路线滑入即显示真实进度
  refreshIsland(true); // 优先级覆盖手动请求，announce 只播实际显示（render 内）
  render();
}
let resetOpen = false; let resetTriggerSel = '';
let pendingImport: { entries: [string, string][]; ignored: number; bytes: number } | null = null; // 解析通过待确认，取消不写不刷新
let seeking = false; let shuffleHist: number[] = []; // 随机历史只存内存；关随机/点队列行时清空
let lastMusicPersist = 0;
function shuffleNext(auto: boolean): boolean { // 返回是否继续播放
  const cand = TRACKS.map((_, i) => i).filter(i => i !== S.music.track && !shuffleHist.includes(i));
  if (cand.length) { shuffleHist.push(S.music.track); S.music.track = cand[Math.floor(Math.random() * cand.length)]!; S.music.pos = 0; return true; }
  if (auto && S.music.repeat !== 'all') return false; // 一轮播完且非列表循环：停队尾
  shuffleHist = []; const rest = TRACKS.map((_, i) => i).filter(i => i !== S.music.track);
  S.music.track = rest[Math.floor(Math.random() * rest.length)]!; S.music.pos = 0; return true;
}
function onTrackEnd() { // 播完/拖到末尾（播放中）单一出口；只改状态，调用方 render
  if (S.music.repeat === 'one') { S.music.pos = 0; return; } // 单曲循环优先于随机
  if (S.music.shuffle) { if (!shuffleNext(true)) { S.music.pos = TRACKS[S.music.track]!.dur; S.music.playing = false; } refreshIsland(); return; }
  if (S.music.track < TRACKS.length - 1) { S.music.track++; S.music.pos = 0; }
  else if (S.music.repeat === 'all') { S.music.track = 0; S.music.pos = 0; }
  else { S.music.pos = TRACKS[S.music.track]!.dur; S.music.playing = false; refreshIsland(); }
}
function setHomePage(p: number) {
  const next = Math.min(1, Math.max(0, p)); if (next === S.homePage) return;
  const ae = document.activeElement as HTMLElement | null;
  const focusInPages = Boolean(ae?.closest?.('#pages'));
  S.homePage = next; render();
  if (focusInPages) $(`[data-home-page="${next}"]`)?.focus(); // 焦点不留在已 inert 的离页里
}
function closeTask(id: string) { // 上滑/按钮单一出口；撤销按锚点恢复、幂等、不重复插入
  const idx = S.recent.indexOf(id); if (idx < 0) return;
  const anchorId = idx > 0 ? S.recent[idx - 1]! : null;
  S.recent = S.recent.filter(x => x !== id);
  if (S.screen === 'app' && S.app === id) { if (lockCamera) { setLockCamera(false); S.screen = 'lock'; } else S.screen = 'home'; S.app = ''; history.pushState(null, '', routeHash({ screen: S.screen, app: '', params: {} })); } // 关掉当前App：锁屏相机回锁屏，其余回主屏
  render();
  let undone = false;
  toast(`已关闭${appById(id)?.name ?? ''}`, { label: '撤销', fn: () => {
    if (undone || S.recent.includes(id)) return; undone = true;
    const at = anchorId ? S.recent.indexOf(anchorId) : -1;
    if (at >= 0) S.recent.splice(at + 1, 0, id); else S.recent.unshift(id);
    S.recent = S.recent.slice(0, 6); render();
  } });
}
function bind() {
  const root = document.getElementById('app')!;
  // 滚动区键盘可达：tabindex=0 可聚焦后方向键滚动；已有 role（邮件 tabpanel）不覆盖角色，aria-label 供读屏与 render 后焦点恢复重查
  $$('.scroll', root).forEach(el => { el.setAttribute('tabindex', '0');
    if (!el.getAttribute('role')) { el.setAttribute('role', 'region'); el.setAttribute('aria-label', `${$('.apphead h1', root)?.textContent || '应用'}内容`); } });
  $$('[data-theme]', root).forEach(b => b.addEventListener('click', () => { settings.theme = b.dataset.theme as Theme; blip(settings.sound); render(); toast('主题已切换'); }));
  $$('[data-speed]', root).forEach(b => b.addEventListener('click', () => { settings.speed = Number(b.dataset.speed); render(); }));
  $$('[data-wallpaper]', root).forEach(b => b.addEventListener('click', () => { // 不整页 render：原地更新选中态保焦点，壁纸在锁屏/主屏下次渲染即生效
    const id = b.dataset.wallpaper as Wallpaper; if (id === settings.wallpaper) return;
    settings.wallpaper = id; blip(settings.sound); persist();
    $$('[data-wallpaper]', root).forEach(x => { const sel = x.dataset.wallpaper === id;
      x.setAttribute('aria-pressed', String(sel));
      x.setAttribute('aria-label', `壁纸：${WALLPAPERS.find(w => w.id === x.dataset.wallpaper)!.name}${sel ? '，已选中' : ''}`);
      const chk = x.querySelector('[data-wp-check]') as HTMLElement | null; if (chk) chk.hidden = !sel; });
    toast(`壁纸已切换为 ${wallpaperName()}`); }));
  { const si = $<HTMLInputElement>('[data-settings-search]', root);
    if (si) { let countTimer = 0; let lastCount = '';
      const applyFilter = () => { let n = 0; $$('[data-set-card]', root).forEach(c => { const hit = setCardMatch(c.dataset.setCard || ''); c.hidden = !hit; if (hit) n++; });
        const empty = $('[data-settings-empty]', root); if (empty) empty.hidden = n > 0;
        const text = settingsQuery.trim() ? (n ? `找到 ${n} 个设置卡片` : '无匹配设置') : '';
        clearTimeout(countTimer); countTimer = window.setTimeout(() => { if (text !== lastCount) { lastCount = text; const el = $('[data-settings-count]', root); if (el) el.textContent = text; } }, 300); };
      si.addEventListener('input', () => { settingsQuery = si.value; applyFilter(); }); // 输入只改 hidden 不 render，焦点不丢
      $('[data-settings-clear]', root)?.addEventListener('click', () => { settingsQuery = ''; si.value = ''; applyFilter(); si.focus(); });
    } }
  $$('[data-set-toggle]', root).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.setToggle as 'reduced' | 'sound'; settings[k] = !settings[k]; if (k === 'reduced') settings.reducedManual = true; render();
    toast(k === 'reduced' ? (settings.reduced ? '已减少动态效果' : '动态效果已开启') : (settings.sound ? '音效已开启' : '音效已关闭'));
  }));
  $$('[data-app]', root).forEach(b => {
    b.addEventListener('click', () => { if (Date.now() < suppressClickUntil) return; if (S.jiggle) { S.jiggle = false; render(); return; }
      if (b.dataset.widget === 'calendar') { // 深链显式设内部状态：跳到最近日程日（无则今天），不只 go(app)
        const todayISO = localISO(new Date()); const next = pickNextEvent(S.events, todayISO);
        calSel = next ? next.date : todayISO;
        calMonth = new Date(Number(calSel.slice(0, 4)), Number(calSel.slice(5, 7)) - 1, 1);
      }
      openApp(b.dataset.app!); });
    b.addEventListener('contextmenu', e => { if (S.screen === 'home') e.preventDefault(); });
    if (b.dataset.widget) onLongPress(b, () => { suppressClickUntil = Date.now() + 450; }); // 小组件不可编辑：长按不进 jiggle，仅抑制松手 click 防误开（round24 审查拍板）
    else onLongPress(b, () => { if (S.screen === 'home' && !S.jiggle) { suppressClickUntil = Date.now() + 450; S.jiggle = true; render(); $('[data-jiggle-done]')?.focus(); toast('编辑模式：点「完成」退出'); } });
  });
  $$('[data-home]', root).forEach(b => b.addEventListener('click', () => go('home')));
  $('[data-jiggle-done]', root)?.addEventListener('click', () => { S.jiggle = false; render(); });
  $$('[data-home-page]', root).forEach(b => b.addEventListener('click', () => setHomePage(Number(b.dataset.homePage))));
  $('[data-go-lock]', root)?.addEventListener('click', () => { setLockCamera(false); S.unlocked = false; go('lock'); });
  $('[data-go-home]', root)?.addEventListener('click', () => go('home'));
  $('[data-open-switcher]', root)?.addEventListener('click', () => setOverlay('switcher'));
  $('[data-unlock]', root)?.addEventListener('click', unlock);
  $$('[data-open-notifs]', root).forEach(b => b.addEventListener('click', () => setOverlay('notifs')));
  $$('[data-lock-act]', root).forEach(b => b.addEventListener('click', () => {
    if (b.dataset.lockAct === 'camera') { openApp('camera'); } // 锁屏相机不解锁，退出回锁屏（openApp 守卫+go 拦截）
    else { S.cc.torch = !S.cc.torch; render(); toast(S.cc.torch ? '手电筒已打开（模拟）' : '手电筒已关闭'); }
  }));
  const screen = $('#screen', root)!;
  onSwipe(screen, (d, e) => {
    if (!screen.isConnected) return; // 子元素处理中 re-render 后旧节点仍在冒泡路径，rect 为 0 会误判边缘手势
    if ((e.target as HTMLElement).closest?.('[data-task]')) return;
    if (S.overlay) { if (d === 'up') setOverlay(''); return; }
    if (S.screen === 'lock' && d === 'up') unlock();
    else if (S.screen === 'app' && S.app === 'gallery' && galView >= 0 && (d === 'right' || d === 'left')) { const vis = galVisible(); const p = vis.indexOf(galView); const np = Math.min(vis.length - 1, Math.max(0, p + (d === 'left' ? 1 : -1))); if (vis[np] !== undefined) galView = vis[np]!; render(); }
  });
  let downY = 0, downT = 0;
  screen.addEventListener('pointerdown', e => { downY = e.clientY; downT = Date.now(); });
  screen.addEventListener('pointerup', e => {
    if (!screen.isConnected || !downT) return; // downT=0：本轮绑定未见 pointerdown（手势中途 re-render），不得以 0 为起点误判边缘手势
    downT = 0;
    const r = screen.getBoundingClientRect(); const relY = e.clientY - r.top; const relX = (e.clientX - r.left) / r.width;
    if (downY - r.top < 56 && e.clientY - downY > 56 && !S.overlay) setOverlay(relX < .42 ? 'notifs' : 'control');
    if (r.bottom - downY < 44 && downY - e.clientY > 56) { if (Date.now() - downT > 380) setOverlay('switcher'); else go('home'); }
  });
  const bar = $('[data-homebar]', root)!;
  bar.addEventListener('click', () => { if (Date.now() < suppressClickUntil) return; if (S.screen !== 'lock') go('home'); else unlock(); });
  onLongPress(bar, () => { suppressClickUntil = Date.now() + 450; setOverlay('switcher'); }, 420);
  $$('[data-zone]', root).forEach(b => b.addEventListener('click', () => {
    const z = b.dataset.zone; if (z === 'notifs') setOverlay('notifs'); else if (z === 'control') setOverlay('control'); else setOverlay('island');
  }));
  const isl = $('[data-island]', root)!;
  isl.addEventListener('click', () => setOverlay('island'));
  onSwipe(isl, d => {
    const modes: typeof S.islandMode[] = ['idle', 'music', 'timer', 'record', 'nav', 'call'];
    const i = modes.indexOf(S.islandMode);
    requestIslandMode(modes[(i + (d === 'left' ? 1 : modes.length - 1)) % modes.length]!);
  });
  $$('[data-close-overlay]', root).forEach(b => b.addEventListener('click', () => setOverlay('')));
  $$('[data-island-mode]', root).forEach(b => b.addEventListener('click', () => requestIslandMode(b.dataset.islandMode as typeof S.islandMode)));
  $('[data-open-island]', root)?.addEventListener('click', () => setOverlay('island'));
  $('[data-timer-reset]', root)?.addEventListener('click', () => { startTimer(300); render(); });
  $$('[data-end-call]', root).forEach(b => b.addEventListener('click', () => { if (endCallCore()) { S.overlay = ''; render(); toast('通话已结束'); } }));
  // control center
  const CC_NAMES: Record<string, string> = { flight: '飞行模式', wifi: 'Wi-Fi', bt: '蓝牙', focus: '专注模式', torch: '手电筒', timer: '计时器', rec: '屏幕录制' };
  $$('[data-cc]', root).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.cc!;
    if (k === 'music-cc') { S.overlay = ''; openApp('music'); return; }
    const cc = S.cc as unknown as Record<string, unknown>;
    cc[k] = !cc[k]; const on = Boolean(cc[k]); let msg = `${CC_NAMES[k]}已${on ? '打开' : '关闭'}`;
    if (k === 'flight' && on) { S.cc.flightSaved = { wifi: S.cc.wifi, bt: S.cc.bt }; S.cc.flightOverride = {}; S.cc.wifi = false; S.cc.bt = false; msg = '飞行模式已打开（Wi-Fi、蓝牙已关闭）'; }
    if (k === 'flight' && !on) { const sv = S.cc.flightSaved, ov = S.cc.flightOverride;
      if (sv) { S.cc.wifi = ov.wifi ?? sv.wifi; S.cc.bt = ov.bt ?? sv.bt; } S.cc.flightSaved = null; S.cc.flightOverride = {}; msg = '飞行模式已关闭，Wi-Fi/蓝牙已恢复'; const flushed = flushOutbox(); if (flushed) msg += `，${flushed} 封排队邮件已发送`; }
    if ((k === 'wifi' || k === 'bt') && S.cc.flight) S.cc.flightOverride[k] = on;
    if (k === 'timer') { if (on) startTimer(300); else stopTimer(); }
    if (k === 'rec' && on) { recStartedAt = Date.now(); msg = '屏幕录制已开始（模拟）'; }
    if (k === 'rec' && !on) { const sec = recStartedAt ? Math.floor((Date.now() - recStartedAt) / 1000) : 0; recStartedAt = 0; announce('record:stopped', '录制已停止'); msg = `录制已结束，共 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}（模拟，未保存文件）`; }
    if (k === 'focus') msg = on ? '专注模式已打开，通知已静默' : '专注模式已关闭';
    refreshIsland(); blip(settings.sound, 540); render(); toast(msg);
  }));
  // 亮度/音量滑杆设置页与控制中心共存：全绑、input 只局部同步同类滑杆/标签（不整页 render，拖动不中断、焦点不丢）
  $$<HTMLInputElement>('[data-bright]', root).forEach(el => el.addEventListener('input', () => {
    S.cc.bright = Number(el.value);
    $$<HTMLInputElement>('[data-bright]', root).forEach(x => { x.value = el.value; x.setAttribute('aria-valuetext', el.value + '%'); });
    $$('[data-bright-val]', root).forEach(x => x.textContent = el.value + '%');
    screen.style.filter = `brightness(${0.55 + S.cc.bright / 100 * 0.55})`; persist();
  }));
  $$<HTMLInputElement>('[data-vol]', root).forEach(el => {
    el.addEventListener('input', () => {
      S.cc.vol = Number(el.value); setBlipVolume(S.cc.vol);
      $$<HTMLInputElement>('[data-vol]', root).forEach(x => { x.value = el.value; x.setAttribute('aria-valuetext', el.value + '%'); });
      $$('[data-vol-val]', root).forEach(x => x.textContent = el.value + '%');
      persist();
    });
    el.addEventListener('change', () => { if (S.cc.vol > 0) blip(settings.sound, 320 + S.cc.vol * 6); }); // 松手才播一次，拖动不刷
  });
  $$('[data-cc-play]', root).forEach(b => b.addEventListener('click', togglePlay));
  // notifications
  $$('[data-clear-notif]', root).forEach(b => b.addEventListener('click', () => removeNotif(b.dataset.clearNotif!)));
  $$('[data-notif-open]', root).forEach(b => b.addEventListener('click', () => {
    if (Date.now() < notifSuppressUntil) return; // 左滑后松手 click 不误触深链
    openNotif(b.dataset.notifOpen!);
  }));
  $('[data-clear-all]', root)?.addEventListener('click', () => {
    const gone = S.notifs; S.notifs = []; render(); let undone = false;
    $('[data-testid="notif-empty"]')?.focus();
    toast('通知已全部清除', { label: '撤销', fn: () => { if (undone) return; undone = true; S.notifs = [...gone, ...S.notifs.filter(n => !gone.some(g => g.id === n.id))]; render(); $('[data-notif-open]')?.focus(); } });
  });
  $$('[data-notif]', root).forEach(card => {
    let sx = 0, sy = 0, dx = 0, active = false;
    card.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('[data-clear-notif]')) return; sx = e.clientX; sy = e.clientY; dx = 0; active = true; });
    card.addEventListener('pointermove', e => {
      if (!active) return; const mx = e.clientX - sx, my = e.clientY - sy;
      if (Math.abs(mx) < 8 || Math.abs(mx) <= Math.abs(my)) return;
      dx = Math.min(0, mx);
      card.style.transition = 'none'; // 跟手期关过渡防拖慢，松手恢复走回弹
      card.style.transform = `translateX(${dx}px)`; card.style.opacity = String(Math.max(.35, 1 + dx / 220));
    });
    const end = () => {
      if (!active) return; active = false;
      if (Math.abs(dx) > 8) notifSuppressUntil = Date.now() + 450; // 滑动松手抑制主体按钮 click 深链
      if (dx < -72) removeNotif(card.dataset.notif!);
      else { card.style.transition = ''; card.style.transform = ''; card.style.opacity = ''; }
      dx = 0;
    };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
  });
  // home paging drag-follow: 位移直改 style 不经状态，松手才提交切页
  const pagesEl = $('#pages', root);
  if (pagesEl && S.screen === 'home' && !S.overlay) {
    let sx = 0, sy = 0, dx = 0, active = false, dragging = false, lastX = 0, lastT = 0, vel = 0;
    const pageEls = $$('.page', pagesEl);
    const applyDrag = () => { const w = pagesEl.clientWidth || 1;
      pageEls.forEach((el, p) => { el.style.transition = 'none';
        el.style.transform = `translateX(calc(${(p - S.homePage) * 105}% + ${dx}px))`;
        el.style.opacity = String(p === S.homePage ? 1 : Math.min(1, Math.abs(dx) / w * 1.4)); }); };
    const restorePages = () => { pageEls.forEach((el, p) => { el.style.transition = '';
      el.style.transform = `translateX(${(p - S.homePage) * 105}%)`; el.style.opacity = p === S.homePage ? '1' : '0'; }); };
    pagesEl.addEventListener('pointerdown', e => { if (!e.isPrimary) return; sx = lastX = e.clientX; sy = e.clientY; dx = 0; vel = 0; lastT = performance.now(); active = true; dragging = false; });
    pagesEl.addEventListener('pointermove', e => {
      if (!active) return; const mx = e.clientX - sx, my = e.clientY - sy;
      if (!dragging) { if (Math.abs(mx) < 8 || Math.abs(mx) <= Math.abs(my)) return; dragging = true; try { pagesEl.setPointerCapture(e.pointerId); } catch { /* noop */ } }
      const now = performance.now(); if (now > lastT) vel = (e.clientX - lastX) / (now - lastT);
      lastX = e.clientX; lastT = now;
      dx = mx; if ((S.homePage === 0 && dx > 0) || (S.homePage === 1 && dx < 0)) dx *= 0.35; // 边缘橡皮筋
      applyDrag();
    });
    const endDrag = (cancelled: boolean) => {
      if (!active) return; active = false;
      if (!dragging) return; dragging = false;
      suppressClickUntil = Date.now() + 250;
      if (cancelled) { restorePages(); return; }
      const target = (dx < -56 || (dx < -36 && vel < -0.5)) ? S.homePage + 1 : (dx > 56 || (dx > 36 && vel > 0.5)) ? S.homePage - 1 : S.homePage; // 速度判定须有最小位移，防小拖误判甩动
      if (target !== S.homePage && target >= 0 && target <= 1) setHomePage(target); else restorePages();
    };
    pagesEl.addEventListener('pointerup', () => endDrag(false));
    pagesEl.addEventListener('pointercancel', () => endDrag(true));
  }
  // switcher
  $$('[data-resume]', root).forEach(b => b.addEventListener('click', () => { if (Date.now() < suppressClickUntil) return; openApp(b.dataset.resume!); }));
  $$('[data-close-task]', root).forEach(b => b.addEventListener('click', () => closeTask(b.dataset.closeTask!)));
  $('[data-switcher-home]', root)?.addEventListener('click', () => { S.overlay = ''; go('home'); });
  $$('[data-task]', root).forEach(card => { // 上滑跟手，阈值/速度关闭，统一走 closeTask
    let sx = 0, sy = 0, dy = 0, active = false, dragging = false, lastY = 0, lastT = 0, vel = 0;
    card.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('button')) return; sx = e.clientX; sy = lastY = e.clientY; dy = 0; vel = 0; lastT = performance.now(); active = true; dragging = false; });
    card.addEventListener('pointermove', e => {
      if (!active) return; const mx = e.clientX - sx, my = e.clientY - sy;
      if (!dragging) { if (my > -8 || Math.abs(my) <= Math.abs(mx)) return; dragging = true; try { card.setPointerCapture(e.pointerId); } catch { /* noop */ } }
      const now = performance.now(); if (now > lastT) vel = (e.clientY - lastY) / (now - lastT);
      lastY = e.clientY; lastT = now; dy = Math.min(0, my);
      card.style.transition = 'none'; card.style.transform = `translateY(${dy}px)`;
      card.style.opacity = String(Math.max(.3, 1 + dy / 260));
    });
    const end = (cancelled: boolean) => {
      if (!active) return; active = false; if (!dragging) return; dragging = false;
      suppressClickUntil = Date.now() + 250;
      if (!cancelled && (dy < -90 || (dy < -40 && vel < -0.6))) closeTask(card.dataset.task!);
      else { card.style.transition = ''; card.style.transform = ''; card.style.opacity = ''; }
    };
    card.addEventListener('pointerup', () => end(false));
    card.addEventListener('pointercancel', () => end(true));
  });
  // search
  $('[data-search]', root)?.addEventListener('click', () => { S.jiggle = false; setOverlay('search'); later(60, () => $<HTMLInputElement>('[data-search-input]')?.focus()); }); // 编辑态点搜索先退出编辑再开搜索，与点图标一致
  const searchInput = $<HTMLInputElement>('[data-search-input]', root);
  if (searchInput) {
    let hits: SearchHit[] = []; let activeIdx = -1; // ↑↓ 高亮（aria-selected 非纯颜色），Enter 开高亮、无高亮开首个
    const paintActive = () => $$('[data-search-hit]').forEach((b, i) => {
      b.classList.toggle('active', i === activeIdx);
      b.setAttribute('aria-selected', String(i === activeIdx));
      if (i === activeIdx) b.scrollIntoView({ block: 'nearest' });
    });
    const runSearch = () => {
      const q = searchInput.value.trim();
      activeIdx = -1;
      const box = $('[data-search-results]')!;
      if (!q) { // 空查询保持既有行为：列全部应用
        hits = [];
        box.innerHTML = APPS.map(a => searchRow(a)).join('');
        $$('[data-search-results] [data-app]').forEach(b => b.addEventListener('click', () => openApp(b.dataset.app!)));
      } else {
        const res = searchEntries(searchEntriesAll(q), q);
        hits = res.groups.flatMap(g => g.hits);
        box.innerHTML = res.total ? res.groups.map(g => `<div role="group" aria-labelledby="sg-${esc(g.source)}">
          <h3 class="search-group" id="sg-${esc(g.source)}">${esc(g.source)} <span class="muted">${g.total}</span></h3>
          ${g.hits.map(h => { const i = hits.indexOf(h);
            return `<button class="listrow search-hit" data-search-hit="${i}" data-testid="search-hit-${h.kind}-${esc(h.id)}" role="option" aria-selected="false"
              aria-label="${esc(h.source)}，${esc(h.title)}，${esc(h.snippet || h.sub)}"><span aria-hidden="true" style="font-size:20px">${h.icon}</span>
              <span style="flex:1;min-width:0"><b>${esc(h.title)}</b><span class="thread-preview">${esc(h.snippet || h.sub)}</span></span></button>`; }).join('')}</div>`).join('')
          : `<div class="empty">没有找到「${esc(q)}」<br><button class="primary" data-search-clear style="margin-top:12px">清除搜索</button></div>`;
        $$('[data-search-hit]').forEach(b => b.addEventListener('click', () => { const h = hits[Number(b.dataset.searchHit)]; if (h) openSearchHit(h); }));
        $('[data-search-clear]')?.addEventListener('click', () => { searchInput.value = ''; runSearch(); searchInput.focus(); });
        clearTimeout(searchCountTimer); // 计数防抖播报：连打不刷屏、数不变不播，真实总数非截断数
        searchCountTimer = window.setTimeout(() => { const c = $('[data-search-count]');
          const text = `找到 ${res.total} 个结果${res.shown < res.total ? `（显示前 ${res.shown}）` : ''}`;
          if (c && c.textContent !== text) c.textContent = text; }, 250);
        return hits;
      }
      clearTimeout(searchCountTimer);
      searchCountTimer = window.setTimeout(() => { const c = $('[data-search-count]');
        const text = `全部应用，共 ${APPS.length} 个 · 输入可搜备忘录/邮件/信息/文件/日历/钱包`;
        if (c && c.textContent !== text) c.textContent = text; }, 250);
      return hits;
    };
    searchInput.addEventListener('input', runSearch);
    searchInput.addEventListener('keydown', e => { // IME 组字中 Enter/↑↓ 是选词，不得触发
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); const list = hits.length ? hits : runSearch();
        const h = list[activeIdx >= 0 ? activeIdx : 0]; if (h) openSearchHit(h);
        else if (!searchInput.value.trim()) { const a = APPS[0]; if (a) openApp(a.id); } return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
        e.preventDefault();
        activeIdx = e.key === 'ArrowDown' ? Math.min(hits.length - 1, activeIdx + 1) : Math.max(-1, activeIdx - 1);
        paintActive(); return; }
      if (e.key === 'Escape' && searchInput.value) { // 分层：有词先清词，再 Esc 关浮层（全局分发）
        e.preventDefault(); e.stopPropagation(); searchInput.value = ''; runSearch(); }
    });
  }
  bindApps(root);
  if (resetOpen || pendingImport) {
    const modal = $('.modal', root);
    if (modal) { trapCleanup = trapFocus(modal); if (!modal.contains(document.activeElement)) $(resetOpen ? '[data-cancel-reset]' : '[data-cancel-import]', root)?.focus(); }
  } else if (S.overlay) {
    const sheet = $('.sheet, .switcher', root);
    if (sheet) {
      trapCleanup = trapFocus(sheet);
      if (pendingFocus) { pendingFocus = false; (sheet.querySelector<HTMLElement>('button,input,[tabindex]') || sheet).focus(); }
    }
  } else if (pendingRestore) {
    pendingRestore = false;
    const target = triggerSel ? $(triggerSel, root) : null;
    (target || $('[data-homebar]', root))?.focus();
  }
  // glass spot follow：仅 fine pointer、非 reduced/eco；rAF 合并写变量，rect 入场缓存（render 重建节点后自然失效）
  if (!settings.reduced && !document.documentElement.classList.contains('eco') && matchMedia('(pointer:fine)').matches)
    $$('.spot', root).forEach(el => { let rect: DOMRect | null = null, rafId = 0, lx = 0, ly = 0;
      el.addEventListener('pointerenter', () => { rect = el.getBoundingClientRect(); });
      el.addEventListener('pointerleave', () => { rect = null; if (rafId) cancelAnimationFrame(rafId); rafId = 0; });
      el.addEventListener('pointermove', e => { lx = e.clientX; ly = e.clientY; if (rafId) return;
        rafId = requestAnimationFrame(() => { rafId = 0; const r = rect ?? el.getBoundingClientRect();
          el.style.setProperty('--mx', ((lx - r.left) / r.width * 100) + '%'); el.style.setProperty('--my', ((ly - r.top) / r.height * 100) + '%'); }); });
    });
}
function unlock() { setLockCamera(false); S.unlocked = true; blip(settings.sound, 880); go('home'); toast('已解锁'); }
function togglePlay() {
  syncMusicPos(); // 暂停前固化已播量
  if (!S.music.playing && S.music.pos >= TRACKS[S.music.track]!.dur) S.music.pos = 0; // 停在队尾时再播放从头
  S.music.playing = !S.music.playing; reanchorMusic(); refreshIsland(); blip(settings.sound, 600);
  announce(`music:${S.music.playing ? 'playing' : 'paused'}:${S.music.track}`, S.music.playing ? `正在播放 ${TRACKS[S.music.track]!.title}` : '音乐已暂停');
  render();
}

function closeResetDialog() {
  if (!resetOpen) return; resetOpen = false; render();
  (resetTriggerSel ? $(resetTriggerSel) : null)?.focus(); // 触发按钮重建后按选择器重查
}
function closeImportDialog() {
  if (!pendingImport) return; pendingImport = null; render();
  $('[data-testid="backup-import"]')?.focus();
}
function applyImport() { // 原子写入：快照→逐 key 写（直写 localStorage 以感知配额失败）→任一失败回滚不刷新
  if (!pendingImport || importing) return; // 防连点
  const { entries } = pendingImport;
  const snapshot = entries.map(([k]) => [k, store.get('phone18:' + k)] as [string, string | null]);
  importing = true; // 先置位再写：期间 render/tick/visibility 的 persist 全部跳过，旧内存不覆盖导入值
  try {
    for (const [k, v] of entries) { if (store.persistent) localStorage.setItem('phone18:' + k, v); else store.set('phone18:' + k, v); }
  } catch {
    for (const [k, old] of snapshot) { try { if (old == null) store.remove('phone18:' + k); else if (store.persistent) localStorage.setItem('phone18:' + k, old); else store.set('phone18:' + k, old); } catch { /* 回滚尽力而为 */ } }
    importing = false; pendingImport = null; render(); toast('导入失败（存储空间不足），已恢复原数据');
    $('[data-testid="backup-import"]')?.focus();
    return;
  }
  pendingImport = null;
  location.reload(); // 靠既有载入校验逐块自愈脏值；importing 保持置位直到页面卸载
}
function hardReset() { // 清全部持久化 key + 内存态归零 + 回主屏，逐项列清单必然漏
  ['settings', 'notifications', 'control-center', 'gallery', 'notes', 'calendar', 'music', 'weather', 'recent', 'lastRoute', 'messages', 'calls', 'alarms', 'mail', 'maps', 'files', 'health', 'wallet', 'store'].forEach(k => store.remove('phone18:' + k));
  pendingReplies.forEach(h => clearTimeout(h)); pendingReplies.clear(); // reset 后旧回复不复活
  installing.forEach(j => clearInterval(j.handle)); installing.clear(); storeBatch = null; S.storeApp = defaultStore(); storeTab = 'today'; storeCat = '全部'; storeQuery = ''; storeOpen = ''; S.health = defaultHealth(localISO(new Date())); heartDraft = ''; heartErr = false; S.wallet = defaultWallet(localISO(new Date())); walletOpen = ''; walletForm = false; walletDraft = freshWalletDraft(); walletErr = ''; lastWalletActAt = 0; S.threads = defaultThreads(); S.mails = defaultMails(); S.maps = { favs: [], recents: [] }; S.files = defaultFiles(); fileCat = 'all'; fileQuery = ''; fileSort = 'recent'; fileOpen = ''; fileDraft = null; lastFileCreateAt = 0; pendingFileFocus = false; navState = null; mapQuery = ''; mapCat = '全部'; mapSel = 'park'; mapMode = 'walk'; mailFolder = 'inbox'; mailOpen = ''; mailCompose = false; mailDraft = { to: '', subject: '', body: '' }; mailQuery = ''; lastMailSendAt = 0; S.calls = []; S.alarms = [{ id: 'a1', time: '07:30', label: '起床', enabled: true, lastFired: '' }]; sw = { status: 'idle', startedAt: 0, accumMs: 0, laps: [] }; alarmDraft = { time: '', label: '' }; stopTimer(); msgThread = ''; msgDraft = ''; dialNumber = ''; callMeta = null;
  Object.assign(settings, { theme: 'light', speed: 1, reduced: systemReduced(), reducedManual: false, sound: true, wallpaper: 'aurora' });
  S.notifs = defaultNotifs(); S.notes = defaultNotes();
  S.gallery = defaultGallery(); galView = -1; galZoom = 1; galSel.clear(); galSelect = false;
  S.events = [{ id: 'e1', date: localISO(new Date()), title: '设计评审 15:00' }]; calMonth = new Date(); calSel = localISO(new Date());
  S.music = { track: 0, pos: 24, playing: false, repeat: 'all', shuffle: false }; shuffleHist = []; seeking = false;
  S.cc = defaultCC(); setBlipVolume(S.cc.vol);
  S.weather = { city: '嘉兴', unit: 'C', offset: {}, updatedAt: 0, refreshCount: 0 }; S.recent = ['camera', 'music', 'settings', 'weather'];
  S.islandMode = 'idle'; S.timerSec = 300; S.callSec = 0; recStartedAt = 0; timerEndsAt = 0; callStartedAt = 0; musicAnchorAt = 0; camRec = { on: false, startedAt: 0 };
  S.homePage = 0; S.jiggle = false; S.overlay = ''; noteEdit = ''; noteDraft = { title: '', body: '' }; noteQuery = ''; calcState = freshCalc();
  browserTabs = freshTabs(); browserTab = 0; camMode = '照片'; camZoom = 1; camFront = false;
  setLockCamera(false); S.unlocked = true;
  go('home'); toast('已恢复初始数据');
}
function calcPress(k: string) { // cur 恒为合法数字串，错误态走 error 标志分离显示；左结合语义由表达式行明示
  const st = calcState;
  const applyResult = (r: number, expr: string) => {
    if (!Number.isFinite(r)) throw new Error('结果超出范围');
    st.hist.unshift({ text: `${expr} = ${fmt(r)}`, result: r }); st.hist = st.hist.slice(0, 30);
    st.expr = `${expr} =`; st.cur = fmt(r); st.acc = null; st.op = ''; st.fresh = true;
  };
  try {
    if (k === 'C') { const hist = st.hist; Object.assign(st, freshCalc()); st.hist = hist; }
    else if (st.error) {
      if (/^[0-9.]$/.test(k)) { const hist = st.hist; Object.assign(st, freshCalc()); st.hist = hist; st.cur = k === '.' ? '0.' : k; st.fresh = false; }
      // 错误态其余键（±/%/⌫/运算符/=）忽略，不产生 NaN
    }
    else if (k === '⌫') {
      if (!st.fresh) { const cut = st.cur.slice(0, -1); st.cur = (cut === '' || cut === '-') ? '0' : cut; }
    }
    else if (k === '±') st.cur = fmt(-Number(st.cur));
    else if (k === '%') st.cur = fmt(Number(st.cur) / 100);
    else if ('+-×÷'.includes(k)) {
      if (st.acc !== null && st.op && !st.fresh) st.acc = calc(st.acc, st.op, Number(st.cur));
      else if (st.acc === null || !st.op) st.acc = Number(st.cur);
      // 已有待运算且 fresh：只换运算符（2 + 改 ×）
      if (!Number.isFinite(st.acc)) throw new Error('结果超出范围');
      st.op = k; st.cur = fmt(st.acc); st.expr = `${fmt(st.acc)} ${k}`; st.fresh = true; st.lastOp = '';
    }
    else if (k === '=') {
      if (st.acc !== null && st.op) { // fresh 时以当前值作右操作数（保持既有 2 + = → 4 语义）
        const right = Number(st.cur); const op = st.op; const left = st.acc;
        applyResult(calc(left, op, right), `${fmt(left)} ${op} ${fmt(right)}`);
        st.lastOp = op; st.lastOperand = right;
      } else if (st.lastOp) { // 重复等号：用当前结果重复上次运算
        const left = Number(st.cur);
        applyResult(calc(left, st.lastOp, st.lastOperand), `${fmt(left)} ${st.lastOp} ${fmt(st.lastOperand)}`);
      }
    }
    else { // 数字或小数点
      if (st.fresh) {
        if (!st.op) { st.expr = ''; st.lastOp = ''; } // 等号后输入新数：清重复运算
        st.cur = k === '.' ? '0.' : k; st.fresh = false;
      } else if (k === '.') { if (!st.cur.includes('.') && !st.cur.includes('e')) st.cur += '.'; }
      else if (st.cur.replace(/[-.]/g, '').length < 12) st.cur = st.cur === '0' ? k : st.cur === '-0' ? '-' + k : st.cur + k;
      // 12 位有效数字上限（小数点/负号不计），超限忽略不弹 toast 刷屏
    }
  } catch (e) {
    st.error = true; st.expr = e instanceof Error && e.message.includes('除数') ? '除数不能为零' : '结果超出范围';
    st.acc = null; st.op = ''; st.fresh = true; st.lastOp = '';
  }
  const out = $('[data-calc-out]'); if (out) out.textContent = st.error ? '错误：除数不能为零' : st.cur;
  const ex = $('[data-calc-expr]'); if (ex) ex.textContent = st.expr; // aria-live 只随表达式（运算符/等号/错误）变化播报，不逐键刷屏
  const hist = $('[data-calc-hist]'); if (hist) hist.innerHTML = calcHistHTML();
  const clearBtn = $<HTMLButtonElement>('[data-calc-clear-hist]'); if (clearBtn) clearBtn.disabled = !st.hist.length;
  blip(settings.sound, 500);
}
function bindApps(root: HTMLElement) {
  // camera
  $('[data-shutter]', root)?.addEventListener('click', e => {
    if (S.gallery.count + S.gallery.shots >= GALLERY_MAX && !camRec.on) { toast(`相册已达上限 ${GALLERY_MAX} 张（模拟），删除一些再拍`); return; }
    if (camMode === '视频') {
      if (camRec.on) { const msg = stopCamRec(); render(); toast(msg); }
      else { camRec = { on: true, startedAt: Date.now() }; blip(settings.sound, 980); render(); toast('开始录制（模拟）'); }
      return;
    }
    if (Date.now() - lastShotAt < 330) return; lastShotAt = Date.now();
    (e.currentTarget as HTMLButtonElement).disabled = true;
    const f = $('#cam-flash'); if (f) f.animate([{ opacity: .95 }, { opacity: 0 }], { duration: 320 });
    blip(settings.sound, 1200);
    const idx = S.gallery.count + S.gallery.shots; S.gallery.shots++;
    S.gallery.meta[idx] = { zoom: camZoom, front: camFront, mode: camMode }; persist();
    later(330, () => { render(); toast('已保存到相册（模拟）'); });
  });
  $$('[data-cam-mode]', root).forEach(b => b.addEventListener('click', () => { if (camRec.on) return; camMode = b.dataset.camMode!; render(); }));
  $$('[data-cam-zoom]', root).forEach(b => b.addEventListener('click', () => { camZoom = Number(b.dataset.camZoom); render(); }));
  $('[data-cam-flip]', root)?.addEventListener('click', () => { if (camRec.on) return; camFront = !camFront; render(); });
  // gallery
  $$('[data-gal]', root).forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.gal);
    if (galSelect) { galSel.has(i) ? galSel.delete(i) : galSel.add(i); render(); }
    else { galView = i; galZoom = 1; render(); }
  }));
  $('[data-gal-select]', root)?.addEventListener('click', () => { galSelect = !galSelect; galSel.clear(); render(); });
  $('[data-gal-back]', root)?.addEventListener('click', () => { galView = -1; render(); });
  $('[data-gal-fav]', root)?.addEventListener('click', () => {
    const i = galView; S.gallery.favs = S.gallery.favs.includes(i) ? S.gallery.favs.filter(x => x !== i) : [...S.gallery.favs, i]; render();
    toast(S.gallery.favs.includes(i) ? '已收藏' : '已取消收藏');
  });
  $('[data-gal-zoom]', root)?.addEventListener('click', () => { galZoom = galZoom >= 2.5 ? 1 : galZoom + .75; render(); });
  const galStep = (d: number) => { const vis = galVisible(); const p = vis.indexOf(galView); const np = p + d; if (np >= 0 && np < vis.length) { galView = vis[np]!; galZoom = 1; render(); } };
  $('[data-gal-prev]', root)?.addEventListener('click', () => galStep(-1));
  $('[data-gal-next]', root)?.addEventListener('click', () => galStep(1));
  $('[data-gal-del]', root)?.addEventListener('click', () => {
    const vis = galVisible(); const p = vis.indexOf(galView); const rest = vis.filter(i => i !== galView);
    const target = galView; galView = rest.length ? rest[Math.min(p, rest.length - 1)]! : -1; galZoom = 1;
    deletePhotos([target]);
  });
  $('[data-gal-fav-sel]', root)?.addEventListener('click', () => {
    S.gallery.favs = [...new Set([...S.gallery.favs, ...galSel])]; const n = galSel.size; galSel.clear(); galSelect = false; render(); toast(`已收藏 ${n} 张`);
  });
  $('[data-gal-del-sel]', root)?.addEventListener('click', () => {
    const ids = [...galSel]; galSel.clear(); galSelect = false; deletePhotos(ids);
  });
  $('[data-gal-share]', root)?.addEventListener('click', () => toast('分享为模拟操作，未发送任何内容'));
  // settings reset：弹窗纳入 render 状态，Esc 走单一分发最高优先级
  $('[data-reset]', root)?.addEventListener('click', () => {
    if (resetOpen) return; resetTriggerSel = selectorFor(document.activeElement); resetOpen = true; render();
  });
  $('[data-cancel-reset]', root)?.addEventListener('click', closeResetDialog);
  $('[data-confirm-reset]', root)?.addEventListener('click', () => { resetOpen = false; hardReset(); });
  // 数据备份：导出先 persist 刷最新内存态再读 store；导入解析→确认弹窗→原子写→刷新
  $('[data-backup-export]', root)?.addEventListener('click', () => {
    persist(); // 节流窗口内的最新状态（如音乐进度）先落盘，导出不落后
    const text = serializeBackup(buildBackup(k => store.get(k)));
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = backupFileName(); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const size = new Blob([text]).size;
    toast(size > MAX_IMPORT_BYTES ? `已导出备份（${fmtBytes(size)}，超过导入上限，导入时会被拒绝）` : `已导出备份（${fmtBytes(size)}）`);
  });
  const backupFile = $<HTMLInputElement>('[data-backup-file]', root);
  $('[data-backup-import]', root)?.addEventListener('click', () => backupFile?.click());
  backupFile?.addEventListener('change', async () => {
    const f = backupFile.files?.[0]; backupFile.value = ''; // 清 value 允许重选同一文件；取消选择不触发 change
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) { toast(`备份文件超过 ${fmtBytes(MAX_IMPORT_BYTES)} 上限`); return; } // 读入内存前预检
    let text: string;
    try { text = await f.text(); } catch { toast('读取备份文件失败'); return; }
    const r = parseBackup(text);
    if (!r.ok) { toast(r.error); return; } // 解析失败不弹确认、不写、不刷新
    pendingImport = { entries: r.entries, ignored: r.ignored, bytes: r.bytes }; render();
  });
  $('[data-cancel-import]', root)?.addEventListener('click', closeImportDialog);
  $('[data-confirm-import]', root)?.addEventListener('click', applyImport);
  // music
  $('[data-play]', root)?.addEventListener('click', togglePlay);
  const seekEl = $<HTMLInputElement>('[data-seek]', root);
  seekEl?.addEventListener('input', () => { // 拖动中只改显示不 render，tick 被 seeking 抑制
    seeking = true; const v = Number(seekEl.value); const t = TRACKS[S.music.track]!;
    seekEl.setAttribute('aria-valuetext', `${fmtDur(v)} / ${fmtDur(t.dur)}`);
    const pos = $('[data-music-pos]'); if (pos) pos.textContent = fmtDur(v);
    setBar($('[data-music-bar]'), progressPct(v, t.dur));
  });
  seekEl?.addEventListener('change', () => {
    seeking = false; S.music.pos = Math.min(TRACKS[S.music.track]!.dur, Math.max(0, Number(seekEl.value)));
    if (S.music.pos >= TRACKS[S.music.track]!.dur && S.music.playing) onTrackEnd();
    reanchorMusic(); render();
  });
  $$('[data-track]', root).forEach(b => b.addEventListener('click', () => { syncMusicPos(); // 手动切歌优先于 repeat=one
    if (Number(b.dataset.track) > 0) { if (S.music.shuffle) shuffleNext(false); else { S.music.track = (S.music.track + 1) % TRACKS.length; S.music.pos = 0; } }
    else if (S.music.pos > 3) S.music.pos = 0; // pos>3 上一首=重播本首（恰好 3 切上一首）
    else if (S.music.shuffle && shuffleHist.length) { S.music.track = shuffleHist.pop()!; S.music.pos = 0; }
    else { S.music.track = (S.music.track - 1 + TRACKS.length) % TRACKS.length; S.music.pos = 0; }
    reanchorMusic(); render();
  }));
  $$('[data-pick-track]', root).forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.pickTrack);
    if (i === S.music.track) { togglePlay(); return; } // 点当前曲=播放/暂停，不重播
    S.music.track = i; S.music.pos = 0; S.music.playing = true; shuffleHist = []; reanchorMusic(); refreshIsland(); render();
  }));
  $('[data-repeat]', root)?.addEventListener('click', () => {
    S.music.repeat = S.music.repeat === 'all' ? 'one' : S.music.repeat === 'one' ? 'off' : 'all'; render();
    toast({ off: '不循环：播完停在队尾', all: '列表循环', one: '单曲循环' }[S.music.repeat]);
  });
  $('[data-shuffle]', root)?.addEventListener('click', () => {
    S.music.shuffle = !S.music.shuffle; shuffleHist = []; render();
    toast(S.music.shuffle ? '随机播放已开' : '随机播放已关');
  });
  // weather
  $$('[data-city]', root).forEach(b => b.addEventListener('click', () => { const c = b.dataset.city!; if (!Object.prototype.hasOwnProperty.call(CITIES, c)) return; S.weather.city = c; render(); toast('已切换到' + c); }));
  $$('[data-wx-unit]', root).forEach(b => b.addEventListener('click', () => { S.weather.unit = b.dataset.wxUnit as 'C' | 'F'; render(); toast(S.weather.unit === 'F' ? '已切换为华氏度' : '已切换为摄氏度'); }));
  $('[data-wx-refresh]', root)?.addEventListener('click', () => {
    S.weather.refreshCount++;
    let h = 0; const seed = S.weather.city + ':' + S.weather.refreshCount;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    S.weather.offset[S.weather.city] = (h % 5) - 2; // 确定性漂移 ±2°（摄氏基准），按城市持久化，离开再回来不丢
    S.weather.updatedAt = Date.now(); render(); toast('天气已刷新（模拟）');
  });
  // calendar
  $$('[data-cal-nav]', root).forEach(b => b.addEventListener('click', () => { const d = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(b.dataset.calNav), 1); if (d.getFullYear() < 1970 || d.getFullYear() > 2100) return; calMonth = d; render(); }));
  $('[data-cal-today]', root)?.addEventListener('click', () => { calMonth = new Date(); calSel = localISO(new Date()); render(); });
  $$('[data-cal-day]', root).forEach(b => b.addEventListener('click', () => { calSel = b.dataset.calDay!; render(); }));
  const addEvent = () => {
    const inp = $<HTMLInputElement>('[data-event-input]')!; const v = inp.value.trim().slice(0, 60); if (!v) { toast('先输入事件内容'); inp.focus(); return; }
    S.events.push({ id: uid(), date: calSel, title: v }); render(); toast('日程已添加');
    $<HTMLInputElement>('[data-event-input]')?.focus(); // re-render 后焦点回输入框，不掉 body
  };
  $('[data-event-add]', root)?.addEventListener('click', addEvent);
  $<HTMLInputElement>('[data-event-input]', root)?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addEvent(); } });
  $$('[data-event-del]', root).forEach(b => b.addEventListener('click', () => {
    const idx = S.events.findIndex(e => e.id === b.dataset.eventDel); if (idx < 0) return;
    const [gone] = S.events.splice(idx, 1); render();
    $<HTMLInputElement>('[data-event-input]')?.focus(); // 删除按钮已销毁，焦点落稳定锚点
    let undone = false;
    toast('日程已删除', { label: '撤销', fn: () => { if (undone || S.events.some(e => e.id === gone!.id)) return; undone = true; S.events.splice(Math.min(idx, S.events.length), 0, gone!); render(); } });
  }));
  // calculator（键盘走全局单一分发器，见 init；此处只绑按钮）
  $$('[data-calc]', root).forEach(b => b.addEventListener('click', () => calcPress(b.dataset.calc!)));
  $('[data-calc-hist]', root)?.addEventListener('click', e => { // 委托：hist innerHTML 重写后行点击仍有效
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-calc-hist-row]'); if (!row) return;
    const h = calcState.hist[Number(row.dataset.calcHistRow)]; if (!h) return;
    calcState.cur = fmt(h.result); calcState.acc = null; calcState.op = ''; calcState.fresh = true;
    calcState.error = false; calcState.expr = ''; calcState.lastOp = ''; // 填回后 = 不重复旧运算
    const out = $('[data-calc-out]'); if (out) out.textContent = calcState.cur;
    const ex = $('[data-calc-expr]'); if (ex) ex.textContent = '';
    toast('已填回历史结果');
  });
  $('[data-calc-clear-hist]', root)?.addEventListener('click', () => {
    const gone = calcState.hist; if (!gone.length) return;
    calcState.hist = []; render(); $('[data-calc="C"]')?.focus();
    let undone = false;
    toast('计算历史已清空', { label: '撤销', fn: () => { if (undone) return; undone = true; calcState.hist = [...calcState.hist, ...gone].slice(0, 30); render(); } });
  });
  // notes
  const bindNoteCards = (scope: ParentNode) => $$('[data-note]', scope).forEach(b => b.addEventListener('click', () => {
    const n = S.notes.find(x => x.id === b.dataset.note); if (!n) return;
    noteEdit = n.id; noteDraft = { title: n.title, body: n.body }; pendingNoteFocus = true; render();
  }));
  const bindNoteMeta = (scope: ParentNode) => $('[data-note-clear-search]', scope)?.addEventListener('click', () => {
    noteQuery = ''; render(); $<HTMLInputElement>('[data-note-search]')?.focus();
  });
  bindNoteCards(root); bindNoteMeta(root);
  $('[data-note-new]', root)?.addEventListener('click', () => {
    noteEdit = NOTE_NEW; noteDraft = { title: '', body: '' }; pendingNoteFocus = true; render(); // 草稿不入列表、不落盘，保存才插入
  });
  $<HTMLInputElement>('[data-note-title]', root)?.addEventListener('input', e => { noteDraft.title = (e.target as HTMLInputElement).value; });
  $<HTMLTextAreaElement>('[data-note-body]', root)?.addEventListener('input', e => { noteDraft.body = (e.target as HTMLTextAreaElement).value; });
  if (pendingNoteFocus && noteEdit) { pendingNoteFocus = false; $<HTMLInputElement>('[data-note-title]', root)?.focus(); }
  $('[data-note-back]', root)?.addEventListener('click', () => {
    const orig = noteEdit === NOTE_NEW ? { title: '', body: '' } : S.notes.find(n => n.id === noteEdit);
    const dirty = orig ? (noteDraft.title !== orig.title || noteDraft.body !== orig.body) : false;
    const backId = noteEdit; noteEdit = ''; noteDraft = { title: '', body: '' }; render();
    (backId !== NOTE_NEW ? $(`[data-note="${backId}"]`) : $('[data-testid="note-new"]'))?.focus();
    if (dirty) toast('未保存修改已放弃');
  });
  $('[data-note-save]', root)?.addEventListener('click', () => {
    const title = noteDraft.title.trim().slice(0, 80); const body = noteDraft.body.slice(0, 5000);
    if (!title && !body.trim()) { toast('标题和内容都为空，未保存'); $<HTMLInputElement>('[data-note-title]')?.focus(); return; }
    let id = noteEdit;
    if (noteEdit === NOTE_NEW) {
      id = uid();
      S.notes.unshift({ id, title: title || '无标题', body, updated: '', updatedAt: Date.now() });
    } else {
      const n = S.notes.find(x => x.id === noteEdit); if (!n) { noteEdit = ''; render(); return; }
      n.title = title || '无标题'; n.body = body; n.updatedAt = Date.now();
      S.notes = [n, ...S.notes.filter(x => x.id !== n.id)]; // 保存后移到顶部
    }
    noteEdit = ''; noteDraft = { title: '', body: '' }; render();
    $(`[data-note="${id}"]`)?.focus(); toast('备忘录已保存');
  });
  $('[data-note-del]', root)?.addEventListener('click', () => {
    const idx = S.notes.findIndex(n => n.id === noteEdit); if (idx < 0) return;
    const [gone] = S.notes.splice(idx, 1); noteEdit = ''; noteDraft = { title: '', body: '' }; render();
    $('[data-testid="note-new"]')?.focus();
    let undone = false;
    toast('备忘录已删除', { label: '撤销', fn: () => {
      if (undone || S.notes.some(n => n.id === gone!.id)) return; undone = true;
      S.notes.splice(Math.min(idx, S.notes.length), 0, gone!); render(); $(`[data-note="${gone!.id}"]`)?.focus();
    } });
  });
  $<HTMLInputElement>('[data-note-search]', root)?.addEventListener('input', e => {
    noteQuery = (e.target as HTMLInputElement).value; // 只局部更新列表/计数，不整页 render 丢焦点
    const list = $('[data-note-list]'); if (list) { list.innerHTML = noteListHTML(); bindNoteCards(list); }
    const meta = $('[data-note-meta]'); if (meta) { meta.innerHTML = noteMetaHTML(); bindNoteMeta(meta); }
  });
  // browser（每标签独立历史；地址先 normalize 再入栈）
  const bGo = (raw: string, focusAddr = false) => {
    const tab = curTab(); const cur = tab.hist[tab.idx]!;
    const norm = normalizeBrowserUrl(raw);
    if (!norm.ok) {
      toast(norm.error);
      const inp = $<HTMLInputElement>('[data-b-url]'); if (inp) { inp.value = cur; inp.focus(); inp.select(); }
      return;
    }
    if (norm.url === cur) { toast('已在当前页'); return; }
    tab.hist = tab.hist.slice(0, tab.idx + 1); tab.hist.push(norm.url);
    if (tab.hist.length > 50) tab.hist = tab.hist.slice(tab.hist.length - 50); // 上限 50 丢最旧
    tab.idx = tab.hist.length - 1; render();
    if (focusAddr) $<HTMLInputElement>('[data-b-url]')?.focus();
    const bar = $('[data-b-load]'); if (bar) { setBar(bar, 18); later(260, () => setBar($('[data-b-load]'), 100)); }
  };
  $('[data-b-go]', root)?.addEventListener('click', () => bGo($<HTMLInputElement>('[data-b-url]')!.value, true));
  $<HTMLInputElement>('[data-b-url]', root)?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); bGo((e.target as HTMLInputElement).value, true); }
  });
  $$('[data-b-bookmark]', root).forEach(b => b.addEventListener('click', () => bGo(b.dataset.bBookmark!)));
  $('[data-b-back]', root)?.addEventListener('click', () => { const t = curTab(); if (t.idx > 0) { t.idx--; render(); } });
  $('[data-b-fwd]', root)?.addEventListener('click', () => { const t = curTab(); if (t.idx < t.hist.length - 1) { t.idx++; render(); } });
  $$('[data-b-tab]', root).forEach(b => b.addEventListener('click', () => { browserTab = Number(b.dataset.bTab); render(); }));
  $$('[data-b-hist]', root).forEach(b => b.addEventListener('click', () => { curTab().idx = Number(b.dataset.bHist); render(); })); // 点历史只改 idx，后续历史保留可前进回去
  $('[data-b-clear-hist]', root)?.addEventListener('click', () => {
    const tab = curTab(); if (tab.hist.length <= 1) return;
    const snap = { hist: [...tab.hist], idx: tab.idx }; const clearedPage = tab.hist[tab.idx]!;
    tab.hist = [clearedPage]; tab.idx = 0; render();
    let undone = false;
    toast('浏览历史已清空', { label: '撤销', fn: () => {
      if (undone) return; undone = true;
      const t = browserTabs[browserTabs.indexOf(tab)] ?? tab;
      const extra = t.hist.slice(1); // 清空后新导航保留，拼在旧历史之后，不被快照吞掉
      t.hist = [...snap.hist, ...extra].slice(-50);
      t.idx = Math.min(t.hist.length - 1, t.idx === 0 ? snap.idx : snap.hist.length + t.idx - 1);
      if (t.hist.length === 50 && snap.hist.length + extra.length > 50) t.idx = Math.max(0, t.idx - (snap.hist.length + extra.length - 50));
      render();
    } });
  });
  // mail
  const bindMailRows = (scope: ParentNode) => {
    $$('[data-mail-open]', scope).forEach(b => b.addEventListener('click', () => {
      const m = S.mails.find(x => x.id === b.dataset.mailOpen); if (!m) return;
      mailOpen = m.id; m.read = true; render(); $('[data-mail-back]')?.focus(); // 打开即已读（标未读后再打开仍标已读）
    }));
    $$('[data-mail-star]', scope).forEach(b => b.addEventListener('click', () => {
      const m = S.mails.find(x => x.id === b.dataset.mailStar); if (!m) return;
      m.starred = !m.starred; render(); $(`[data-mail-star="${m.id}"]`)?.focus();
    }));
  };
  const bindMailMeta = (scope: ParentNode) => $('[data-mail-clear-search]', scope)?.addEventListener('click', () => {
    mailQuery = ''; render(); $<HTMLInputElement>('[data-mail-search]')?.focus(); });
  bindMailRows(root); bindMailMeta(root);
  $$('[data-mail-tab]', root).forEach(b => b.addEventListener('click', () => { mailFolder = b.dataset.mailTab as typeof mailFolder; render(); $(`[data-mail-tab="${mailFolder}"]`)?.focus(); }));
  $('[role="tablist"]', root)?.addEventListener('keydown', e => { // 页签左右键切换（roving tabindex）
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
    const i = MAIL_TABS.findIndex(t => t[0] === mailFolder);
    mailFolder = MAIL_TABS[(i + (e.key === 'ArrowRight' ? 1 : MAIL_TABS.length - 1)) % MAIL_TABS.length]![0];
    render(); $(`[data-mail-tab="${mailFolder}"]`)?.focus();
  });
  $<HTMLInputElement>('[data-mail-search]', root)?.addEventListener('input', e => {
    mailQuery = (e.target as HTMLInputElement).value; // 只局部更新列表/计数，不整页 render 丢焦点（仿备忘录）
    const list = $('[data-mail-list]'); if (list) { list.innerHTML = mailListHTML(); bindMailRows(list); }
    const meta = $('[data-mail-meta]'); if (meta) { meta.innerHTML = mailMetaHTML(); bindMailMeta(meta); }
  });
  $('[data-mail-new]', root)?.addEventListener('click', () => { mailCompose = true; mailDraft = { to: '', subject: '', body: '' }; pendingMailFocus = true; render(); });
  if (pendingMailFocus && mailCompose) { pendingMailFocus = false; $<HTMLInputElement>('[data-mail-to]', root)?.focus(); }
  $<HTMLInputElement>('[data-mail-to]', root)?.addEventListener('input', e => { mailDraft.to = (e.target as HTMLInputElement).value; });
  $<HTMLInputElement>('[data-mail-subject]', root)?.addEventListener('input', e => { mailDraft.subject = (e.target as HTMLInputElement).value; });
  $<HTMLTextAreaElement>('[data-mail-body]', root)?.addEventListener('input', e => { mailDraft.body = (e.target as HTMLTextAreaElement).value; });
  $('[data-mail-compose-back]', root)?.addEventListener('click', () => {
    const dirty = mailDraft.to.trim() || mailDraft.subject.trim() || mailDraft.body.trim();
    mailCompose = false; mailDraft = { to: '', subject: '', body: '' }; render(); $('[data-testid="mail-new"]')?.focus();
    if (dirty) toast('邮件草稿已丢弃');
  });
  $('[data-mail-send]', root)?.addEventListener('click', () => {
    if (Date.now() - lastMailSendAt < 800) return; // 防连点（内存时间戳，不持久化）
    const to = mailDraft.to.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { toast('收件人邮箱格式不正确'); $<HTMLInputElement>('[data-mail-to]')?.focus(); return; }
    lastMailSendAt = Date.now();
    const queued = S.cc.flight;
    S.mails.unshift({ id: uid(), from: '我 → ' + to.slice(0, 36), subject: mailDraft.subject.trim().slice(0, 80), body: mailDraft.body.slice(0, 3000), at: Date.now(), read: true, starred: false, folder: queued ? 'outbox' : 'sent' });
    while (S.mails.length > 100) S.mails.pop();
    mailCompose = false; mailDraft = { to: '', subject: '', body: '' }; mailFolder = 'sent'; mailQuery = ''; render();
    $('[data-mail-tab="sent"]')?.focus();
    toast(queued ? '飞行模式中，邮件已排队，关闭飞行后自动发送（模拟）' : '邮件已发送（模拟）');
  });
  $('[data-mail-back]', root)?.addEventListener('click', () => { const backId = mailOpen; mailOpen = ''; render(); $(`[data-mail-open="${backId}"]`)?.focus(); });
  $('[data-mail-toggle-read]', root)?.addEventListener('click', () => {
    const m = S.mails.find(x => x.id === mailOpen); if (!m) return;
    m.read = !m.read; render(); $('[data-testid="mail-toggle-read"]')?.focus(); // 留在详情页，角标同步
    toast(m.read ? '已标为已读' : '已标为未读');
  });
  const mailLeaveDetail = (act: 'archive' | 'delete') => {
    const idx = S.mails.findIndex(m => m.id === mailOpen); if (idx < 0) return;
    const visible = filteredMails().map(m => m.id); const pos = visible.indexOf(mailOpen);
    const neighbor = visible[pos + 1] ?? visible[pos - 1] ?? '';
    const snap = { ...S.mails[idx]! }; const fromFolder = snap.folder;
    if (act === 'delete') S.mails.splice(idx, 1);
    else S.mails[idx]!.folder = fromFolder === 'inbox' ? 'archived' : 'inbox'; // 归档不改变 read/starred
    mailOpen = ''; render();
    (neighbor ? $(`[data-mail-open="${neighbor}"]`) : $('[data-testid="mail-new"]'))?.focus(); // 焦点落相邻行，不落 body
    let undone = false;
    toast(act === 'delete' ? '邮件已删除' : fromFolder === 'inbox' ? '邮件已归档' : '已取消归档', { label: '撤销', fn: () => {
      if (undone) return; undone = true;
      if (act === 'delete') { if (!S.mails.some(m => m.id === snap.id)) S.mails.splice(Math.min(idx, S.mails.length), 0, snap); }
      else { const m = S.mails.find(x => x.id === snap.id); if (m) m.folder = fromFolder; }
      render(); $(`[data-mail-open="${snap.id}"]`)?.focus();
    } });
  };
  $('[data-mail-archive]', root)?.addEventListener('click', () => mailLeaveDetail('archive'));
  $('[data-mail-del]', root)?.addEventListener('click', () => mailLeaveDetail('delete'));
  // maps（搜索局部更新不整页 render；收藏/最近持久化；导航离开 App 继续）
  const bindMapRows = (scope: ParentNode) => {
    $$('[data-map-place]', scope).forEach(b => b.addEventListener('click', () => { mapSel = b.dataset.mapPlace!; render(); }));
    $$('[data-map-fav]', scope).forEach(b => b.addEventListener('click', () => { const id = b.dataset.mapFav!;
      S.maps.favs = S.maps.favs.includes(id) ? S.maps.favs.filter(x => x !== id) : [...S.maps.favs, id].slice(0, 6);
      render(); toast(S.maps.favs.includes(id) ? `已收藏${placeById(id)!.name}` : `已取消收藏${placeById(id)!.name}`); }));
  };
  const bindMapMeta = (scope: ParentNode) => { $('[data-map-clear-search]', scope)?.addEventListener('click', () => {
    mapQuery = ''; render(); $<HTMLInputElement>('[data-map-search]')?.focus(); }); };
  bindMapRows(root); bindMapMeta(root);
  $$('[data-map-cat]', root).forEach(b => b.addEventListener('click', () => { mapCat = b.dataset.mapCat!; render(); }));
  $$('[data-map-mode]', root).forEach(b => b.addEventListener('click', () => { mapMode = b.dataset.mapMode as TravelMode; render(); }));
  $$('[data-map-start]', root).forEach(b => b.addEventListener('click', () => startNav(b.dataset.mapStart!)));
  $$('[data-end-nav]', root).forEach(b => b.addEventListener('click', () => { if (endNav('ended')) { S.overlay = ''; render(); toast('导航已结束'); } }));
  $<HTMLInputElement>('[data-map-search]', root)?.addEventListener('input', e => {
    mapQuery = (e.target as HTMLInputElement).value; // 只局部更新列表/计数，不丢焦点
    const list = $('[data-map-list]'); if (list) { list.innerHTML = mapListHTML(); bindMapRows(list); }
    const meta = $('[data-map-meta]'); if (meta) { meta.innerHTML = mapMetaHTML(); bindMapMeta(meta); }
  });
  // files（搜索局部更新；删除/彻底删除/清空带撤销，恢复按 id 去重+名字冲突消歧；重命名/编辑不可撤销）
  const bindFileRows = (scope: ParentNode) => {
    $$('[data-file]', scope).forEach(b => b.addEventListener('click', () => {
      const f = S.files.find(x => x.id === b.dataset.file); if (!f) return;
      fileOpen = f.id; fileDraft = { name: f.name, content: f.content }; render(); $('[data-file-back]')?.focus(); }));
    $$('[data-file-fav]', scope).forEach(b => b.addEventListener('click', () => {
      const f = S.files.find(x => x.id === b.dataset.fileFav); if (!f) return;
      f.fav = !f.fav; render(); $(`[data-file-fav="${f.id}"]`)?.focus();
      toast(f.fav ? `已收藏 ${f.name}` : `已取消收藏 ${f.name}`); }));
    $$('[data-file-del]', scope).forEach(b => b.addEventListener('click', () => deleteFile(b.dataset.fileDel!)));
    $$('[data-file-restore]', scope).forEach(b => b.addEventListener('click', () => restoreFile(b.dataset.fileRestore!)));
    $$('[data-file-purge]', scope).forEach(b => b.addEventListener('click', () => purgeFile(b.dataset.filePurge!)));
  };
  const bindFileMeta = (scope: ParentNode) => $('[data-file-clear-search]', scope)?.addEventListener('click', () => {
    fileQuery = ''; render(); $<HTMLInputElement>('[data-file-search]')?.focus(); });
  const neighborFileSel = (id: string) => { const vis = curFiles().map(f => f.id); const pos = vis.indexOf(id);
    const nb = vis[pos + 1] ?? vis[pos - 1] ?? ''; return nb ? `[data-file="${nb}"]` : '[data-testid="file-new"]'; };
  function deleteFile(id: string) {
    const f = S.files.find(x => x.id === id && !x.trashed); if (!f) return;
    const focusSel = neighborFileSel(id);
    f.trashed = true; f.trashedAt = Date.now(); if (fileOpen === id) { fileOpen = ''; fileDraft = null; }
    render(); $(focusSel)?.focus();
    let undone = false;
    toast(`已移到最近删除：${f.name}`, { label: '撤销', fn: () => {
      if (undone) return; undone = true;
      const cur = S.files.find(x => x.id === id); if (!cur || !cur.trashed) return; // 已恢复/已彻底删除则不复活
      cur.name = uniqueName(cur.name, S.files, cur.id); cur.trashed = false; cur.trashedAt = 0; render(); $(`[data-file="${id}"]`)?.focus(); } });
  }
  function restoreFile(id: string) {
    const f = S.files.find(x => x.id === id && x.trashed); if (!f) return;
    const focusSel = neighborFileSel(id);
    f.name = uniqueName(f.name, S.files, f.id); f.trashed = false; f.trashedAt = 0;
    if (fileOpen === id) { fileOpen = ''; fileDraft = null; }
    render(); $(focusSel)?.focus(); toast(`已恢复：${f.name}`);
  }
  function purgeFile(id: string) {
    const idx = S.files.findIndex(x => x.id === id && x.trashed); if (idx < 0) return;
    const focusSel = neighborFileSel(id); const snap = { ...S.files[idx]! };
    S.files.splice(idx, 1); if (fileOpen === id) { fileOpen = ''; fileDraft = null; }
    render(); $(focusSel)?.focus();
    let undone = false;
    toast(`已彻底删除：${snap.name}，释放 ${fmtSize(snap.size)}`, { label: '撤销', fn: () => {
      if (undone || S.files.some(x => x.id === snap.id)) return; undone = true;
      snap.name = uniqueName(snap.name, S.files, snap.id);
      S.files.splice(Math.min(idx, S.files.length), 0, snap); render(); $(`[data-file="${snap.id}"]`)?.focus(); } });
  }
  bindFileRows(root); bindFileMeta(root);
  $$('[data-file-cat]', root).forEach(b => b.addEventListener('click', () => { fileCat = b.dataset.fileCat as FileCat; render(); $(`[data-file-cat="${fileCat}"]`)?.focus(); }));
  $$('[data-file-sort]', root).forEach(b => b.addEventListener('click', () => { fileSort = b.dataset.fileSort as FileSort; render(); $(`[data-file-sort="${fileSort}"]`)?.focus(); }));
  $<HTMLInputElement>('[data-file-search]', root)?.addEventListener('input', e => {
    fileQuery = (e.target as HTMLInputElement).value; // 只局部更新列表/计数，不丢焦点
    const list = $('[data-file-list]'); if (list) { list.innerHTML = fileListHTML(); bindFileRows(list); }
    const meta = $('[data-file-meta]'); if (meta) { meta.innerHTML = fileMetaHTML(); bindFileMeta(meta); }
  });
  $('[data-file-new]', root)?.addEventListener('click', () => {
    if (Date.now() - lastFileCreateAt < 800) return; // 防连点
    if (storageUsed(S.files) >= FILE_QUOTA) { toast('存储空间不足，清空最近删除可释放空间'); return; }
    if (S.files.length >= 100) { toast('文件数量已达上限（100）'); return; }
    lastFileCreateAt = Date.now();
    const f: FileItem = { id: uid(), name: uniqueName('未命名.txt', S.files), kind: 'doc', size: 0, updatedAt: Date.now(), fav: false, trashed: false, trashedAt: 0, content: '' };
    S.files.unshift(f); fileCat = 'all'; fileQuery = ''; fileOpen = f.id; fileDraft = { name: f.name, content: '' }; pendingFileFocus = true; render();
    toast(`已新建 ${f.name}`);
  });
  if (pendingFileFocus && fileOpen) { pendingFileFocus = false; $<HTMLTextAreaElement>('[data-file-content]', root)?.focus(); }
  $<HTMLInputElement>('[data-file-name]', root)?.addEventListener('input', e => { if (fileDraft) fileDraft.name = (e.target as HTMLInputElement).value; });
  $<HTMLTextAreaElement>('[data-file-content]', root)?.addEventListener('input', e => { if (fileDraft) fileDraft.content = (e.target as HTMLTextAreaElement).value; });
  $('[data-file-back]', root)?.addEventListener('click', () => {
    const backId = fileOpen; const dirty = fileDirty(); fileOpen = ''; fileDraft = null; render();
    $(`[data-file="${backId}"]`)?.focus(); if (dirty) toast('文件未保存修改已丢弃'); });
  $('[data-file-save]', root)?.addEventListener('click', () => {
    const f = S.files.find(x => x.id === fileOpen); if (!f || !fileDraft) return;
    const name = validFileName(fileDraft.name);
    if (!name) { toast('文件名不合法：不能为空、不能含 / 或 \\、不能是纯扩展名'); $<HTMLInputElement>('[data-file-name]')?.focus(); return; }
    const finalName = uniqueName(name, S.files, f.id); // 重名自动 (2) 后缀（含回收站判定）
    f.name = finalName;
    if (f.kind === 'doc') { f.content = fileDraft.content.slice(0, 20000); f.size = utf8Bytes(f.content); }
    f.updatedAt = Date.now(); fileDraft = { name: f.name, content: f.content }; render();
    $('[data-testid="file-save"]')?.focus();
    toast(finalName !== name ? `已保存，重名自动改名为 ${finalName}` : '文件已保存');
  });
  $('[data-file-dup]', root)?.addEventListener('click', () => {
    const f = S.files.find(x => x.id === fileOpen); if (!f) return;
    if (storageUsed(S.files) + f.size > FILE_QUOTA) { toast('存储空间不足，无法复制；清空最近删除可释放空间'); return; }
    if (S.files.length >= 100) { toast('文件数量已达上限（100）'); return; }
    const copy: FileItem = { ...f, id: uid(), name: uniqueName(f.name, S.files), fav: false, trashed: false, trashedAt: 0, updatedAt: Date.now() };
    S.files.unshift(copy); fileOpen = copy.id; fileDraft = { name: copy.name, content: copy.content }; render();
    $('[data-file-back]')?.focus(); toast(`已复制为 ${copy.name}`);
  });
  $('[data-file-empty-trash]', root)?.addEventListener('click', () => {
    const batch = S.files.map((f, i) => ({ f: { ...f }, i })).filter(x => x.f.trashed);
    if (!batch.length) return;
    const freed = batch.reduce((n, x) => n + x.f.size, 0);
    S.files = S.files.filter(f => !f.trashed); render(); $('[data-testid="file-new"]')?.focus();
    let undone = false;
    toast(`最近删除已清空，释放 ${fmtSize(freed)}`, { label: '撤销', fn: () => {
      if (undone) return; undone = true;
      batch.forEach(({ f, i }) => { if (S.files.some(x => x.id === f.id)) return; // 按 id 去重，不吞后续新建
        f.name = uniqueName(f.name, S.files, f.id);
        S.files.splice(Math.min(i, S.files.length), 0, f); }); // 按原顺序位置恢复
      render(); } });
  });
  // health（同日就地改；步数/睡眠反向按钮即时可逆不做 toast；饮水 +250 带撤销按 date 增量减法幂等）
  $<HTMLInputElement>('[data-health-heart-input]', root)?.addEventListener('input', e => { heartDraft = (e.target as HTMLInputElement).value; });
  $$('[data-health-act]', root).forEach(b => b.addEventListener('click', () => {
    const act = b.dataset.healthAct!; const today = localISO(new Date()); const day = ensureToday(S.health, today);
    const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
    if (act === 'steps+500' || act === 'steps-500') { const before = day.steps; day.steps = clamp(day.steps + (act.endsWith('+500') ? 500 : -500), STEPS_MAX);
      if (day.steps === before) { toast(day.steps >= STEPS_MAX ? '步数已达上限' : '步数不能小于 0'); return; }
      announce('health:steps:' + day.steps, `今日步数 ${day.steps} 步`); render(); return; }
    if (act === 'sleep+30' || act === 'sleep-30') { const before = day.sleepMin; day.sleepMin = clamp(day.sleepMin + (act.endsWith('+30') ? 30 : -30), SLEEP_MAX);
      if (day.sleepMin === before) { toast(day.sleepMin >= SLEEP_MAX ? '睡眠已达 24 小时上限' : '睡眠不能小于 0'); return; }
      announce('health:sleep:' + day.sleepMin, `睡眠 ${fmtSleep(day.sleepMin)}`); render(); return; }
    if (act === 'water-250') { if (day.water <= 0) return; day.water = clamp(day.water - 250, WATER_MAX); render(); return; }
    if (act === 'water+250') { if (day.water >= WATER_MAX) { toast('饮水已达上限'); return; }
      day.water = clamp(day.water + 250, WATER_MAX); render();
      let undone = false; const date = today;
      toast(`已记录饮水 ${day.water} ml`, { label: '撤销', fn: () => { if (undone) return; undone = true;
        const d = S.health.days.find(x => x.date === date); if (!d) return; // 按记录 date 撤销，跨午夜不改错天；增量减法不吞后续 +250
        d.water = clamp(d.water - 250, WATER_MAX); render(); } });
      return; }
    if (act === 'heart-save') { const v = heartDraft.trim();
      if (v !== '' && validHeart(Number(v)) === 0) { heartErr = true; render(); $<HTMLInputElement>('[data-health-heart-input]')?.focus(); return; }
      heartErr = false; day.heart = v === '' ? 0 : validHeart(Number(v)); heartDraft = ''; render();
      $('[data-testid="health-heart-save"]')?.focus(); toast(day.heart ? `心率已记录 ${day.heart} 次/分` : '心率已清除（未记录）'); return; }
    if (act.startsWith('goal') || act.startsWith('wgoal')) {
      if (act.startsWith('wgoal')) S.health.waterGoal = Math.min(10000, Math.max(250, S.health.waterGoal + (act.endsWith('+250') ? 250 : -250)));
      else S.health.goal = Math.min(30000, Math.max(1000, S.health.goal + (act.endsWith('+1000') ? 1000 : -1000)));
      render(); return; }
  }));
  // wallet（余额分整数单一真源；删卡不级联删流水，孤儿流水标已删除卡；撤销按 txnId 精确移除）
  const walletGuard = () => { const now = Date.now(); if (now - lastWalletActAt < 250) return false; lastWalletActAt = now; return true; };
  $$('[data-wallet-card]', root).forEach(b => b.addEventListener('click', () => { walletOpen = b.dataset.walletCard!; render(); $('[data-wallet-back]')?.focus(); }));
  $$('[data-wallet-default]', root).forEach(b => b.addEventListener('click', () => {
    const c = S.wallet.cards.find(x => x.id === b.dataset.walletDefault); if (!c) return;
    S.wallet.defaultId = c.id; render(); $(`[data-wallet-card="${c.id}"]`)?.focus(); toast(`${c.title} 已设为默认卡`); }));
  $('[data-wallet-back]', root)?.addEventListener('click', () => { const backId = walletOpen; walletOpen = ''; render(); $(`[data-wallet-card="${backId}"]`)?.focus(); });
  $('[data-wallet-add-toggle]', root)?.addEventListener('click', () => {
    if (walletForm) { const dirty = walletDraft.title.trim() || walletDraft.code.trim() || walletDraft.expiry;
      walletForm = false; walletDraft = freshWalletDraft(); walletErr = ''; render(); $('[data-testid="wallet-add-toggle"]')?.focus();
      if (dirty) toast('加卡草稿已丢弃'); return; }
    walletForm = true; render(); $<HTMLInputElement>('[data-wallet-title]')?.focus(); });
  $('[data-wallet-add-cancel]', root)?.addEventListener('click', () => {
    const dirty = walletDraft.title.trim() || walletDraft.code.trim() || walletDraft.expiry;
    walletForm = false; walletDraft = freshWalletDraft(); walletErr = ''; render(); $('[data-testid="wallet-add-toggle"]')?.focus();
    if (dirty) toast('加卡草稿已丢弃'); });
  $<HTMLInputElement>('[data-wallet-title]', root)?.addEventListener('input', e => { walletDraft.title = (e.target as HTMLInputElement).value; });
  $<HTMLInputElement>('[data-wallet-code]', root)?.addEventListener('input', e => { walletDraft.code = (e.target as HTMLInputElement).value; });
  $<HTMLInputElement>('[data-wallet-expiry]', root)?.addEventListener('input', e => { walletDraft.expiry = (e.target as HTMLInputElement).value; });
  $$('[data-wallet-kind]', root).forEach(b => b.addEventListener('click', () => { walletDraft.kind = b.dataset.walletKind as CardKind; render(); }));
  $('[data-wallet-add]', root)?.addEventListener('click', () => {
    if (!walletGuard()) return;
    const title = walletDraft.title.trim().slice(0, 30);
    if (!title) { walletErr = 'title'; render(); $<HTMLInputElement>('[data-wallet-title]')?.focus(); return; }
    if (!/^\d{4}$/.test(walletDraft.code.trim())) { walletErr = 'code'; render(); $<HTMLInputElement>('[data-wallet-code]')?.focus(); return; }
    if (walletDraft.expiry && !isValidISODate(walletDraft.expiry)) { walletErr = 'expiry'; render(); $<HTMLInputElement>('[data-wallet-expiry]')?.focus(); return; }
    if (S.wallet.cards.length >= CARDS_MAX) { toast(`卡片已达 ${CARDS_MAX} 张上限`); return; }
    const card = { id: uid(), kind: walletDraft.kind, title, code: walletDraft.code.trim(), balance: 0, expiry: walletDraft.expiry };
    S.wallet.cards.push(card);
    if (!S.wallet.defaultId) S.wallet.defaultId = card.id; // 首张自动默认，已有卡不抢默认
    walletForm = false; walletDraft = freshWalletDraft(); walletErr = ''; render();
    $(`[data-wallet-card="${card.id}"]`)?.focus(); toast(`已添加 ${title}（模拟）`); });
  $$('[data-wallet-act]', root).forEach(b => b.addEventListener('click', () => {
    const act = b.dataset.walletAct!; const card = S.wallet.cards.find(c => c.id === walletOpen); if (!card) return;
    if (act === 'default') { S.wallet.defaultId = card.id; render(); $('[data-wallet-back]')?.focus(); toast(`${card.title} 已设为默认卡`); return; }
    if (act === 'delete') {
      if (!walletGuard()) return;
      const idx = S.wallet.cards.findIndex(c => c.id === card.id);
      const snap = { ...card }; const prevDefaultId = S.wallet.defaultId;
      const order = sortedCards(S.wallet); const pos = order.findIndex(c => c.id === card.id);
      const neighbor = order[pos + 1] ?? order[pos - 1];
      S.wallet.cards = S.wallet.cards.filter(c => c.id !== card.id); // 流水保留，成孤儿标已删除卡
      const fallbackId = S.wallet.defaultId === card.id ? (S.wallet.cards[0]?.id ?? '') : S.wallet.defaultId;
      S.wallet.defaultId = fallbackId; walletOpen = ''; render();
      (neighbor ? $(`[data-wallet-card="${neighbor.id}"]`) : $('[data-testid="wallet-add-toggle"]'))?.focus();
      let undone = false;
      toast(prevDefaultId === card.id && fallbackId
        ? `已删除 ${snap.title}，默认卡已切换为 ${S.wallet.cards.find(c => c.id === fallbackId)?.title}（模拟）`
        : `已删除 ${snap.title}（模拟）`, { label: '撤销', fn: () => {
        if (undone) return; undone = true;
        if (S.wallet.cards.some(c => c.id === snap.id)) return;
        S.wallet.cards.splice(Math.min(idx, S.wallet.cards.length), 0, snap);
        if (prevDefaultId === snap.id && S.wallet.defaultId === fallbackId) S.wallet.defaultId = snap.id; // 窗口内新设默认不覆盖
        render(); $(`[data-wallet-card="${snap.id}"]`)?.focus(); } });
      return; }
    if (!walletGuard()) return;
    if (act === 'top10') walletApply(card.id, 1000, '模拟充值');
    else if (act === 'top50') walletApply(card.id, 5000, '模拟充值');
    else if (act === 'spend5') walletApply(card.id, -500, '模拟消费');
    else if (act === 'redeem' && card.balance > 0) walletApply(card.id, -card.balance, '模拟核销');
  }));
  // store（installed 唯一真源；安装中只取消不可卸载；全部更新跳过进行中、合并 toast）
  const bindStoreRows = (scope: ParentNode) => {
    $$('[data-store-open]', scope).forEach(b => b.addEventListener('click', () => { storeOpen = b.dataset.storeOpen!; render(); $('[data-store-back]')?.focus(); }));
    $$('[data-store-wish]', scope).forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.storeWish!; const app = catalogById(id); if (!app) return;
      const on = S.storeApp.wishlist.includes(id);
      S.storeApp.wishlist = on ? S.storeApp.wishlist.filter(x => x !== id) : [...S.storeApp.wishlist, id];
      render(); $(`[data-store-wish="${id}"]`)?.focus();
      toast(on ? `${app.name} 已移出心愿单` : `${app.name} 已加入心愿单`); }));
    $$('[data-store-act]', scope).forEach(b => b.addEventListener('click', () => {
      const [act, id] = b.dataset.storeAct!.split(':'); const app = catalogById(id!); if (!app) return;
      if (act === 'get') startInstall(id!, 'install');
      else if (act === 'update') startInstall(id!, 'update');
      else if (act === 'open') toast(`模拟打开 ${app.name}（概念应用，无真实程序）`); }));
    $$('[data-store-cancel]', scope).forEach(b => b.addEventListener('click', () => cancelInstall(b.dataset.storeCancel!)));
    $$('[data-store-uninstall]', scope).forEach(b => b.addEventListener('click', () => uninstallApp(b.dataset.storeUninstall!)));
  };
  bindStoreRows(root);
  $('[data-store-back]', root)?.addEventListener('click', () => { const backId = storeOpen; storeOpen = ''; render(); $(`[data-store-open="${backId}"]`)?.focus(); });
  $$('[data-store-tab]', root).forEach(b => b.addEventListener('click', () => { storeTab = b.dataset.storeTab as StoreTab; render(); $(`[data-store-tab="${storeTab}"]`)?.focus(); }));
  $$('[data-store-cat]', root).forEach(b => b.addEventListener('click', () => { storeCat = b.dataset.storeCat as StoreCat | '全部'; render(); $(`[data-store-cat="${storeCat}"]`)?.focus(); }));
  $('[data-store-update-all]', root)?.addEventListener('click', () => {
    if (S.cc.flight) { toast('飞行模式已开启，无法更新应用（本地模拟不排队，关闭飞行后再试）'); return; }
    const targets = updatesList(S.storeApp).filter(a => !installing.has(a.id)); // 跳过进行中
    if (!targets.length) { toast('没有可更新的应用'); return; }
    storeBatch = { ids: new Set(targets.map(a => a.id)), done: 0 };
    targets.forEach(a => startInstall(a.id, 'update'));
    $('[data-testid="store-update-all"]')?.focus();
  });
  const bindStoreMeta = (scope: ParentNode) => $('[data-store-clear-search]', scope)?.addEventListener('click', () => {
    storeQuery = ''; render(); $<HTMLInputElement>('[data-store-search]')?.focus(); });
  bindStoreMeta(root);
  $<HTMLInputElement>('[data-store-search]', root)?.addEventListener('input', e => { // 局部更新列表保焦点
    storeQuery = (e.target as HTMLInputElement).value;
    const list = $('[data-store-list]'); if (list) { list.innerHTML = storeListHTML(); bindStoreRows(list); }
    const count = $('[data-store-count]'); if (count) { count.innerHTML = `${storeCountText()}${storeQuery.trim() ? ' <button data-store-clear-search>清除搜索</button>' : ''}`; bindStoreMeta(count); }
  });
  // generic mock
  let mockCount = 0;
  $('[data-mock-act]', root)?.addEventListener('click', e => {
    mockCount++; const c = $('[data-mock-count]'); if (c) c.textContent = `已互动 ${mockCount} 次`;
    (e.currentTarget as HTMLElement).classList.add('pop'); blip(settings.sound, 760);
  });
  // clock
  $$('[data-timer-preset]', root).forEach(b => b.addEventListener('click', () => {
    const sec = Number(b.dataset.timerPreset); const replacing = timerState.status !== 'idle';
    startTimer(sec); refreshIsland(); render();
    toast(replacing ? `计时器已替换为 ${sec / 60} 分钟` : `计时器已开始（${sec / 60} 分钟），灵动岛显示倒计时`);
  }));
  $('[data-timer-pause]', root)?.addEventListener('click', () => { pauseTimer(); render(); toast('计时器已暂停'); });
  $('[data-timer-resume]', root)?.addEventListener('click', () => { resumeTimer(); refreshIsland(); render(); toast('计时器继续'); });
  $('[data-timer-cancel]', root)?.addEventListener('click', () => { stopTimer(); refreshIsland(); render(); toast('计时器已取消'); });
  $$('[data-sw-act]', root).forEach(b => b.addEventListener('click', () => {
    const act = b.dataset.swAct;
    if (act === 'start') { sw.status = 'running'; sw.startedAt = Date.now(); }
    else if (act === 'pause') { sw.accumMs = swElapsedMs(); sw.status = 'paused'; }
    else if (act === 'lap' && sw.status === 'running') { sw.laps = [...sw.laps, swElapsedMs()].slice(-20); announce('sw:lap:' + sw.laps.length, `计次 ${sw.laps.length}，${fmtSw(sw.laps[sw.laps.length - 1]!)}`); }
    else if (act === 'reset') sw = { status: 'idle', startedAt: 0, accumMs: 0, laps: [] };
    render();
  }));
  const alarmTime = $<HTMLInputElement>('[data-alarm-time]', root);
  const alarmLabel = $<HTMLInputElement>('[data-alarm-label]', root);
  alarmTime?.addEventListener('input', () => { alarmDraft.time = alarmTime.value; });
  alarmLabel?.addEventListener('input', () => { alarmDraft.label = alarmLabel.value; });
  $('[data-alarm-add]', root)?.addEventListener('click', () => {
    const time = alarmDraft.time; const label = alarmDraft.label.trim().slice(0, 30);
    if (!ALARM_TIME.test(time)) { toast('请先选择闹钟时间'); alarmTime?.focus(); return; }
    if (S.alarms.length >= 20) { toast('闹钟已达 20 个上限'); return; }
    const nowHM = new Date().toTimeString().slice(0, 5);
    S.alarms = [...S.alarms, { id: uid(), time, label, enabled: true, lastFired: time < nowHM ? localISO(new Date()) : '' }].sort((a, b) => a.time.localeCompare(b.time));
    alarmDraft = { time: '', label: '' }; render();
    toast(time < nowHM ? `闹钟已添加（${time} 今天已过，明天响）` : `闹钟已添加（${time}）`);
  });
  $$('[data-alarm-toggle]', root).forEach(b => b.addEventListener('click', () => {
    const a = S.alarms.find(x => x.id === b.dataset.alarmToggle); if (!a) return;
    a.enabled = !a.enabled; render(); toast(`闹钟 ${a.time} 已${a.enabled ? '开启' : '关闭'}`);
  }));
  $$('[data-alarm-del]', root).forEach(b => b.addEventListener('click', () => {
    const idx = S.alarms.findIndex(x => x.id === b.dataset.alarmDel); if (idx < 0) return;
    const [gone] = S.alarms.splice(idx, 1); render();
    let undone = false;
    toast(`已删除闹钟 ${gone!.time}`, { label: '撤销', fn: () => {
      if (undone || S.alarms.some(x => x.id === gone!.id)) return; undone = true;
      S.alarms = [...S.alarms, gone!].sort((a, b2) => a.time.localeCompare(b2.time)); render();
    } });
  }));
  // messages
  $$('[data-msg-thread]', root).forEach(b => b.addEventListener('click', () => {
    const t = S.threads.find(x => x.id === b.dataset.msgThread); if (!t) return;
    msgThread = t.id; msgDraft = ''; t.unread = 0; msgNearBottom = true; pendingMsgFocus = true; render();
  }));
  $$('[data-msg-del]', root).forEach(b => b.addEventListener('click', () => {
    const idx = S.threads.findIndex(t => t.id === b.dataset.msgDel); if (idx < 0) return;
    const anchorId = idx > 0 ? S.threads[idx - 1]!.id : null;
    const [gone] = S.threads.splice(idx, 1);
    const ph = pendingReplies.get(gone!.id); if (ph) { clearTimeout(ph); pendingReplies.delete(gone!.id); } // 删会话取消待回复，撤销后不补幽灵回复
    render();
    const rows = $$('[data-msg-thread]', root); (rows[Math.min(idx, rows.length - 1)] ?? $('[data-testid="msg-summary"]', root))?.focus?.();
    let undone = false;
    toast(`已删除与${gone!.name}的会话`, { label: '撤销', fn: () => {
      if (undone || S.threads.some(t => t.id === gone!.id)) return; undone = true;
      const at = anchorId ? S.threads.findIndex(t => t.id === anchorId) : -1;
      if (at >= 0) S.threads.splice(at + 1, 0, gone!); else S.threads.unshift(gone!);
      render(); $(`[data-msg-thread="${gone!.id}"]`)?.focus();
    } });
  }));
  $('[data-msg-back]', root)?.addEventListener('click', () => { const backId = msgThread; msgThread = ''; render(); $(`[data-msg-thread="${backId}"]`)?.focus(); });
  const msgInput = $<HTMLInputElement>('[data-msg-input]', root);
  const msgLog = $('[data-msg-log]', root);
  if (msgLog) {
    if (msgNearBottom) msgLog.scrollTop = msgLog.scrollHeight; // 仅底部附近/刚打开/刚发送才滚底，不打断上翻
    msgLog.addEventListener('scroll', () => { msgNearBottom = msgLog.scrollHeight - msgLog.scrollTop - msgLog.clientHeight < 80; });
    later(60, () => msgLog.setAttribute('aria-live', 'polite')); // 初始历史不播，之后只播增量
  }
  if (pendingMsgFocus && msgInput) { pendingMsgFocus = false; msgInput.focus(); }
  msgInput?.addEventListener('input', () => { msgDraft = msgInput.value;
    const btn = $<HTMLButtonElement>('[data-msg-send]', root); if (btn) btn.disabled = !msgDraft.trim(); });
  const sendMsg = () => {
    const t = S.threads.find(x => x.id === msgThread); const text = msgDraft.trim().slice(0, 500);
    if (!t || !text) return;
    t.msgs = [...t.msgs, { id: uid(), from: 'me' as const, text, at: Date.now() }].slice(-200);
    msgDraft = ''; msgNearBottom = true; pendingMsgFocus = true; render(); scheduleReply(t.id);
  };
  $('[data-msg-send]', root)?.addEventListener('click', sendMsg);
  msgInput?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendMsg(); } });
  // phone
  const dialRender = () => render();
  $$('[data-dial]', root).forEach(b => b.addEventListener('click', () => {
    if (dialNumber.length >= 20) { toast('号码已达 20 位上限'); return; }
    dialNumber += b.dataset.dial!; blip(settings.sound, 640); dialRender();
    $(`[data-dial="${b.dataset.dial}"]`)?.focus();
  }));
  $('[data-dial-back]', root)?.addEventListener('click', () => { dialNumber = dialNumber.slice(0, -1); render(); $('[data-dial-back]')?.focus(); });
  $('[data-dial-call]', root)?.addEventListener('click', () => { if (dialNumber) startCall(dialNumber); });
  $$('[data-call-fill]', root).forEach(b => b.addEventListener('click', () => { dialNumber = b.dataset.callFill!; render(); $('[data-testid="dial-call"]')?.focus(); toast('已填回号码，点拨打呼叫'); }));
  $('[data-calls-clear]', root)?.addEventListener('click', () => {
    const gone = S.calls; if (!gone.length) return; S.calls = []; render(); $('[data-dial="1"]')?.focus();
    let undone = false;
    toast('最近通话已清空', { label: '撤销', fn: () => { if (undone) return; undone = true;
      S.calls = [...S.calls, ...gone.filter(g => !S.calls.some(c => c.id === g.id))].slice(0, 30); render(); } }); // 不吞清空后新通话
  });
}

export function init() {
  applySettings();
  const route = parseRoute(location.hash || loadJSON(store, 'phone18:lastRoute', '#/lock'));
  if (route.params.theme && ['light', 'dark', 'glass', 'oled'].includes(route.params.theme)) settings.theme = route.params.theme as Theme;
  if (route.params.speed && [0.5, 1, 1.5].includes(Number(route.params.speed))) settings.speed = Number(route.params.speed);
  if (route.screen === 'app' && route.app === 'camera' && lockCamera) { S.screen = 'app'; S.app = 'camera'; S.unlocked = false; } // 刷新恢复锁屏相机，不绕过解锁
  else if (route.screen === 'app' && route.app) { S.screen = 'app'; S.app = route.app; S.unlocked = true; }
  else if (route.screen === 'home') { S.screen = 'home'; S.unlocked = true; }
  else if (route.screen === 'control-center') { S.screen = 'home'; S.unlocked = true; S.overlay = 'control'; }
  else if (route.screen === 'notification-center') { S.screen = 'home'; S.unlocked = true; S.overlay = 'notifs'; }
  else if (route.screen === 'app-switcher') { S.screen = 'home'; S.unlocked = true; S.overlay = 'switcher'; }
  else if (route.screen === 'settings') { S.screen = 'app'; S.app = 'settings'; S.unlocked = true; }
  render();
  if (!store.persistent) later(400, () => toast('本地存储不可用，本次状态不会保留'));
  watchFps(eco => { document.documentElement.classList.toggle('eco', eco); toast(eco ? '已开启省电模式（低帧率）' : '帧率恢复，已退出省电模式'); }); // eco 只降玻璃模糊，不覆盖手动 reduced
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tickOnce(); else if (S.music.playing) persist(); }); // 回前台追赶；隐藏仅补写音乐节流窗口（无条件 persist 会覆盖外部写入的存储）
  addEventListener('pagehide', () => { if (S.music.playing) persist(); });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', e => { if (!settings.reducedManual) { settings.reduced = e.matches; render(); } });
  addEventListener('hashchange', () => {
    const r = parseRoute(location.hash);
    const cur = routeHash({ screen: S.screen, app: S.app, params: {} });
    if (location.hash === cur) return;
    if (lockCamera && !(r.screen === 'app' && r.app === 'camera')) { setLockCamera(false); S.screen = 'lock'; S.app = ''; S.overlay = ''; location.hash = '#/lock'; render(); return; } // 手改 hash/后退也不能绕出锁屏相机
    if (r.screen === 'app' && r.app) { S.screen = 'app'; S.app = r.app; S.unlocked = true; }
    else { S.screen = r.screen === 'settings' ? 'app' : r.screen; if (r.screen === 'settings') S.app = 'settings'; if (r.screen !== 'lock') S.unlocked = true; }
    S.overlay = r.screen === 'control-center' ? 'control' : r.screen === 'notification-center' ? 'notifs' : r.screen === 'app-switcher' ? 'switcher' : '';
    if (['control-center', 'notification-center', 'app-switcher'].includes(r.screen)) S.screen = 'home';
    render();
  });
  addEventListener('keydown', e => { // 单一分发：重置弹窗 > 浮层 > 相册查看器 > 主屏
    if (resetOpen) { if (e.key === 'Escape') closeResetDialog(); return; }
    if (pendingImport) { if (e.key === 'Escape') closeImportDialog(); return; } // 导入确认 Esc=取消，不写不刷新
    { const aeK = document.activeElement as HTMLElement | null;
      const act = shortcutAction(e, { unlocked: S.unlocked, hasModal: resetOpen || !!pendingImport, hasOverlay: !!S.overlay,
        activeIsInput: !!aeK && (aeK.tagName === 'INPUT' || aeK.tagName === 'TEXTAREA' || aeK.isContentEditable) });
      if (act) { e.preventDefault(); // 只拦明确目标组合，防浏览器地址栏搜索/历史页抢键
        if (act === 'search') { S.jiggle = false; setOverlay('search'); later(60, () => $<HTMLInputElement>('[data-search-input]')?.focus()); }
        else { go('home'); $('[data-search]')?.focus(); } // 焦点落搜索 pill，不落 body
        return; } }
    if (S.overlay) { if (e.key === 'Escape') setOverlay(''); return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'settings') { // 设置搜索：有词清词留焦点，空词失焦（浮层优先已在上方）
      const aeS = document.activeElement as HTMLElement | null;
      if (aeS?.dataset && 'settingsSearch' in aeS.dataset) { if (settingsQuery) { settingsQuery = ''; render(); $<HTMLInputElement>('[data-settings-search]')?.focus(); } else aeS.blur(); }
      return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'messages' && msgThread) { // 输入框聚焦也回列表，草稿保留
      const backId = msgThread; msgThread = ''; render(); $(`[data-msg-thread="${backId}"]`)?.focus(); return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'mail' && (mailOpen || mailCompose)) { // 写信 Esc 丢弃草稿（与离开一致），详情 Esc 回列表
      const backId = mailOpen; const dirty = mailCompose && (mailDraft.to.trim() || mailDraft.subject.trim() || mailDraft.body.trim());
      mailOpen = ''; mailCompose = false; mailDraft = { to: '', subject: '', body: '' }; render();
      (backId ? $(`[data-mail-open="${backId}"]`) : $('[data-testid="mail-new"]'))?.focus();
      if (dirty) toast('邮件草稿已丢弃');
      return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'files') { // 分层：搜索清词 > 编辑草稿放弃 > 详情回列表
      const ae1 = document.activeElement as HTMLElement | null;
      if (ae1?.dataset && 'fileSearch' in ae1.dataset) { if (fileQuery) { fileQuery = ''; render(); $<HTMLInputElement>('[data-file-search]')?.focus(); } else ae1.blur(); return; }
      if (fileOpen && fileDirty()) { const f = S.files.find(x => x.id === fileOpen); fileDraft = f ? { name: f.name, content: f.content } : null; render(); toast('文件未保存修改已丢弃'); return; }
      if (fileOpen) { const backId = fileOpen; fileOpen = ''; fileDraft = null; render(); $(`[data-file="${backId}"]`)?.focus(); }
      return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'wallet') { // 分层：加卡表单丢草稿 > 详情回列表
      if (walletForm) { const dirty = walletDraft.title.trim() || walletDraft.code.trim() || walletDraft.expiry;
        walletForm = false; walletDraft = freshWalletDraft(); walletErr = ''; render(); $('[data-testid="wallet-add-toggle"]')?.focus();
        if (dirty) toast('加卡草稿已丢弃'); return; }
      if (walletOpen) { const backId = walletOpen; walletOpen = ''; render(); $(`[data-wallet-card="${backId}"]`)?.focus(); }
      return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'store') {
      const ae2 = document.activeElement as HTMLElement | null;
      if (ae2?.dataset && 'storeSearch' in ae2.dataset) { if (storeQuery) { storeQuery = ''; render(); $<HTMLInputElement>('[data-store-search]')?.focus(); } else ae2.blur(); return; }
      if (storeOpen) { const backId = storeOpen; storeOpen = ''; render(); $(`[data-store-open="${backId}"]`)?.focus(); }
      return; }
    if (e.key === 'Escape' && S.screen === 'app' && S.app === 'maps') {
      const ae0 = document.activeElement as HTMLElement | null;
      if (ae0?.dataset && 'mapSearch' in ae0.dataset) { if (mapQuery) { mapQuery = ''; render(); $<HTMLInputElement>('[data-map-search]')?.focus(); } else ae0.blur(); return; }
      if (navState && endNav('ended')) { render(); toast('导航已结束'); }
      return; }
    const ae = document.activeElement as HTMLElement | null;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
    if (S.screen === 'home') {
      if (e.key === 'Escape' && S.jiggle) { S.jiggle = false; render(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setHomePage(S.homePage - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setHomePage(S.homePage + 1); }
      return;
    }
    if (S.screen === 'app' && S.app === 'calculator') { // 单一分发：重置>浮层>输入框>计算器；按钮焦点时 Enter/空格走原生 click 防双触发
      if (ae && ae.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
      const map: Record<string, string> = { '*': '×', '/': '÷', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', '%': '%' };
      const k = /^[0-9.+\-]$/.test(e.key) ? e.key : map[e.key];
      if (k) { e.preventDefault(); calcPress(k); }
      return;
    }
    if (S.screen === 'app' && S.app === 'phone' && !callMeta) {
      if (ae && ae.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
      if (/^[0-9*#+]$/.test(e.key)) { e.preventDefault(); if (dialNumber.length < 20) { dialNumber += e.key; render(); } }
      else if (e.key === 'Backspace') { e.preventDefault(); dialNumber = dialNumber.slice(0, -1); render(); }
      else if (e.key === 'Enter' && dialNumber) { e.preventDefault(); startCall(dialNumber); }
      return;
    }
    if (S.screen === 'app' && S.app === 'gallery' && galView >= 0) {
      const vis = galVisible(); const p = vis.indexOf(galView);
      if (e.key === 'Escape') { galView = -1; render(); }
      else if (e.key === 'ArrowLeft' && p > 0) { galView = vis[p - 1]!; galZoom = 1; render(); }
      else if (e.key === 'ArrowRight' && p >= 0 && p < vis.length - 1) { galView = vis[p + 1]!; galZoom = 1; render(); }
    }
  });
}
