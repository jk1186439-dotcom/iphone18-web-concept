import { test, expect, type Page } from '@playwright/test';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto('#/lock');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
});
test.afterEach(() => { expect(errors, errors.join('\n')).toEqual([]); });

async function unlock(page: Page) {
  await page.getByTestId('unlock').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
}
async function openApp(page: Page, id: string) {
  // ensure home
  if (!(await page.getByTestId('home-screen').isVisible().catch(() => false))) {
    await page.getByTestId('homebar').click();
  }
  const icon = page.getByTestId(`app-${id}`);
  if (!(await icon.isVisible().catch(() => false))) {
    // page 2 apps: swipe left on pages area
    const box = await page.locator('#pages').boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.8, box.y + 120);
      await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.2, box.y + 120, { steps: 8 }); await page.mouse.up();
    }
  }
  await icon.click();
}

test('lock -> unlock -> home with >=16 apps, dock, page swipe', async ({ page }) => {
  await expect(page.getByTestId('lock-clock')).toBeVisible();
  await expect(page.getByTestId('island')).toBeVisible();
  await unlock(page);
  const ids = await page.$$eval('[data-app]', els => [...new Set(els.map(e => (e as HTMLElement).dataset.app))]);
  expect(ids.length).toBeGreaterThanOrEqual(16);
  await expect(page.getByTestId('dock-browser')).toBeVisible();
  const box = await page.locator('#pages').boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + 140);
  await page.mouse.down(); await page.mouse.move(box!.x + box!.width * 0.15, box!.y + 140, { steps: 10 }); await page.mouse.up();
  await expect(page.getByTestId('app-clock')).toBeVisible();
});

test('camera shutter adds gallery photo; gallery viewer zoom/fav', async ({ page }) => {
  await unlock(page); await openApp(page, 'camera');
  await expect(page.getByTestId('app-camera')).toBeVisible();
  await expect(page.getByTestId('shot-count')).toContainText('已拍 0');
  await page.getByTestId('shutter').click();
  await expect(page.getByTestId('shot-count')).toContainText('已拍 1');
  await page.getByTestId('homebar').click(); await openApp(page, 'gallery');
  await expect(page.getByTestId('app-gallery')).toContainText('13 张');
  await page.locator('[data-gal="2"]').click();
  await expect(page.getByTestId('gallery-viewer')).toBeVisible();
  await page.locator('[data-gal-zoom]').click();
  await expect(page.locator('[data-gal-zoom]')).toContainText('1.75x');
  await page.locator('[data-gal-fav]').click();
  await expect(page.locator('[data-gal-fav]')).toContainText('❤️');
  await page.locator('[data-gal-back]').click();
  await page.locator('[data-gal-select]').click();
  await page.locator('[data-gal="0"]').click(); await page.locator('[data-gal="1"]').click();
  await expect(page.getByTestId('gal-sel-count')).toHaveText('2');
});

test('settings themes/speed/reduced persist after reload', async ({ page }) => {
  await unlock(page); await openApp(page, 'settings');
  await page.getByTestId('theme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.appview [data-speed="1.5"]').click();
  await page.locator('.appview [data-set-toggle="reduced"]').click();
  await page.reload();
  await expect(page.getByTestId('app-settings')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveClass(/reduced/);
  await page.getByTestId('theme-glass').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'glass');
  await page.getByTestId('theme-oled').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'oled');
  await page.getByTestId('theme-light').click();
});

test('music play advances, pause stops, next resets', async ({ page }) => {
  await unlock(page); await openApp(page, 'music');
  const pos = () => page.evaluate(() => (window as any).__PHONE_STATE__.music.pos as number);
  const before = await pos();
  await page.getByTestId('play-btn').click();
  await page.waitForTimeout(2300);
  expect(await pos()).toBeGreaterThan(before);
  await page.getByTestId('play-btn').click();
  const p1 = await pos(); await page.waitForTimeout(1200);
  expect(await pos()).toBe(p1);
  await page.locator('[data-track="1"]').click();
  expect(await pos()).toBe(0);
  await expect(page.getByTestId('app-music')).toContainText('玻璃城市');
});

