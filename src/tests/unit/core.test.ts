import { describe, it, expect } from 'vitest';
import { APPS } from '../../shell/registry';
import { parseRoute, routeHash } from '../../lib/router';
import { createStorage, loadJSON, saveJSON } from '../../lib/storage';
import { calc, fmt } from '../../lib/calc';
import { swipeDir, longPressMs } from '../../lib/perf';
import { progressPct, barScale } from '../../motion/progress';
import { normalizeWallet, defaultWallet, expiryStatus, fmtMoney, sortedCards } from '../../lib/wallet';
import { normalizeStore, defaultStore, visibleApps, updatesList, compareVersion } from '../../lib/store';
import { normalizeHealth, defaultHealth, ensureToday, weekStats, ringPct, fmtSleep, addDaysISO } from '../../lib/health';

describe('registry', () => {
  it('>=16 apps, unique ids, fields complete', () => {
    expect(APPS.length).toBeGreaterThanOrEqual(16);
    expect(new Set(APPS.map(a => a.id)).size).toBe(APPS.length);
    APPS.forEach(a => { expect(a.name).toBeTruthy(); expect(a.icon).toBeTruthy(); });
    expect(APPS.filter(a => a.dock)).toHaveLength(4);
  });
});
describe('router', () => {
  it('parses app/lock/control + params', () => {
    expect(parseRoute('#/app/camera')).toEqual({ screen: 'app', app: 'camera', params: {} });
    expect(parseRoute('#/lock').screen).toBe('lock');
    expect(parseRoute('#/control-center').screen).toBe('control-center');
    expect(parseRoute('#/home?theme=glass&speed=1.5').params).toEqual({ theme: 'glass', speed: '1.5' });
    expect(routeHash({ screen: 'app', app: 'music', params: {} })).toBe('#/app/music');
  });
});
describe('storage fallback + persistence', () => {
  it('works without localStorage (node) and round-trips settings', () => {
    const s = createStorage(); expect(s.persistent).toBe(false);
    saveJSON(s, 'phone18:settings', { theme: 'glass', speed: 1.5 });
    expect(loadJSON(s, 'phone18:settings', null)).toEqual({ theme: 'glass', speed: 1.5 });
    expect(loadJSON(s, 'missing', 'fb')).toBe('fb');
  });
});
describe('calculator', () => {
  it('ops and divide-by-zero', () => {
    expect(calc(7, '+', 8)).toBe(15); expect(calc(9, '×', 6)).toBe(54);
    expect(() => calc(8, '÷', 0)).toThrow(); expect(fmt(0.1 + 0.2)).toBe('0.3');
  });
});
describe('gestures/progress/notif/gallery logic', () => {
  it('swipe thresholds', () => {
    expect(swipeDir(0, -80)).toBe('up'); expect(swipeDir(90, 0)).toBe('right'); expect(swipeDir(10, 10)).toBeNull();
    expect(longPressMs).toBeGreaterThan(300);
  });
  it('music progress pct', () => { expect(progressPct(107, 214)).toBe(50); expect(progressPct(999, 214)).toBe(100); });
  it('notification clear + gallery fav/select counting', () => {
    let notifs = [{ id: '1' }, { id: '2' }]; notifs = notifs.filter(n => n.id !== '1'); expect(notifs).toHaveLength(1);
    const favs = new Set([1, 4]); favs.add(2); favs.delete(1); expect([...favs].sort()).toEqual([2, 4]);
  });
  it('calendar event creation', () => {
    const events = [{ id: 'e1', date: '2026-12-29', title: '评审' }];
    events.push({ id: 'e2', date: '2026-12-29', title: '新事件' });
    expect(events.filter(e => e.date === '2026-12-29')).toHaveLength(2);
  });
});

import { localISO, isValidISODate, formatTemp, dayLabel } from '../../lib/datetime';
describe('round6 datetime/temp', () => {
  it('localISO uses local fields, not UTC', () => {
    expect(localISO(new Date(2026, 11, 29, 0, 10))).toBe('2026-12-29');
    expect(localISO(new Date(2027, 0, 1, 23, 59))).toBe('2027-01-01');
  });
  it('isValidISODate rejects normalized/illegal dates', () => {
    expect(isValidISODate('2026-12-29')).toBe(true);
    expect(isValidISODate('2025-13-40')).toBe(false);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate(42)).toBe(false);
  });
  it('formatTemp converts once from celsius, no drift', () => {
    expect(formatTemp(18, 'C')).toBe(18); expect(formatTemp(18, 'F')).toBe(64);
    expect(formatTemp(-6, 'F')).toBe(21); expect(formatTemp(0, 'F')).toBe(32);
  });
  it('dayLabel by real date', () => {
    expect(dayLabel(new Date(2026, 11, 29), '2026-12-29', '2026-12-30')).toBe('今天');
    expect(dayLabel(new Date(2026, 11, 30), '2026-12-29', '2026-12-30')).toBe('明天');
    expect(dayLabel(new Date(2026, 11, 31), '2026-12-29', '2026-12-30')).toBe('周四');
  });
});

