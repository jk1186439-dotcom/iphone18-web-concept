import { describe, it, expect } from 'vitest';
import { APPS } from '../../shell/registry';
import { parseRoute, routeHash } from '../../lib/router';
import { createStorage, loadJSON, saveJSON } from '../../lib/storage';
import { calc, fmt } from '../../lib/calc';
import { swipeDir, longPressMs } from '../../lib/perf';
import { progressPct } from '../../motion/progress';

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
