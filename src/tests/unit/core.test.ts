import { describe, it, expect } from 'vitest';
import { APPS } from '../../shell/registry';
import { parseRoute, routeHash } from '../../lib/router';
import { createStorage, loadJSON, saveJSON } from '../../lib/storage';
import { calc, fmt } from '../../lib/calc';
import { swipeDir, longPressMs } from '../../lib/perf';
import { progressPct } from '../../motion/progress';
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