import { normalizeBrowserUrl } from '../../lib/browser';
describe('round7 calc fmt + browser normalize', () => {
  it('fmt rejects non-finite, exponent for huge/tiny, parses back', () => {
    expect(() => fmt(Infinity)).toThrow(); expect(() => fmt(NaN)).toThrow();
    expect(fmt(1.5e12)).toBe('1.5e+12'); expect(Number(fmt(1.5e12))).toBe(1.5e12);
    expect(fmt(0)).toBe('0'); expect(fmt(-0)).toBe('0');
  });
  it('normalize: concept/bookmark/bare word pass, schemes/space/overlong rejected', () => {
    expect(normalizeBrowserUrl('concept://design')).toEqual({ ok: true, url: 'concept://design' });
    expect(normalizeBrowserUrl('Design')).toEqual({ ok: true, url: 'concept://design' });
    expect(normalizeBrowserUrl(' concept://Weather/page ')).toEqual({ ok: true, url: 'concept://weather/page' });
    expect(normalizeBrowserUrl('')).toEqual({ ok: true, url: 'concept://home' });
    for (const bad of ['https://example.com', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'concept://', 'concept:design', 'a b', '<img onerror=x>', 'x'.repeat(121)])
      expect(normalizeBrowserUrl(bad).ok, bad).toBe(false);
  });
});
import { nextEcoState } from '../../lib/perf';
describe('round8 eco hysteresis', () => {
  it('needs 2 low windows to enable, 2 high to recover, band resets', () => {
    let st = { eco: false, low: 0, high: 0 };
    st = nextEcoState(st, 29.9); expect(st.eco).toBe(false);
    st = nextEcoState(st, 30); expect(st).toEqual({ eco: false, low: 0, high: 0 }); // 边界 30 不算低
    st = nextEcoState(st, 20); st = nextEcoState(st, 20); expect(st.eco).toBe(true);
    st = nextEcoState(st, 50); expect(st.eco).toBe(true); // 边界 50 不算高
    st = nextEcoState(st, 50.1); expect(st.eco).toBe(true);
    st = nextEcoState(st, 60); expect(st.eco).toBe(false);
    expect(nextEcoState(st, NaN)).toEqual(st);
  });
});

import { PLACES, placeById, routePlan, fmtDistance, navProgress } from '../../lib/maps';
describe('round12 maps route/progress', () => {
  it('routePlan deterministic: steps sum to total, eta by mode speed', () => {
    const park = placeById('park')!;
    for (const m of ['walk', 'bike', 'drive'] as const) {
      const plan = routePlan(park, m);
      expect(plan.steps.reduce((n, s) => n + s.dist, 0)).toBe(park.dist);
      expect(plan.steps).toHaveLength(3);
    }
    expect(routePlan(park, 'walk').etaMin).toBe(6); // 450/80=5.625→6
    expect(routePlan(park, 'drive').etaMin).toBe(1);
    expect(PLACES).toHaveLength(6);
    expect(new Set(PLACES.map(p => p.id)).size).toBe(6);
  });
  it('fmtDistance boundaries', () => {
    expect(fmtDistance(0)).toBe('0 米'); expect(fmtDistance(999)).toBe('999 米');
    expect(fmtDistance(1000)).toBe('1 公里'); expect(fmtDistance(1500)).toBe('1.5 公里');
    expect(fmtDistance(-5)).toBe('0 米');
  });
  it('navProgress derives from elapsed, boundary goes to next step, arrival clamps', () => {
    const plan = routePlan(placeById('park')!, 'drive'); // 450m, sim 250m/s
    expect(navProgress(plan, 0)).toMatchObject({ stepIdx: 0, done: false });
    expect(navProgress(plan, 0).remainM).toBe(450);
    const mid = navProgress(plan, 1000); // traveled 250 > step1 203
    expect(mid.stepIdx).toBe(1); expect(mid.remainM).toBe(200);
    expect(navProgress(plan, 100000)).toEqual({ stepIdx: 2, remainM: 0, stepRemainM: 0, done: true });
    expect(navProgress(plan, -500).remainM).toBe(450); // 墙钟回拨 clamp
  });
});