test('weather city switch changes temp; calendar add event', async ({ page }) => {
  await unlock(page); await openApp(page, 'weather');
  await expect(page.locator('[data-temp]')).toHaveText('18');
  await page.locator('[data-city="哈尔滨"]').click();
  await expect(page.locator('[data-temp]')).toHaveText('-6');
  await page.getByTestId('homebar').click(); await openApp(page, 'calendar');
  await page.locator('[data-event-input]').fill('概念机发布会彩排');
  await page.getByTestId('event-add').click();
  await expect(page.getByTestId('app-calendar')).toContainText('概念机发布会彩排');
});

test('calculator ops, divide-by-zero, keyboard', async ({ page }) => {
  await unlock(page); await openApp(page, 'calculator');
  for (const k of ['7', '+', '8', '=']) await page.locator(`[data-calc="${k}"]`).click();
  await expect(page.locator('[data-calc-out]')).toHaveText('15');
  for (const k of ['C', '8', '÷', '0', '=']) await page.locator(`[data-calc="${k}"]`).click();
  await expect(page.locator('[data-calc-out]')).toContainText('除数不能为零');
  await page.keyboard.press('Escape');
  await page.keyboard.press('9'); await page.keyboard.press('*'); await page.keyboard.press('6'); await page.keyboard.press('Enter');
  await expect(page.locator('[data-calc-out]')).toHaveText('54');
});

test('notes create/save/delete/undo', async ({ page }) => {
  await unlock(page); await openApp(page, 'notes');
  await page.getByTestId('note-new').click();
  await page.locator('[data-note-title]').fill('测试备忘');
  await page.locator('[data-note-body]').fill('灵动岛交互记录');
  await page.getByTestId('note-save').click();
  await expect(page.getByTestId('app-notes')).toContainText('测试备忘');
  await page.reload();
  await expect(page.getByTestId('app-notes')).toContainText('测试备忘');
  await page.locator('[data-note]').first().click();
  await page.locator('[data-note-del]').click();
  await expect(page.getByTestId('app-notes')).not.toContainText('测试备忘');
  await page.locator('.toast button').click();
  await expect(page.getByTestId('app-notes')).toContainText('测试备忘');
});

test('browser bookmark/back/tab', async ({ page }) => {
  await unlock(page); await openApp(page, 'browser');
  await page.locator('[data-b-bookmark="concept://design"]').click();
  await expect(page.getByTestId('app-browser')).toContainText('设计实验室');
  await page.locator('[data-b-back]').click();
  await expect(page.getByTestId('app-browser')).toContainText('概念主页');
  await page.locator('[data-b-tab="1"]').click();
  await expect(page.getByTestId('app-browser')).toContainText('标签 2');
});

test('control center toggles+slider; notifications clear; island modes', async ({ page }) => {
  await unlock(page);
  await page.getByRole('button', { name: '打开控制中心' }).click();
  await expect(page.getByTestId('control-center')).toBeVisible();
  await page.getByTestId('cc-wifi').click();
  await expect(page.getByTestId('cc-wifi')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-bright]').fill('40');
  await expect(page.locator('[data-bright-val]')).toHaveText('40%');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '打开通知中心' }).click();
  await expect(page.getByTestId('notification-center')).toBeVisible();
  await page.locator('[data-clear-all]').click();
  await expect(page.getByTestId('notif-empty')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('island').click();
  await expect(page.getByTestId('island-sheet')).toBeVisible();
  await page.locator('[data-island-mode="timer"]').click();
  await expect(page.getByTestId('island')).toContainText('5:00');
  await page.keyboard.press('Escape');
});

test('app switcher close + resume; switch screens 20x', async ({ page }) => {
  await unlock(page); await openApp(page, 'camera');
  await page.locator('[data-open-switcher]').click();
  await expect(page.getByTestId('app-switcher')).toBeVisible();
  await page.locator('[data-close-task="weather"]').click();
  await expect(page.locator('[data-task="weather"]')).toHaveCount(0);
  await page.locator('[data-resume="music"]').click();
  await expect(page.getByTestId('app-music')).toBeVisible();
  for (let i = 0; i < 20; i++) {
    await page.getByTestId('homebar').click();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByTestId('app-settings').click();
    await expect(page.getByTestId('app-settings')).toBeVisible();
  }
});

test('375px mobile no h-scroll; keyboard unlock; reset data', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByTestId('unlock').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('home-screen')).toBeVisible();
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow2).toBeLessThanOrEqual(0);
  await page.getByTestId('app-settings').click();
  await page.getByTestId('reset-data').click();
  await page.locator('[data-confirm-reset]').click();
  await expect(page.locator('.toast')).toContainText('已恢复初始数据');
});

