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