import { fmtSize, utf8Bytes, validFileName, uniqueName, visibleFiles, storageUsed, type FileItem } from '../../lib/files';
describe('round13 files pure logic', () => {
  const mk = (id: string, name: string, extra: Partial<FileItem> = {}): FileItem =>
    ({ id, name, kind: 'doc', size: 10, updatedAt: 100, fav: false, trashed: false, trashedAt: 0, content: '', ...extra });
  it('uniqueName: suffix before ext, loops, case-insensitive, exclude self, no-ext', () => {
    const files = [mk('1', 'a.txt'), mk('2', 'a (2).txt'), mk('3', 'B.TXT'), mk('4', '素材包')];
    expect(uniqueName('a.txt', files)).toBe('a (3).txt');
    expect(uniqueName('b.txt', files)).toBe('b (2).txt'); // 大小写不敏感
    expect(uniqueName('B.TXT', files, '3')).toBe('B.TXT'); // 自身改名不自撞
    expect(uniqueName('素材包', files)).toBe('素材包 (2)');
    expect(uniqueName('新文件.txt', files)).toBe('新文件.txt');
  });
  it('validFileName + utf8Bytes + fmtSize', () => {
    expect(validFileName('  笔记.txt ')).toBe('笔记.txt');
    expect(validFileName('')).toBeNull(); expect(validFileName('a/b.txt')).toBeNull();
    expect(validFileName('.txt')).toBeNull(); expect(validFileName('..')).toBeNull(); expect(validFileName('a.')).toBeNull();
    expect(utf8Bytes('中文🎵')).toBe(10); expect(utf8Bytes('')).toBe(0);
    expect(fmtSize(0)).toBe('0 B'); expect(fmtSize(1536)).toBe('1.5 KB'); expect(fmtSize(1048576)).toBe('1.0 MB'); expect(fmtSize(-1)).toBe('0 B');
  });
  it('visibleFiles: cat/search/sort combo, trash by trashedAt, stable id tiebreak, storage incl trash', () => {
    const files = [
      mk('b', '乙.txt', { updatedAt: 100, size: 50 }),
      mk('a', '甲.txt', { updatedAt: 100, size: 50 }),
      mk('c', '图.jpg', { kind: 'img', updatedAt: 300, fav: true }),
      mk('d', '评审.pdf', { kind: 'pdf', updatedAt: 200 }),
      mk('e', '旧.txt', { trashed: true, trashedAt: 500, updatedAt: 999 }),
      mk('f', '更旧.txt', { trashed: true, trashedAt: 600, updatedAt: 1 }),
    ];
    expect(visibleFiles(files, 'all', '', 'recent').map(f => f.id)).toEqual(['c', 'd', 'a', 'b']); // 全部不含回收站，同 updatedAt 按 id
    expect(visibleFiles(files, 'doc', '', 'recent').map(f => f.id)).toEqual(['d', 'a', 'b']); // 文档含 PDF
    expect(visibleFiles(files, 'trash', '', 'recent').map(f => f.id)).toEqual(['f', 'e']); // 按删除时间非 updatedAt
    expect(visibleFiles(files, 'all', '甲', 'name').map(f => f.id)).toEqual(['a']);
    expect(visibleFiles(files, 'fav', '', 'size').map(f => f.id)).toEqual(['c']);
    expect(storageUsed(files)).toBe(140); // 含回收站
  });
});