test('round1: torch pressed, sheet focus trap+restore, notif swipe-clear+undo', async ({ page }) => {
  const torch = page.locator('[data-lock-act="torch"]');
  await expect(torch).toHaveAttribute('aria-pressed', 'false');
  await torch.click();
  await expect(page.locator('[data-lock-act="torch"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-lock-act="torch"]')).toHaveClass(/on/);
  await unlock(page);
  const trigger = page.getByRole('button', { name: '打开通知中心' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByTestId('notification-center');
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('aria-modal', 'true');
  // focus moved inside; Tab cycles without escaping
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => !!document.activeElement?.closest('[data-testid="notification-center"]'));
    expect(inside).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  const restored = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  expect(restored).toBe('打开通知中心');
  // swipe-left clear + undo restores original order
  await trigger.click();
  await expect(page.locator('[data-notif]')).toHaveCount(3);
  const firstId = await page.locator('[data-notif]').first().getAttribute('data-notif');
  const box = await page.locator('[data-notif]').first().boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width * 0.8 - 130, box!.y + box!.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('[data-notif]')).toHaveCount(2);
  await page.locator('.toast button').click();
  await expect(page.locator('[data-notif]')).toHaveCount(3);
  expect(await page.locator('[data-notif]').first().getAttribute('data-notif')).toBe(firstId);
  // vertical drag does not clear
  const box2 = await page.locator('[data-notif]').first().boundingBox();
  await page.mouse.move(box2!.x + 60, box2!.y + 10);
  await page.mouse.down();
  await page.mouse.move(box2!.x + 55, box2!.y + 90, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('[data-notif]')).toHaveCount(3);
  await page.keyboard.press('Escape');
});