describe('health', () => {
  const today = '2026-12-29';
  it('normalize: field-independent fallback, dup-date first, future/invalid dropped, clamps, heart rules', () => {
    const h = normalizeHealth({ goal: 'x', waterGoal: 260, days: [
      { date: today, steps: 999999, water: -5, sleepMin: 2000, heart: 29 },
      { date: today, steps: 1, water: 1, sleepMin: 1, heart: 60 },
      { date: '2027-01-01', steps: 5, water: 5, sleepMin: 5, heart: 60 },
      { date: '2026-13-40', steps: 5, water: 5, sleepMin: 5, heart: 60 },
      { date: addDaysISO(today, -1), steps: 'a', water: 250.6, sleepMin: 60, heart: 220 },
      'junk', null ] }, today);
    expect(h.goal).toBe(8000); // goal 脏独立回退，不连累 days
    expect(h.waterGoal).toBe(250); // 就近取整到 250 倍数
    expect(h.days).toHaveLength(2);
    expect(h.days[0]).toEqual({ date: today, steps: 100000, water: 0, sleepMin: 1440, heart: 0 }); // 同日取首+clamp+heart 29 回未记录
    expect(h.days[1]).toMatchObject({ steps: 0, water: 251, heart: 220 });
    expect(normalizeHealth(null, today).days[0]!.date).toBe(today); // 整表非对象回种子，种子相对今天
    expect(normalizeHealth({ goal: 12345, waterGoal: 2000, days: 'x' }, today)).toMatchObject({ goal: 12000 }); // days 非数组回种子天、goal 保留取整
  });
  it('ensureToday idempotent, weekStats rolling window avg over recorded, ringPct/fmtSleep bounds', () => {
    const h = defaultHealth(today);
    expect(ensureToday(h, today).steps).toBe(6240); expect(h.days).toHaveLength(7); // 已有今日不补
    const next = ensureToday(h, addDaysISO(today, 1));
    expect(next).toMatchObject({ steps: 0, water: 0, heart: 0 }); expect(h.days).toHaveLength(8);
    const st = weekStats(h, today);
    expect(st.recorded).toBe(7); expect(st.met).toBe(4); expect(st.max).toBe(11840);
    expect(st.avg).toBe(Math.round((6240+9105+7320+11840+5480+8600+10230)/7));
    expect(weekStats({ goal: 8000, waterGoal: 2000, days: [] }, today)).toMatchObject({ avg: 0, met: 0, recorded: 0 });
    expect(ringPct(16000, 8000)).toBe(1); expect(ringPct(100, 0)).toBe(0); expect(ringPct(-5, 8000)).toBe(0);
    expect(fmtSleep(0)).toBe('未记录'); expect(fmtSleep(60)).toBe('1 小时 0 分'); expect(fmtSleep(1440)).toBe('24 小时 0 分');
  });
});

describe('wallet', () => {
  const today = '2026-12-29';
  it('normalize: code tail-only, balance round/clamp, dup first, orphan txn kept, default fallback, caps', () => {
    const w = normalizeWallet({ defaultId: 'nope', cards: [
      { id: 'a', kind: 'transit', title: ' 交通卡 ', code: '6222 0212 3456 4821', balance: 3650.6, expiry: '2025-13-40' },
      { id: 'a', kind: 'member', title: '重复', code: '1111', balance: 1, expiry: '' },
      { id: 'b', kind: 'coupon', title: '券', code: '12', balance: -50, expiry: '2020-01-01' },
      { id: 'c', kind: 'hack', title: '脏类型', code: '9999', balance: 1, expiry: '' },
      { id: 'd', kind: 'ticket', title: '票', code: '7712', balance: 1e12, expiry: '2020-01-01' },
      'junk' ], txns: [
      { id: 't1', cardId: 'ghost', label: '孤儿', amount: -500, at: 10 },
      { id: 't1', cardId: 'a', label: '重复', amount: 100, at: 20 },
      { id: 't2', cardId: 'a', label: '零元', amount: 0, at: 30 },
      { id: 't3', cardId: 'a', label: '充值', amount: 1000.4, at: -1 } ] }, today);
    expect(w.cards.map(c => c.id)).toEqual(['a', 'd']); // code 不足4位/脏 kind 过滤，重复保首
    expect(w.cards[0]).toMatchObject({ title: '交通卡', code: '4821', balance: 3651, expiry: '' }); // 只留尾号、round、非法到期回空
    expect(w.cards[1]).toMatchObject({ balance: 100000000, expiry: '2020-01-01' }); // clamp 上限、过去到期保留
    expect(w.defaultId).toBe('a'); // 指向不存在回落第一张
    expect(w.txns.map(t => t.id)).toEqual(['t1', 't3']); // 孤儿保留、重复保首、零元过滤、按 at 倒序
    expect(w.txns[1]).toMatchObject({ amount: 1000, at: 0 });
    expect(normalizeWallet(null, today).cards).toHaveLength(3); // 整表非对象回种子
    expect(normalizeWallet({ cards: 'x', txns: 'y', defaultId: 1 }, today).txns).toEqual([]);
    const many = normalizeWallet({ cards: Array.from({length: 25}, (_, i) => ({ id: 'c'+i, kind: 'member', title: '卡'+i, code: '000'+i, balance: 0, expiry: '' })),
      txns: Array.from({length: 60}, (_, i) => ({ id: 'x'+i, cardId: 'c0', label: '', amount: 1, at: i })), defaultId: 'c3' }, today);
    expect(many.cards).toHaveLength(20); expect(many.txns).toHaveLength(50);
    expect(many.txns[0]!.id).toBe('x59'); expect(many.defaultId).toBe('c3');
    expect(sortedCards(many)[0]!.id).toBe('c3'); // 默认置顶
  });
  it('expiry boundaries + fmtMoney sign', () => {
    expect(expiryStatus(today, today).status).toBe('today'); // 今天到期=最后一天，非过期
    expect(expiryStatus(addDaysISO(today, 7), today).status).toBe('soon');
    expect(expiryStatus(addDaysISO(today, 8), today).status).toBe('ok');
    expect(expiryStatus(addDaysISO(today, -1), today).status).toBe('expired');
    expect(expiryStatus('', today).status).toBe('none');
    expect(fmtMoney(3650)).toBe('¥36.50'); expect(fmtMoney(-500)).toBe('-¥5.00'); expect(fmtMoney(0)).toBe('¥0.00');
    expect(defaultWallet(today).cards[1]!.expiry).toBe(addDaysISO(today, 5)); // 种子相对今天
  });
});

describe('store', () => {
  it('normalize: whitelist/proto keys, legal old version kept, illegal/future -> catalog, wishlist dedupe', () => {
    const st = normalizeStore({ installed: { 'focus-timer': '2.0.0', 'lofi-radio': '9.9.9', 'plant-care': 'bad', ghost: '1.0.0', '__proto__': '1.0.0', 'qr-tool': 3 },
      wishlist: ['pixel-quest', 'pixel-quest', 'ghost', 42, 'mind-map'] });
    expect(st.installed).toEqual({ 'focus-timer': '2.0.0', 'lofi-radio': '2.0.0', 'plant-care': '1.1.0', 'qr-tool': '4.0.0' }); // 旧版保留=可更新，未来/非法回目录
    expect(st.wishlist).toEqual(['pixel-quest', 'mind-map']);
    expect(updatesList(st).map(a => a.id)).toEqual(['focus-timer']); // 可更新派生不持久化
    expect(normalizeStore(null)).toEqual(defaultStore()); // 整表非对象回种子
    expect(normalizeStore({ installed: 'x', wishlist: 'y' })).toEqual({ installed: {}, wishlist: [] }); // 字段独立回退
    expect(compareVersion('2.0', '2.0.0')).toBe(0); expect(compareVersion('1.10.0', '1.9.9')).toBeGreaterThan(0);
  });
  it('visibleApps: tab set, category only on today, search name/desc trim case-insensitive', () => {
    const st = defaultStore();
    expect(visibleApps(st, 'today', '全部', '')).toHaveLength(12);
    expect(visibleApps(st, 'today', '工具', '').map(a => a.id)).toEqual(['qr-tool', 'unit-convert', 'photo-compress']);
    expect(visibleApps(st, 'installed', '工具', '').map(a => a.id)).toEqual(['focus-timer', 'lofi-radio', 'plant-care']); // 非今日不叠分类
    expect(visibleApps(st, 'updates', '全部', '').map(a => a.id)).toEqual(['focus-timer', 'plant-care']);
    expect(visibleApps(st, 'wishlist', '全部', '').map(a => a.id)).toEqual(['pixel-quest']);
    expect(visibleApps(st, 'today', '全部', ' 番茄 ')).toHaveLength(1); // 搜索简介
    expect(visibleApps(st, 'today', '全部', '不存在的词')).toHaveLength(0);
  });
});