test('round2 CC: flight save/override/restore, focus summary, rec>timer island, tile state text, slider a11y', async ({ page }) => {
  await unlock(page);
  await page.getByRole('button', { name: '打开控制中心' }).click();
  // tile state text + music is nav not toggle
  await expect(page.getByTestId('cc-wifi')).toContainText('开');
  await expect(page.getByTestId('cc-music-cc')).not.toHaveAttribute('aria-pressed', /.*/);
  await expect(page.getByTestId('cc-music-cc')).toHaveAttribute('aria-label', '打开音乐');
  // flight on: wifi+bt off, merged toast
  await page.getByTestId('cc-flight').click();
  await expect(page.getByTestId('cc-wifi')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('cc-bt')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.toast')).toContainText('飞行模式已打开（Wi-Fi、蓝牙已关闭）');
  // manual override wifi on then off again -> stays off after flight exit; bt restores on
  await page.getByTestId('cc-wifi').click();
  await expect(page.getByTestId('cc-wifi')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('cc-wifi').click();
  await page.getByTestId('cc-flight').click();
  await expect(page.getByTestId('cc-wifi')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('cc-bt')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('cc-wifi').click(); // restore wifi for cleanliness
  // slider label + valuetext
  await expect(page.locator('label[for="cc-vol"]')).toBeVisible();
  await page.locator('[data-vol]').fill('60');
  await expect(page.locator('[data-vol]')).toHaveAttribute('aria-valuetext', '60%');
  // rec > timer priority; closing rec falls back to timer, closing timer -> idle
  await page.getByTestId('cc-timer').click();
  await expect(page.getByTestId('island')).toContainText('5:00');
  await page.getByTestId('cc-rec').click();
  await expect(page.getByTestId('cc-rec')).toContainText('录制中');
  await expect(page.getByTestId('island')).toContainText('录制中');
  await page.getByTestId('cc-timer').click(); // timer off while recording: island stays record
  await expect(page.getByTestId('island')).toContainText('录制中');
  await page.getByTestId('cc-timer').click(); // timer back on under rec
  await page.getByTestId('cc-rec').click(); // rec off -> back to timer, toast duration
  await expect(page.locator('.toast')).toContainText('录制已结束');
  await expect(page.getByTestId('island')).toContainText(/4:5\d|5:00/);
  await page.getByTestId('cc-timer').click();
  // focus: lock summary, notif center banner + full list
  await page.getByTestId('cc-focus').click();
  await page.keyboard.press('Escape');
  await page.locator('[data-go-lock]').click();
  await expect(page.getByTestId('focus-summary')).toContainText('条通知已静默，仍可在通知中心查看');
  await page.getByTestId('focus-summary').click();
  await expect(page.getByTestId('focus-banner')).toBeVisible();
  await expect(page.locator('[data-notif]')).toHaveCount(3);
  await page.keyboard.press('Escape');
});

test('round3: video record state, auto-stop on leave, short discard, shutter debounce', async ({ page }) => {
  await unlock(page); await openApp(page, 'camera');
  // 连点防抖：快速点 3 次只拍 1 张
  await page.getByTestId('shutter').click();
  await page.evaluate(() => { const b = document.querySelector<HTMLButtonElement>('[data-shutter]')!; b.disabled = false; b.click(); b.click(); });
  await expect(page.getByTestId('shot-count')).toContainText('已拍 1');
  await page.waitForTimeout(400);
  // 视频录制：开始 -> 指示+禁用模式切换 -> 1.2s 后停止保存
  await page.locator('[data-cam-mode="视频"]').click();
  await expect(page.getByTestId('shutter')).toHaveAttribute('aria-label', '开始录制');
  await page.getByTestId('shutter').click();
  await expect(page.getByTestId('cam-rec')).toBeVisible();
  await expect(page.getByTestId('shutter')).toHaveAttribute('aria-label', '停止录制');
  await expect(page.locator('[data-cam-mode="照片"]')).toBeDisabled();
  await page.waitForTimeout(1200);
  await page.getByTestId('shutter').click();
  await expect(page.getByTestId('shot-count')).toContainText('已拍 2');
  await expect(page.getByTestId('cam-rec')).toHaveCount(0);
  // 过短丢弃
  await page.getByTestId('shutter').click();
  await page.getByTestId('shutter').click();
  await expect(page.getByTestId('shot-count')).toContainText('已拍 2');
  await expect(page.locator('.toast')).toContainText('录制过短');
  // 离开相机自动停止并保存（无幽灵录制）
  await page.getByTestId('shutter').click();
  await page.waitForTimeout(1100);
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await openApp(page, 'camera');
  await expect(page.getByTestId('cam-rec')).toHaveCount(0);
  await expect(page.getByTestId('shot-count')).toContainText('已拍 3');
});

test('round3: gallery delete/undo, multi-select actions, viewer bounds+keyboard', async ({ page }) => {
  await unlock(page); await openApp(page, 'gallery');
  await expect(page.getByTestId('app-gallery')).toContainText('12 张');
  // 查看器首张 prev 禁用、位置播报、键盘翻页、Esc 返回
  await page.locator('[data-gal="0"]').click();
  await expect(page.getByTestId('gal-pos')).toContainText('第 1 张，共 12 张');
  await expect(page.locator('[data-gal-prev]')).toBeDisabled();
  await expect(page.locator('[data-gal-fav]')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('gal-pos')).toContainText('第 2 张');
  await expect(page.locator('[data-gal-fav]')).toHaveAttribute('aria-pressed', 'true'); // 下标1默认收藏
  // 查看器删当前张 -> 跳下一张；撤销恢复
  await page.locator('[data-gal-del]').click();
  await expect(page.getByTestId('gal-pos')).toContainText('共 11 张');
  await page.locator('.toast button').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('app-gallery')).toContainText('12 张');
  // 多选：0 选中按钮禁用，aria-pressed，删除所选+撤销
  await page.locator('[data-gal-select]').click();
  await expect(page.getByTestId('gal-del-sel')).toBeDisabled();
  await page.locator('[data-gal="0"]').click(); await page.locator('[data-gal="2"]').click();
  await expect(page.locator('[data-gal="0"]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('gal-del-sel').click();
  await expect(page.getByTestId('app-gallery')).toContainText('10 张');
  await page.locator('.toast button').click();
  await expect(page.getByTestId('app-gallery')).toContainText('12 张');
  // 收藏所选
  await page.locator('[data-gal-select]').click();
  await page.locator('[data-gal="3"]').click();
  await page.getByTestId('gal-fav-sel').click();
  await expect(page.getByTestId('app-gallery')).toContainText('收藏 3');
  // deleted 持久化
  await page.locator('[data-gal-select]').click();
  await page.locator('[data-gal="3"]').click();
  await page.getByTestId('gal-del-sel').click();
  await expect(page.getByTestId('app-gallery')).toContainText('11 张');
  await page.reload();
  await expect(page.getByTestId('app-gallery')).toContainText('11 张');
});