import { normalizeSettings, normalizeCC, normalizeGallery, normalizeNotifs, blipGain, GALLERY_MAX } from '../../lib/state';
describe('round18 state normalize', () => {
  it('settings/cc: non-object whole-table default, dirty field back to its own default, NaN not clamped', () => {
    expect(normalizeSettings('x', false)).toEqual({ theme: 'light', speed: 1, reduced: false, reducedManual: false, sound: true, wallpaper: 'aurora' });
    expect(normalizeSettings([], true).reduced).toBe(true);
    expect(normalizeSettings({ theme: 'neon', speed: 9, sound: 'yes', reduced: true }, false))
      .toEqual({ theme: 'light', speed: 1, reduced: true, reducedManual: true, sound: true, wallpaper: 'aurora' }); // 旧存储迁移保偏好
    const cc = normalizeCC({ wifi: 'yes', bt: 0, flight: false, focus: 1, bright: 9999, vol: -5, flightSaved: { wifi: false, bt: false }, flightOverride: { wifi: true }, rec: true, timer: true });
    expect(cc).toMatchObject({ wifi: true, bt: true, focus: false, bright: 100, vol: 0, flightSaved: null, flightOverride: {}, rec: false, timer: false }); // flight=false 清残留
    expect(normalizeCC({ bright: NaN, vol: Infinity })).toMatchObject({ bright: 72, vol: 46 });
    expect(normalizeCC({ flight: true, flightSaved: { wifi: 'x', bt: false }, flightOverride: { wifi: false, bt: 'y' } }))
      .toMatchObject({ flightSaved: { wifi: true, bt: false }, flightOverride: { wifi: false } });
    expect(normalizeCC(null).wifi).toBe(true);
    // round25 壁纸白名单：合法保留，脏值/旧备份缺字段回极光
    expect(normalizeSettings({ wallpaper: 'dawn' }, false).wallpaper).toBe('dawn');
    expect(normalizeSettings({ wallpaper: '__proto__' }, false).wallpaper).toBe('aurora');
    expect(normalizeSettings({ theme: 'dark' }, false).wallpaper).toBe('aurora');
  });
  it('gallery cap + index lists + meta shape; notifs non-array empty, dup first, hue wrap', () => {
    const g = normalizeGallery({ count: 1e9, shots: 1e9, favs: [0, 0, -1, 9999, 'a'], deleted: 'x', meta: { 0: { zoom: 99, front: 1, mode: 'x' }, 9999: { zoom: 2 }, bad: {} } });
    expect(g.count + g.shots).toBe(GALLERY_MAX); expect(g.favs).toEqual([0]); expect(g.deleted).toEqual([]);
    expect(g.meta[0]).toEqual({ zoom: 4, front: false, mode: '照片' }); expect(g.meta[9999]).toBeUndefined();
    expect(normalizeGallery('x')).toEqual({ count: 12, favs: [1, 4], shots: 0, deleted: [], meta: {} });
    expect(normalizeNotifs('x')).toEqual([]); // 损坏回空不复活种子
    const ns = normalizeNotifs([{ id: 'a', title: 't', body: 'b', hue: 720 }, { id: 'a', title: 'dup', body: 'b' }, { id: 'b', title: 3, body: 'b' }, null]);
    expect(ns).toHaveLength(1); expect(ns[0]).toMatchObject({ id: 'a', hue: 0, icon: '🔔' });
  });
  it('blipGain sqrt mapping, 0 silent', () => {
    expect(blipGain(0)).toBe(0); expect(blipGain(46)).toBeGreaterThan(0.6); expect(blipGain(46)).toBeLessThan(0.75); expect(blipGain(100)).toBe(1);
  });
});

describe('round19 barScale', () => {
  it('clamps 0..1 and tolerates NaN', () => {
    expect(barScale(0)).toBe('scaleX(0)'); expect(barScale(50)).toBe('scaleX(0.5)');
    expect(barScale(150)).toBe('scaleX(1)'); expect(barScale(-5)).toBe('scaleX(0)');
    expect(barScale(NaN)).toBe('scaleX(0)');
  });
});

import { BACKUP_KEYS, buildBackup, serializeBackup, parseBackup, backupUsage, backupFileName, fmtBytes, MAX_IMPORT_BYTES } from '../../lib/backup';
describe('round21 backup', () => {
  it('export whitelist only, no lastRoute; usage utf8 bytes', () => {
    const m = new Map([['phone18:notes', JSON.stringify([{ id: 'n1', title: '中文🎵', body: '', updated: '', updatedAt: 0 }])], ['phone18:lastRoute', '"#/home"'], ['phone18:settings', '{"theme":"dark"}'], ['phone18:weather', '坏{']]);
    const b = buildBackup(k => m.get(k) ?? null, new Date(2026, 11, 29, 9, 5));
    expect(b.app).toBe('phone18-concept-backup'); expect(b.version).toBe(1);
    expect(Object.keys(b.data).sort()).toEqual(['notes', 'settings']); // 损坏块跳过、lastRoute 不导出
    expect(BACKUP_KEYS).toHaveLength(18); expect(BACKUP_KEYS).not.toContain('lastRoute');
    expect(backupFileName(new Date(2026, 11, 29, 9, 5))).toBe('phone18-backup-20261229-0905.json');
    const u = backupUsage(k => m.get(k) ?? null);
    expect(u.blocks).toBe(3); expect(u.bytes).toBeGreaterThan(JSON.stringify([...m.values()]).length); // UTF-8 字节>字符数
    expect(fmtBytes(512)).toBe('512 B'); expect(fmtBytes(2048)).toBe('2.0 KB');
  });
  it('parse strict envelope, unknown/proto keys ignored, depth/size rejected', () => {
    const good = serializeBackup(buildBackup(k => k === 'phone18:notes' ? '[]' : null));
    const r = parseBackup(good); expect(r.ok).toBe(true); if (r.ok) { expect(r.entries).toEqual([['notes', '[]']]); expect(r.ignored).toBe(0); }
    const evil = '{"app":"phone18-concept-backup","version":1,"data":{"notes":[],"__proto__":{"polluted":1},"constructor":{},"unknown":1}}';
    const r2 = parseBackup(evil); expect(r2.ok).toBe(true);
    if (r2.ok) { expect(r2.ignored).toBe(3); expect(r2.entries.map(e => e[0])).toEqual(['notes']); }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup('{"app":"x","version":1,"data":{}}').ok).toBe(false);
    expect(parseBackup('{"app":"phone18-concept-backup","version":0,"data":{"notes":[]}}').ok).toBe(false);
    expect(parseBackup('{"app":"phone18-concept-backup","version":2,"data":{"notes":[]}}').ok).toBe(false);
    expect(parseBackup('{"app":"phone18-concept-backup","version":1,"data":[]}').ok).toBe(false);
    expect(parseBackup('{"app":"phone18-concept-backup","version":1,"data":{"unknown":1}}').ok).toBe(false);
    let deep: unknown = 1; for (let i = 0; i < 60; i++) deep = [deep];
    expect(parseBackup(JSON.stringify({ app: 'phone18-concept-backup', version: 1, data: { notes: deep } })).ok).toBe(false);
    expect(parseBackup('x'.repeat(MAX_IMPORT_BYTES + 1)).ok).toBe(false);
  });
});

import { searchEntries, matchScore, snippetOf, termsOf, type SearchEntry } from '../../lib/search';
describe('global search (round23)', () => {
  const e = (p: Partial<SearchEntry>): SearchEntry => ({ source: '备忘录', kind: 'note', id: 'x', title: '', body: '', sub: '', icon: '', at: 0, order: 0, ...p });
  it('multi-term AND across title+body, title score first, recent tiebreak, caps keep real total', () => {
    expect(termsOf('  南湖  拍照 ')).toEqual(['南湖', '拍照']);
    expect(matchScore(['a', 'b'], 'A title', 'has B')).toBe(0.5);
    expect(matchScore(['a', 'b'], 'A title', 'nope')).toBe(-1);
    const list = [
      e({ id: 'body-old', title: 'x', body: '南湖拍照', at: 1 }),
      e({ id: 'title', title: '南湖拍照', body: '', at: 0 }),
      e({ id: 'body-new', title: 'y', body: '南湖拍照', at: 9 }),
      ...Array.from({ length: 8 }, (_, i) => e({ source: '邮件', kind: 'mail', id: 'm' + i, title: '南湖拍照' + i, at: i })),
    ];
    const r = searchEntries(list, '南湖 拍照', 5, 7);
    expect(r.total).toBe(11); expect(r.shown).toBe(7);
    expect(r.groups[0]!.hits.map(h => h.id)).toEqual(['title', 'body-new', 'body-old']);
    expect(r.groups[1]!.total).toBe(8); expect(r.groups[1]!.hits).toHaveLength(4); // 总上限截断、组总数真实
    expect(searchEntries(list, '   ').total).toBe(0);
  });
  it('snippet only for body hit, around first term', () => {
    expect(snippetOf(['南湖'], '南湖清单', '正文也有南湖')).toBe('');
    const s = snippetOf(['南湖'], '清单', 'a'.repeat(40) + '去南湖拍照' + 'b'.repeat(40));
    expect(s).toContain('去南湖拍照'); expect(s.startsWith('…')).toBe(true); expect(s.length).toBeLessThan(50);
  });
});

import { pickNextEvent, eventWhen } from '../../lib/widgets';
describe('home widgets pickNextEvent (round24)', () => {
  const ev = (id: string, date: string) => ({ id, date, title: id });
  it('today first (insertion order), else nearest future, past/invalid excluded, dirty tolerated', () => {
    const list = [ev('past', '2026-12-28'), ev('future', '2027-01-05'), ev('today-a', '2026-12-29'), ev('today-b', '2026-12-29'), ev('bad', '2026-13-40')];
    expect(pickNextEvent(list, '2026-12-29')?.id).toBe('today-a');
    expect(pickNextEvent(list.filter(e => !e.id.startsWith('today')), '2026-12-29')?.id).toBe('future');
    expect(pickNextEvent([ev('past', '2026-12-01')], '2026-12-29')).toBeNull();
    expect(pickNextEvent(null, '2026-12-29')).toBeNull();
    expect(pickNextEvent(list, 'junk')).toBeNull();
    expect(eventWhen('2026-12-29', '2026-12-29')).toBe('今天');
    expect(eventWhen('2026-12-30', '2026-12-29')).toBe('明天');
    expect(eventWhen('2027-01-05', '2026-12-29')).toBe('1月5日');
    expect(eventWhen('bad', '2026-12-29')).toBe('');
  });
});

import { groupNotifs, notifAppId } from '../../lib/notifs';
describe('round26 notif grouping', () => {
  const n = (id: string, app: string) => ({ id, app, icon: '🔔', hue: 1, title: id, body: '', time: '' });
  it('groups by first occurrence, keeps in-group order, empty app -> 其他', () => {
    const g = groupNotifs([n('a', '信息'), n('b', '日历'), n('c', '信息'), n('d', '  ')]);
    expect(g.map(x => x.app)).toEqual(['信息', '日历', '其他']);
    expect(g[0]!.items.map(x => x.id)).toEqual(['a', 'c']);
    expect(groupNotifs([])).toEqual([]);
  });
  it('app name whitelist match, unknown -> empty', () => {
    expect(notifAppId('信息', APPS)).toBe('messages');
    expect(notifAppId('不存在的应用', APPS)).toBe('');
    expect(notifAppId('__proto__', APPS)).toBe('');
  });
});

import { shortcutAction, isMacPlatform, shortcutLabels } from '../../lib/shortcuts';
describe('round27 shortcuts', () => {
  const ev = (o: object = {}) => ({ key: 'k', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, repeat: false, isComposing: false, ...o });
  const ctx = (o: object = {}) => ({ unlocked: true, hasModal: false, hasOverlay: false, activeIsInput: false, ...o });
  it('ctrl/cmd+K search, +shift+H home, exact modifiers', () => {
    expect(shortcutAction(ev(), ctx())).toBe('search');
    expect(shortcutAction(ev({ ctrlKey: false, metaKey: true, key: 'K' }), ctx())).toBe('search');
    expect(shortcutAction(ev({ key: 'H', shiftKey: true }), ctx())).toBe('home');
    expect(shortcutAction(ev({ key: 'h' }), ctx())).toBeNull(); // 无 shift 不回主屏
    expect(shortcutAction(ev({ shiftKey: true }), ctx())).toBeNull(); // shift+K 不搜
    expect(shortcutAction(ev({ key: 'l', shiftKey: true }), ctx())).toBeNull(); // 砍 L：无锁屏快捷键
    expect(shortcutAction(ev({ altKey: true }), ctx())).toBeNull(); // AltGr 叠加不拦
    expect(shortcutAction(ev({ metaKey: true }), ctx())).toBeNull(); // 双主修饰不拦
    expect(shortcutAction(ev({ ctrlKey: false }), ctx())).toBeNull();
  });
  it('guards: locked/modal/overlay/input/repeat/IME', () => {
    expect(shortcutAction(ev(), ctx({ unlocked: false }))).toBeNull();
    expect(shortcutAction(ev(), ctx({ hasModal: true }))).toBeNull();
    expect(shortcutAction(ev(), ctx({ hasOverlay: true }))).toBeNull();
    expect(shortcutAction(ev(), ctx({ activeIsInput: true }))).toBeNull();
    expect(shortcutAction(ev({ repeat: true }), ctx())).toBeNull();
    expect(shortcutAction(ev({ isComposing: true }), ctx())).toBeNull();
    expect(shortcutAction(ev({ keyCode: 229 }), ctx())).toBeNull();
    expect(isMacPlatform('MacIntel')).toBe(true); expect(isMacPlatform('Win32')).toBe(false);
    expect(shortcutLabels(true).search).toBe('⌘K'); expect(shortcutLabels(false).home).toBe('Ctrl+Shift+H');
  });
});
