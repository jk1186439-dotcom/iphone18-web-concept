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

test('round4: home inert/dots/keyboard/drag-follow+jiggle done/Esc', async ({ page }) => {
  await unlock(page);
  // 离页 inert 不可聚焦，页码点可点+aria-current
  await expect(page.locator('[data-page="1"]')).toHaveAttribute('inert', '');
  await expect(page.locator('[data-home-page="0"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('[data-home-page="1"]').click();
  await expect(page.locator('[data-page="0"]')).toHaveAttribute('inert', '');
  await expect(page.locator('[data-home-page="1"]')).toHaveAttribute('aria-current', 'page');
  // 键盘切页；浮层打开时箭头不切页
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-home-page="0"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('[data-open-switcher]').click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-home-page="0"]')).toHaveAttribute('aria-current', 'page');
  // 小拖回弹不切页且不误开 App；大拖切页，抑制 click 后正常点击可开
  const box = await page.locator('#pages').boundingBox();
  await page.mouse.move(box!.x + 200, box!.y + 120); await page.mouse.down();
  await page.mouse.move(box!.x + 170, box!.y + 120, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.locator('[data-home-page="0"]')).toHaveAttribute('aria-current', 'page');
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + 120); await page.mouse.down();
  await page.mouse.move(box!.x + box!.width * 0.2, box!.y + 120, { steps: 10 }); await page.mouse.up();
  await expect(page.locator('[data-home-page="1"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('home-screen')).toBeVisible(); // 拖后 click 被抑制
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(650); // 等切页动画结束再量图标坐标
  // 长按进编辑：完成按钮+编辑态 label+Esc 退出
  const icon = await page.getByTestId('app-camera').boundingBox();
  await page.mouse.move(icon!.x + icon!.width / 2, icon!.y + icon!.height / 2);
  await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  await expect(page.getByTestId('jiggle-done')).toBeVisible();
  await expect(page.getByTestId('app-camera')).toHaveAttribute('aria-label', /编辑模式/);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('jiggle-done')).toHaveCount(0);
  await expect(page.getByTestId('app-camera')).toHaveAttribute('aria-label', '打开相机');
  // 长按后移动超容差不进编辑（拖拽赢）
  await page.mouse.move(icon!.x + icon!.width / 2, icon!.y + icon!.height / 2);
  await page.mouse.down(); await page.mouse.move(icon!.x + 90, icon!.y + icon!.height / 2, { steps: 6 });
  await page.waitForTimeout(600); await page.mouse.up();
  await expect(page.getByTestId('jiggle-done')).toHaveCount(0);
});

test('round4: switcher swipe-close+undo anchor, close current, empty home, recent persist', async ({ page }) => {
  await unlock(page); await openApp(page, 'camera');
  await page.locator('[data-open-switcher]').click();
  await expect(page.getByTestId('app-switcher')).toBeVisible();
  // 上滑跟手关闭 music（非首卡），撤销按锚点恢复原序
  const card = await page.locator('[data-task="music"]').boundingBox();
  await page.mouse.move(card!.x + 60, card!.y + 160); await page.mouse.down();
  await page.mouse.move(card!.x + 60, card!.y + 20, { steps: 8 }); await page.mouse.up();
  await expect(page.locator('[data-task="music"]')).toHaveCount(0);
  await page.locator('.toast button').click();
  const order = await page.$$eval('[data-task]', els => els.map(e => (e as HTMLElement).dataset.task));
  expect(order).toEqual(['camera', 'music', 'settings', 'weather']);
  // 关掉当前所在 App -> Esc 回主屏而非已关 App
  await page.locator('[data-close-task="camera"]').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('home-screen')).toBeVisible();
  // recent 持久化 + 非法 id 过滤/去重
  await page.reload(); // 路由恢复到相机，recent 应已持久化
  await expect(page.getByTestId('app-camera')).toBeVisible();
  await page.locator('[data-open-switcher]').click();
  await expect(page.locator('[data-task="camera"]')).toHaveCount(0);
  await expect(page.locator('[data-task="music"]')).toHaveCount(1);
  await page.evaluate(() => localStorage.setItem('phone18:recent', JSON.stringify(['bogus', 'music', 'music', 'weather'])));
  await page.reload();
  await page.locator('[data-open-switcher]').click();
  const order2 = await page.$$eval('[data-task]', els => els.map(e => (e as HTMLElement).dataset.task));
  expect(order2).toEqual(['music', 'weather']);
  // 全部关闭 -> 空状态回主屏
  await page.locator('[data-close-task="music"]').click();
  await page.locator('[data-close-task="weather"]').click();
  await page.locator('[data-switcher-home]').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.getByTestId('app-switcher')).toHaveCount(0);
});

test('round5: music seek/repeat-off end/shuffle history/queue toggle/island fallback', async ({ page }) => {
  await unlock(page); await openApp(page, 'music');
  const music = () => page.evaluate(() => (window as unknown as { __PHONE_STATE__: { music: { track: number; pos: number; playing: boolean; repeat: string; shuffle: boolean } } }).__PHONE_STATE__.music);
  // 队列当前曲语义 + 点当前曲切换播放
  await expect(page.locator('[data-pick-track="0"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-pick-track="0"]')).toContainText('已暂停');
  // seek（暂停态）提交后 pos 精确，valuetext 更新
  const seek = page.getByTestId('music-seek');
  await seek.evaluate((el: HTMLInputElement) => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  expect((await music()).pos).toBe(100);
  await expect(page.getByTestId('music-seek')).toHaveAttribute('aria-valuetext', '1:40 / 3:34');
  // 上一首 pos>3 重播本首
  await page.locator('[data-track="-1"]').click();
  expect((await music()).pos).toBe(0); expect((await music()).track).toBe(0);
  // 点当前曲播放 -> 岛 music；暂停 -> 岛回落 idle
  await page.locator('[data-pick-track="0"]').click();
  expect((await music()).playing).toBe(true);
  await expect(page.getByTestId('island')).toHaveAttribute('aria-label', /music/);
  await page.getByTestId('play-btn').click();
  expect((await music()).playing).toBe(false);
  await expect(page.getByTestId('island')).toHaveAttribute('aria-label', /idle/);
  // repeat all->one->off，末曲播完停队尾 paused pos=dur
  await page.getByTestId('music-repeat').click(); expect((await music()).repeat).toBe('one');
  await page.getByTestId('music-repeat').click(); expect((await music()).repeat).toBe('off');
  await page.locator('[data-pick-track="2"]').click();
  await page.getByTestId('music-seek').evaluate((el: HTMLInputElement) => { el.value = '242'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(1600);
  const end = await music();
  expect(end.playing).toBe(false); expect(end.pos).toBe(243); expect(end.track).toBe(2);
  // 队尾再播放从头；随机下一首不重复、上一首回历史
  await page.getByTestId('play-btn').click();
  expect((await music()).pos).toBeLessThan(3);
  await page.getByTestId('music-shuffle').click();
  await expect(page.getByTestId('music-shuffle')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-track="1"]').click();
  const shuffled = (await music()).track; expect(shuffled).not.toBe(2);
  await page.locator('[data-track="-1"]').click();
  expect((await music()).track).toBe(2);
});

test('round5: dirty storage healed, no ghost playback, reset dialog a11y + hard reset', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('phone18:music', JSON.stringify({ track: 9, pos: 999, playing: true, repeat: 'bogus', shuffle: 'yes' }));
    localStorage.setItem('phone18:settings', JSON.stringify({ theme: 'bogus', speed: 999, reduced: 'x', sound: 1 }));
    localStorage.setItem('phone18:control-center', JSON.stringify({ wifi: false, bt: false, flight: true, focus: true, torch: true, timer: false, rec: false, bright: 30, vol: 10 }));
  });
  await page.reload();
  const st = await page.evaluate(() => (window as unknown as { __PHONE_STATE__: { music: { track: number; pos: number; playing: boolean; repeat: string; shuffle: boolean }; settings: { theme: string; speed: number } } }).__PHONE_STATE__);
  expect(st.music).toMatchObject({ track: 0, pos: 0, playing: false, repeat: 'all', shuffle: false });
  expect(st.settings.theme).toBe('light'); expect(st.settings.speed).toBe(1);
  await unlock(page); await openApp(page, 'settings');
  // 弹窗：aria-modal、焦点移入取消、Tab trap、Esc 关闭并恢复焦点
  await page.getByTestId('reset-data').click();
  const dlg = page.getByTestId('reset-dialog');
  await expect(dlg).toHaveAttribute('aria-modal', 'true');
  await expect(page.locator('[data-cancel-reset]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-confirm-reset]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-cancel-reset]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('reset-dialog')).toHaveCount(0);
  await expect(page.getByTestId('reset-data')).toBeFocused();
  // 确认重置：回主屏、cc/recent/music 全部恢复默认
  await page.getByTestId('reset-data').click();
  await page.locator('[data-confirm-reset]').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.locator('.toast')).toContainText('已恢复初始数据');
  const after = await page.evaluate(() => ({
    cc: JSON.parse(localStorage.getItem('phone18:control-center')!),
    recent: JSON.parse(localStorage.getItem('phone18:recent')!),
    music: JSON.parse(localStorage.getItem('phone18:music')!),
  }));
  expect(after.cc).toMatchObject({ wifi: true, bt: true, flight: false, focus: false, torch: false, bright: 72 });
  expect(after.recent).toEqual(['camera', 'music', 'settings', 'weather']);
  expect(after.music).toMatchObject({ track: 0, pos: 24, playing: false, repeat: 'all', shuffle: false });
});

test('round6: weather unit/refresh persist, dirty city+events healed, forecast labels', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('phone18:weather', JSON.stringify({ city: '__proto__', unit: 'X', offset: { '嘉兴': 99, '不存在': 1 }, updatedAt: 'bad', refreshCount: -1 }));
    localStorage.setItem('phone18:calendar', JSON.stringify([
      { id: 'ok1', date: '2026-12-29', title: '有效日程' }, { id: 'ok1', date: '2026-12-29', title: '重复id' },
      { id: 'bad1', date: '2025-13-40', title: '非法日期' }, { id: 'bad2', date: '2026-12-29', title: '  ' }, null, 'junk',
    ]));
  });
  await page.reload();
  await expect(page.getByTestId('lock-weather')).toContainText('嘉兴'); // 脏城市回退，锁屏不崩
  await unlock(page); await openApp(page, 'weather');
  await expect(page.locator('[data-temp]')).toHaveText('21'); // offset 99 clamp 到 +3，18+3
  await expect(page.getByTestId('app-weather')).toContainText('今天');
  await expect(page.getByTestId('app-weather')).toContainText('明天');
  await page.getByTestId('wx-unit-F').click();
  await expect(page.locator('[data-temp]')).toHaveText('70'); // 21°C -> 70°F 显示层换算
  await expect(page.getByTestId('wx-unit-F')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('wx-unit-C').click();
  await expect(page.locator('[data-temp]')).toHaveText('21'); // 来回切无漂移
  await page.locator('[data-wx-refresh]').click();
  await expect(page.getByTestId('wx-updated')).toContainText('更新于');
  const st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(Math.abs(st.weather.offset['嘉兴'])).toBeLessThanOrEqual(2);
  expect(st.weather.updatedAt).toBeGreaterThan(0);
  expect(st.events).toHaveLength(1); // 脏条目过滤、重复 id 去重，有效条目保留
  expect(st.events[0].title).toBe('有效日程');
  await page.reload(); // 刷新漂移/更新时间持久化，离开再回来不丢
  await expect(page.getByTestId('wx-updated')).toContainText('更新于');
});

test('round6: calendar today semantics, enter-add focus, delete+undo anchor, XSS escaped', async ({ page }) => {
  await unlock(page); await openApp(page, 'calendar');
  const todayISO = await page.evaluate(() => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  const todayBtn = page.locator(`[data-cal-day="${todayISO}"]`);
  await expect(todayBtn).toHaveAttribute('aria-current', 'date');
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(todayBtn).toHaveAttribute('aria-label', /今天.*1 个日程/);
  await expect(page.getByTestId('cal-month')).toHaveAttribute('aria-live', 'polite');
  // 回车添加 + 焦点留输入框 + XSS 转义
  await page.locator('[data-event-input]').fill('<img src=x onerror=alert(1)>');
  await page.locator('[data-event-input]').press('Enter');
  await expect(page.getByTestId('app-calendar')).toContainText('<img src=x onerror=alert(1)>');
  expect(await page.locator('[data-event-input]').evaluate(e => document.activeElement === e)).toBe(true);
  expect(await page.locator('.appview img').count()).toBe(0);
  // 空标题不创建
  await page.locator('[data-event-input]').press('Enter');
  await expect(page.locator('[data-event-del]')).toHaveCount(2);
  // 删第一条（默认日程）后撤销回原位，再删不被吞
  await page.locator('[data-event-del]').first().click();
  await expect(page.locator('[data-event-del]')).toHaveCount(1);
  expect(await page.locator('[data-event-input]').evaluate(e => document.activeElement === e)).toBe(true); // 焦点不掉 body
  await page.locator('.toast button').click();
  await expect(page.locator('[data-event-del]')).toHaveCount(2);
  const titles = await page.evaluate(() => (window as any).__PHONE_STATE__.events.map((e: any) => e.title));
  expect(titles[0]).toContain('设计评审'); // 锚点恢复保序
  // 切月 aria/标题更新，回到今天
  await page.locator('[data-cal-nav="1"]').click();
  await page.locator('[data-cal-today]').click();
  await expect(page.locator(`[data-cal-day="${todayISO}"]`)).toHaveAttribute('aria-pressed', 'true');
});

test('round7 calculator: keyboard single-dispatch, decimal/error/repeat/history', async ({ page }) => {
  await unlock(page); await openApp(page, 'calculator');
  const out = page.locator('[data-calc-out]');
  const press = async (ks: string[]) => { for (const k of ks) await page.locator(`[data-calc="${k}"]`).click(); };
  await press(['1', '.', '.', '5', '+', '2', '.', '5', '=']);
  await expect(out).toHaveText('4');
  await expect(page.locator('[data-calc-expr]')).toHaveText('1.5 + 2.5 =');
  await press(['C', '2', '+', '3', '=', '=', '=']); // repeat equals
  await expect(out).toHaveText('11');
  await press(['9', '=']); // manual digit clears repeat
  await expect(out).toHaveText('9');
  await press(['C', '8', '÷', '0', '=']);
  await expect(out).toContainText('除数不能为零');
  await press(['±', '%', '⌫', '+']); // error state ignores these, no NaN
  await expect(out).toContainText('除数不能为零');
  await press(['7']); // digit restarts from error
  await expect(out).toHaveText('7');
  // keyboard: force several re-renders (overlay open/close) then one key = one digit
  await page.getByRole('button', { name: '打开控制中心' }).click();
  await expect(page.getByTestId('control-center')).toBeVisible();
  await page.keyboard.press('Escape'); // closes overlay, does not clear calc
  await expect(out).toHaveText('7');
  await page.locator('[data-calc="C"]').click();
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press('1');
  await expect(out).toHaveText('1'); // not 11: no accumulated listeners
  await page.keyboard.press('Escape');
  await expect(out).toHaveText('0');
  // history row refills result and clears repeat; clear+undo
  await press(['6', '×', '7', '=']);
  await expect(out).toHaveText('42');
  await press(['C']);
  await page.locator('[data-calc-hist-row="0"]').click();
  await expect(out).toHaveText('42');
  await press(['=']);
  await expect(out).toHaveText('42');
  await page.locator('[data-calc-clear-hist]').click();
  await expect(page.locator('[data-calc-hist]')).toContainText('暂无记录');
  await page.locator('.toast button').click();
  await expect(page.locator('[data-calc-hist]')).toContainText('6 × 7 = 42');
});

test('round7 notes: draft not persisted, dirty back, search, dirty-data healing', async ({ page }) => {
  await unlock(page); await openApp(page, 'notes');
  await page.getByTestId('note-new').click();
  await expect(page.locator('[data-note-del]')).toHaveCount(0); // draft has no delete
  await page.locator('[data-note-title]').fill('草稿不应落盘');
  await page.locator('[data-note-back]').click();
  await expect(page.getByTestId('app-notes')).not.toContainText('草稿不应落盘');
  await expect(page.locator('.toast')).toContainText('未保存修改已放弃');
  // empty save stays in editor
  await page.getByTestId('note-new').click();
  await page.getByTestId('note-save').click();
  await expect(page.getByTestId('note-editor')).toBeVisible();
  await page.locator('[data-note-body]').fill('只有正文也能存');
  await page.getByTestId('note-save').click();
  await expect(page.getByTestId('app-notes')).toContainText('无标题');
  // search: case-insensitive, count, clear restores focus
  await page.locator('[data-note-search]').fill('不存在的词xyz');
  await expect(page.getByTestId('note-count')).toContainText('找到 0 条');
  await page.locator('[data-note-clear-search]').click();
  await expect(page.locator('[data-note-search]')).toBeFocused();
  await expect(page.getByTestId('note-count')).toContainText('共 3 条');
  // dirty storage: dup ids, bad fields, sentinel id filtered; page does not crash
  await page.evaluate(() => localStorage.setItem('phone18:notes', JSON.stringify([
    { id: 'a', title: '保留一', body: 'x', updatedAt: Date.now() },
    { id: 'a', title: '重复应过滤', body: 'y' },
    { id: 42, title: '坏id', body: 'z' },
    { title: '缺id', body: 'z' },
    { id: 'b', title: 123, body: 'z' },
    null,
  ])));
  await page.reload();
  await expect(page.getByTestId('app-notes')).toContainText('保留一');
  await expect(page.getByTestId('app-notes')).not.toContainText('重复应过滤');
  await expect(page.getByTestId('note-count')).toContainText('共 1 条');
});

test('round7 browser: per-tab history, normalize, endpoints, history jump/clear', async ({ page }) => {
  await unlock(page); await openApp(page, 'browser');
  await expect(page.locator('[data-b-back]')).toBeDisabled();
  await expect(page.locator('[data-b-fwd]')).toBeDisabled();
  await page.locator('[data-b-bookmark="concept://design"]').click();
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://design');
  // tab 2 has its own history (still home)
  await page.locator('[data-b-tab="1"]').click();
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://home');
  await expect(page.locator('[data-b-back]')).toBeDisabled();
  await page.locator('[data-b-url]').fill('Weather');
  await page.locator('[data-b-url]').press('Enter');
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://weather');
  // back to tab 1: still design with back enabled
  await page.locator('[data-b-tab="0"]').click();
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://design');
  await expect(page.locator('[data-b-back]')).toBeEnabled();
  // rejected scheme: toast + address restored, no history push
  const histLen = () => page.evaluate(() => (window as any).__PHONE_STATE__.browser.tabs[0].hist.length as number);
  const before = await histLen();
  await page.locator('[data-b-url]').fill('javascript:alert(1)');
  await page.locator('[data-b-go]').click();
  await expect(page.locator('.toast')).toContainText('不请求外部网络');
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://design');
  expect(await histLen()).toBe(before);
  // same page dedupe (case-insensitive bare word)
  await page.locator('[data-b-url]').fill('DESIGN');
  await page.locator('[data-b-go]').click();
  await expect(page.locator('.toast')).toContainText('已在当前页');
  expect(await histLen()).toBe(before);
  // history row jump keeps forward history; clear + undo
  await page.locator('[data-b-hist="0"]').click();
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://home');
  await expect(page.locator('[data-b-fwd]')).toBeEnabled();
  await expect(page.locator('[data-b-hist="0"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('[data-b-clear-hist]').click();
  await expect(page.locator('[data-b-hist]')).toHaveCount(1);
  await page.locator('.toast button').click();
  await expect(page.locator('[data-b-hist]')).toHaveCount(2);
  await expect(page.locator('[data-b-url]')).toHaveValue('concept://home');
});

test('round8 island live region + unified mode request + anchors', async ({ page }) => {
  await unlock(page);
  const island = page.getByTestId('island');
  await expect(island).not.toHaveAttribute('aria-live', /.*/);
  await island.click();
  await page.locator('[data-island-mode="timer"]').click();
  await expect(island).toContainText(/5:00|4:59/);
  await expect(page.getByTestId('island-live')).toContainText('计时器');
  const live1 = await page.getByTestId('island-live').textContent();
  await page.waitForTimeout(2200); // 秒数变化不重播
  expect(await page.getByTestId('island-live').textContent()).toBe(live1);
  await expect(island).toContainText(/4:5\d/); // 锚点推导倒计时
  // 切到录制：计时停止，岛显示录制；再切导航：录制停止并播报
  await page.locator('[data-island-mode="record"]').click();
  await expect(island).toContainText('录制中');
  await page.locator('[data-island-mode="nav"]').click();
  await expect(island).toContainText('导航未开始'); // round12：无路线占位，不再写死假文案
  await expect(page.getByTestId('island-live')).toContainText('录制已停止');
  await page.keyboard.press('Escape');
  // live region 节点跨 render 不重建
  const same = await page.evaluate(() => { const el = document.querySelector('[data-testid=island-live]'); (window as any).__liveEl = el; return Boolean(el); });
  expect(same).toBe(true);
  await page.getByTestId('homebar').click();
  expect(await page.evaluate(() => document.querySelector('[data-testid=island-live]') === (window as any).__liveEl)).toBe(true);
});

test('round8 reduced-motion follows system until manual override', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/reduced/);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('html')).not.toHaveClass(/reduced/); // 非手动：跟随系统变化
  // 手动开启后系统变化不再覆盖
  await unlock(page);
  await page.locator('.panel [data-set-toggle="reduced"]').click();
  await expect(page.locator('html')).toHaveClass(/reduced/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('html')).toHaveClass(/reduced/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/reduced/); // manual 持久化
});

test('round9 messages: unread badge, send+reply, esc, delete undo, dirty healing', async ({ page }) => {
  await unlock(page);
  await expect(page.getByTestId('messages-badge')).toHaveText('1'); // 角标=信息未读，非通知总数(3)
  await page.getByTestId('dock-messages').click();
  await expect(page.getByTestId('msg-summary')).toContainText('1 条未读');
  await page.locator('[data-msg-thread="t-xiaolin"]').click();
  await expect(page.getByTestId('msg-thread-view')).toBeVisible();
  await expect(page.locator('[data-msg-log]')).toHaveAttribute('aria-live', 'polite'); // 初始 off 后置 polite
  const input = page.locator('[data-msg-input]');
  await expect(page.getByTestId('msg-send')).toBeDisabled();
  await input.fill('  你好 <b>x</b>  ');
  await input.press('Enter');
  await expect(page.locator('.bubble.me').last()).toContainText('你好 <b>x</b>'); // 转义为文本
  await expect(page.locator('.bubble b')).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(page.locator('.bubble.them').last()).toContainText('收到', { timeout: 4000 }); // 模拟回复，正看不计未读
  await page.keyboard.press('Escape'); // 输入框聚焦也回列表
  await expect(page.getByTestId('app-messages')).toBeVisible();
  await expect(page.getByTestId('msg-summary')).toContainText('没有未读');
  // 在别的会话时回复到达 -> 未读+1
  await page.locator('[data-msg-thread="t-azhe"]').click();
  await page.locator('[data-msg-input]').fill('在吗');
  await page.getByTestId('msg-send').click();
  await page.locator('[data-msg-back]').click(); // 回复到达前离开
  await expect(page.getByTestId('unread-t-azhe')).toHaveText('1', { timeout: 4000 });
  // 删会话 + 撤销保序
  await page.locator('[data-msg-del="t-design"]').click();
  await expect(page.locator('[data-msg-thread="t-design"]')).toHaveCount(0);
  await page.locator('.toast button').click();
  await expect(page.locator('[data-msg-thread="t-design"]')).toBeVisible();
  // 脏数据自愈：重复 id/负未读/脏消息过滤，合法保留
  await page.evaluate(() => localStorage.setItem('phone18:messages', JSON.stringify([
    { id: 'a', name: '甲', hue: 10, unread: -5, msgs: [{ id: 'x', from: 'them', text: 'hi', at: 1 }, { id: 'x', from: 'me', text: 'dup', at: 2 }, { bad: 1 }] },
    { id: 'a', name: '重复', unread: 9, msgs: [] }, { name: '无id', msgs: [] }, 'junk',
  ])));
  await page.reload();
  await expect(page.getByTestId('app-messages')).toBeVisible();
  await expect(page.locator('[data-msg-thread]')).toHaveCount(1);
  await expect(page.getByTestId('msg-summary')).toContainText('没有未读');
});

test('round9 phone: keypad/keyboard, call island+duration, end+recent, flight refuse', async ({ page }) => {
  await unlock(page);
  await page.getByTestId('dock-phone').click();
  await expect(page.getByTestId('app-phone')).toBeVisible();
  await expect(page.getByTestId('dial-call')).toBeDisabled(); // 空号禁用
  await page.locator('[data-dial="1"]').click();
  await page.locator('[data-dial="3"]').click();
  await page.keyboard.press('9'); // 键盘分发
  await expect(page.locator('[data-dial-num]')).toContainText('139');
  await page.locator('[data-dial-back]').click();
  await expect(page.locator('[data-dial-num]')).toContainText('13');
  await page.getByTestId('dial-call').click();
  await expect(page.getByTestId('call-number')).toHaveText('13');
  await expect(page.getByTestId('island')).toContainText('通话');
  await expect(page.getByTestId('call-time')).toHaveText('0:01', { timeout: 4000 }); // tick 节点更新
  await page.getByTestId('end-call').click();
  await expect(page.locator('[data-call-fill="13"]')).toBeVisible(); // 最近通话记录
  await expect(page.getByTestId('island')).not.toContainText('通话');
  // 点最近通话填回 + 清空撤销
  await page.locator('[data-call-fill="13"]').click();
  await expect(page.locator('[data-dial-num]')).toContainText('13');
  await page.locator('[data-calls-clear]').click();
  await expect(page.locator('[data-call-fill]')).toHaveCount(0);
  await page.locator('.toast button').click();
  await expect(page.locator('[data-call-fill="13"]')).toBeVisible();
  // 飞行模式拒新拨
  await page.getByTestId('homebar').click();
  await page.locator('[data-zone="control"]').click();
  await page.getByTestId('cc-flight').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('dock-phone').click();
  await expect(page.getByTestId('flight-hint')).toBeVisible();
  await page.getByTestId('dial-call').click();
  await expect(page.getByTestId('call-number')).toHaveCount(0); // 未进入通话
  await expect(page.locator('.toast')).toContainText('飞行模式');
});

test('round10 clock: world clock, timer preset/pause/resume/cancel, stopwatch lap', async ({ page }) => {
  await unlock(page); await page.locator('[data-home-page="1"]').click(); await page.getByTestId('app-clock').click();
  await expect(page.getByTestId('app-clock')).toBeVisible();
  await expect(page.locator('[data-world-clock]')).toHaveCount(5);
  await expect(page.locator('[data-world-clock="Asia/Shanghai"]')).toHaveText(/\d{2}:\d{2}:\d{2}/);
  await page.locator('[data-timer-preset="60"]').click();
  await expect(page.getByTestId('timer-status')).toHaveText('计时中');
  await expect(page.getByTestId('island-timer')).toHaveText(/^(0:5\d|1:00)$/);
  await page.getByTestId('timer-pause').click();
  await expect(page.getByTestId('timer-status')).toHaveText('已暂停');
  await expect(page.getByTestId('island-timer')).toContainText('已暂停');
  const paused = await page.getByTestId('timer-remain').textContent();
  await page.waitForTimeout(1300);
  await expect(page.getByTestId('timer-remain')).toHaveText(paused!); // 暂停剩余固化不流逝
  await page.getByTestId('timer-resume').click();
  await expect(page.getByTestId('timer-status')).toHaveText('计时中');
  await page.locator('[data-timer-preset="300"]').click(); // 运行中替换
  await expect(page.getByTestId('timer-remain')).toHaveText(/^(4:5\d|5:00)$/);
  await page.getByTestId('timer-cancel').click();
  await expect(page.getByTestId('timer-status')).toHaveText('未运行');
  await expect(page.getByTestId('island-timer')).toHaveCount(0);
  // 秒表
  await page.getByTestId('sw-start').click();
  await page.waitForTimeout(650);
  await page.getByTestId('sw-lap').click();
  await expect(page.getByTestId('sw-laps')).toContainText('计次 1');
  await page.getByTestId('sw-pause').click();
  const swPaused = await page.getByTestId('sw-time').textContent();
  await page.waitForTimeout(450);
  await expect(page.getByTestId('sw-time')).toHaveText(swPaused!);
  await page.getByTestId('sw-reset').click();
  await expect(page.getByTestId('sw-time')).toHaveText('0:00.0');
  await page.reload(); // 秒表/计时不跨会话幽灵恢复
  await expect(page.getByTestId('app-clock')).toBeVisible();
  await expect(page.getByTestId('timer-status')).toHaveText('未运行');
  await expect(page.getByTestId('sw-time')).toHaveText('0:00.0');
});

test('round10 alarms: add/toggle/delete-undo, dirty healing, past alarm not fired', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:alarms', JSON.stringify([
    { id: 'x1', time: '25:00', label: '坏时间', enabled: true },
    { id: 'x2', time: '08:00', label: '<b>晨练</b>', enabled: true, lastFired: 'bad' },
    { id: 'x2', time: '09:00', label: '重复id', enabled: true },
    'junk',
  ])));
  await page.reload(); await unlock(page); await page.locator('[data-home-page="1"]').click(); await page.getByTestId('app-clock').click();
  await expect(page.getByTestId('alarm-summary')).toContainText('1 个已开启'); // 脏条目过滤、重复保首
  await expect(page.locator('[data-alarm-toggle]')).toHaveCount(1);
  await expect(page.getByTestId('app-clock')).not.toContainText('坏时间');
  // 添加已过时间闹钟：标记今日已处理，不立即触发
  await page.locator('[data-alarm-time]').fill('00:01');
  await page.locator('[data-alarm-label]').fill('过去闹钟');
  await page.getByTestId('alarm-add').click();
  await expect(page.locator('[data-alarm-toggle]')).toHaveCount(2);
  await page.waitForTimeout(1300);
  await expect(page.locator('.toast')).not.toContainText('⏰');
  // 开关 + 删除撤销
  const tog = page.locator('[data-alarm-toggle]').first();
  await tog.click();
  await expect(page.locator('[data-alarm-toggle]').first()).toHaveAttribute('aria-checked', 'false');
  await page.locator('[data-alarm-del]').first().click();
  await expect(page.locator('[data-alarm-toggle]')).toHaveCount(1);
  await page.locator('.toast button').click();
  await expect(page.locator('[data-alarm-toggle]')).toHaveCount(2);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:alarms')!));
  expect(stored).toHaveLength(2);
  expect(stored.every((a: { lastFired: string }) => typeof a.lastFired === 'string')).toBe(true);
});

test('round11 mail: badge/read/star/archive-undo/search tabs, compose validation', async ({ page }) => {
  await unlock(page);
  await expect(page.getByTestId('dock-mail')).toHaveAttribute('aria-label', /2 封未读/);
  await page.getByTestId('dock-mail').click();
  await expect(page.getByTestId('app-mail')).toBeVisible();
  await expect(page.getByTestId('mail-summary')).toContainText('2 封未读');
  await expect(page.locator('[data-mail-tab="inbox"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-mail-open]')).toHaveCount(3);
  // 搜索仅当前页签、匹配原始文本、不丢焦点
  await page.locator('[data-mail-search]').fill('南湖');
  await expect(page.getByTestId('mail-count')).toContainText('找到 1 封');
  await expect(page.locator('[data-mail-search]')).toBeFocused();
  await page.locator('[data-mail-search]').fill('不存在xyz');
  await expect(page.getByTestId('mail-empty')).toBeVisible();
  await page.locator('[data-mail-clear-search]').click();
  await expect(page.locator('[data-mail-open]')).toHaveCount(3);
  // 打开标已读 + 标未读留在详情 + Esc 回列表焦点回行
  await page.locator('[data-mail-open="mail1"]').click();
  await expect(page.getByTestId('mail-detail')).toContainText('新交互评审纪要');
  await page.getByTestId('mail-toggle-read').click();
  await expect(page.getByTestId('mail-detail')).toContainText('未读');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-mail-open="mail1"]')).toBeFocused();
  await expect(page.getByTestId('mail-summary')).toContainText('2 封未读');
  // 归档 + 撤销恢复原位置/read 状态
  await page.locator('[data-mail-open="mail1"]').click(); // 再次打开标已读
  await page.getByTestId('mail-archive').click();
  await expect(page.locator('[data-mail-open]')).toHaveCount(2);
  await page.locator('.toast button').click({ force: true }); // toast 入场动画在负载下不稳定，强制点击撤销
  await expect(page.locator('[data-mail-open]')).toHaveCount(3);
  await expect(page.getByTestId('mail-summary')).toContainText('1 封未读'); // mail2 仍未读，mail1 已读未被撤销改回
  // 星标页签（mail2 已星标）+ 键盘切页签
  await page.locator('[data-mail-tab="inbox"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-mail-tab="starred"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-mail-open]')).toHaveCount(1);
  // 写邮件校验：坏邮箱拒绝，合法发送进已发送，空主题显示无主题
  await page.getByTestId('mail-new').click();
  await page.locator('[data-mail-to]').fill('a@.');
  await page.getByTestId('mail-send').click();
  await expect(page.locator('.toast')).toContainText('格式不正确');
  await page.locator('[data-mail-to]').fill('friend@example.com');
  await page.locator('[data-mail-body]').fill('你好 <b>世界</b>');
  await page.getByTestId('mail-send').click();
  await expect(page.locator('[data-mail-tab="sent"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('app-mail')).toContainText('（无主题）');
  await page.locator('[data-mail-open]').first().click();
  await expect(page.getByTestId('mail-detail')).toContainText('<b>世界</b>'); // 转义不执行
});

test('round11 mail outbox: flight queue, CC flush, reload reconcile, dirty healing', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('phone18:mail', JSON.stringify([
      { id: 'o1', from: '我 → a@b.co', subject: '排队信', body: 'x', at: Date.now(), read: true, starred: false, folder: 'outbox' },
      { id: 'o1', from: '重复', subject: 'dup', body: '', at: 1, read: false, starred: false, folder: 'inbox' },
      { id: 'bad', from: '坏', subject: 's', body: '', at: -5, read: 'yes', starred: 1, folder: 'trash' },
      'junk',
      { id: 'i1', from: '<img src=x onerror=alert(1)>', subject: '含 < 符号', body: '正文', at: Date.now() - 1000, read: false, starred: false, folder: 'inbox' },
    ]));
  });
  await page.reload(); await unlock(page); // 飞行关：载入 reconcile outbox→sent，脏条目过滤
  await page.getByTestId('dock-mail').click();
  await expect(page.locator('[data-mail-open]')).toHaveCount(1); // 仅 i1 在收件箱
  await expect(page.getByTestId('app-mail')).toContainText('含 < 符号');
  await page.locator('[data-mail-tab="sent"]').click();
  await expect(page.getByTestId('app-mail')).toContainText('排队信');
  await expect(page.getByTestId('app-mail')).not.toContainText('已排队');
  // 开飞行 → 写信发送进 outbox → 关飞行 flush
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.waitForTimeout(300);
  await page.locator('[data-zone="control"]').click();
  await page.getByTestId('cc-flight').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('dock-mail').click();
  await page.getByTestId('mail-new').click();
  await expect(page.getByTestId('mail-flight-hint')).toBeVisible();
  await page.locator('[data-mail-to]').fill('b@c.co');
  await page.locator('[data-mail-subject]').fill('飞行中发出');
  await page.getByTestId('mail-send').click();
  await expect(page.locator('.toast')).toContainText('已排队');
  await expect(page.getByTestId('app-mail')).toContainText('已排队');
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.waitForTimeout(300);
  await page.locator('[data-zone="control"]').click();
  await page.getByTestId('cc-flight').click();
  await expect(page.locator('.toast')).toContainText('1 封排队邮件已发送');
  await page.keyboard.press('Escape');
  await page.getByTestId('dock-mail').click();
  await page.locator('[data-mail-tab="sent"]').click();
  await expect(page.getByTestId('app-mail')).toContainText('飞行中发出');
  await expect(page.getByTestId('app-mail')).not.toContainText('已排队');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:mail')!));
  expect(stored.every((m: { folder: string }) => m.folder !== 'outbox')).toBe(true);
});

test('round12 maps: search/category/fav, mode ETA, nav island + leave-app + arrival', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-maps').click();
  await expect(page.getByTestId('app-maps')).toBeVisible();
  await expect(page.locator('.mappin')).toHaveCount(6);
  await expect(page.getByTestId('pin-park')).toHaveAttribute('aria-label', /湖边公园，450 米/);
  // 搜索局部更新+计数；Esc 清词保焦点
  await page.getByTestId('map-search').fill('咖啡');
  await expect(page.getByTestId('map-count')).toContainText('找到 1 个地点');
  await expect(page.locator('[data-map-list] [data-map-place]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('map-search')).toHaveValue('');
  await expect(page.getByTestId('map-search')).toBeFocused();
  await page.getByTestId('map-search').fill('zzz');
  await expect(page.getByTestId('map-empty')).toBeVisible();
  await page.locator('[data-map-clear-search]').click();
  await expect(page.locator('[data-map-list] [data-map-place]')).toHaveCount(6);
  // 分类+收藏
  await page.locator('[data-map-cat="文化"]').click();
  await expect(page.locator('[data-map-list] [data-map-place]')).toHaveCount(2);
  await page.locator('[data-map-fav="library"]').click();
  await expect(page.locator('[data-map-fav="library"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-map-cat="收藏"]').click();
  await expect(page.locator('[data-map-list] [data-map-place]')).toHaveCount(1);
  await page.locator('[data-map-cat="全部"]').click();
  // 选地点+方式 ETA
  await page.getByTestId('pin-cafe').click();
  await expect(page.getByTestId('map-detail')).toContainText('街角咖啡');
  await expect(page.getByTestId('map-eta')).toContainText('步行约 9 分钟');
  await page.locator('[data-map-mode="drive"]').click();
  await expect(page.getByTestId('map-eta')).toContainText('驾车约 2 分钟');
  await expect(page.getByTestId('map-steps')).toContainText('到达街角咖啡');
  // 开始导航：岛真实文案、最近写入、离开 App 继续、到达自动结束
  await page.getByTestId('map-start').click();
  await expect(page.getByTestId('nav-card')).toBeVisible();
  await expect(page.getByTestId('island-nav')).toContainText('剩');
  await expect(page.getByTestId('map-recents')).toContainText('街角咖啡');
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.getByTestId('island-nav')).toContainText('剩'); // 后台继续
  await expect(page.locator('.toast')).toContainText('已到达街角咖啡', { timeout: 9000 });
  await expect(page.getByTestId('island-nav')).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:maps')!));
  expect(stored.favs).toEqual(['library']); expect(stored.recents).toEqual(['cafe']);
});

test('round12 maps: dirty healing, nav placeholder, Esc ends nav, flight offline usable', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:maps', JSON.stringify({ favs: ['park', '__proto__', 'park', 123, 'nope'], recents: 'junk' })));
  await page.reload(); await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-maps').click();
  await expect(page.locator('[data-map-fav="park"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('map-recents')).toHaveCount(0); // recents 脏不连累 favs
  // 无路线滑入 nav 占位态，不造假路线
  await page.getByTestId('island').click();
  await page.locator('[data-island-mode="nav"]').click();
  await expect(page.getByTestId('island-nav')).toContainText('导航未开始');
  await page.keyboard.press('Escape'); // 关浮层
  // 开始慢速导航后 Esc 结束（焦点不在搜索框）
  await page.getByTestId('pin-station').click();
  await page.getByTestId('map-start').click();
  await expect(page.getByTestId('nav-card')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.toast')).toContainText('导航已结束');
  await expect(page.getByTestId('nav-card')).toHaveCount(0);
  // 刷新不恢复导航（防幽灵）
  await page.getByTestId('map-start').click();
  await expect(page.getByTestId('nav-card')).toBeVisible();
  await page.reload(); // 路由恢复回地图页，导航不恢复
  await expect(page.getByTestId('app-maps')).toBeVisible();
  await expect(page.getByTestId('island-nav')).toHaveCount(0);
  await expect(page.getByTestId('nav-card')).toHaveCount(0);
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  // 飞行模式离线可用
  await page.locator('[data-zone="control"]').click();
  await page.getByTestId('cc-flight').click();
  await page.keyboard.press('Escape');
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-maps').click();
  await expect(page.getByTestId('map-summary')).toContainText('离线数据可用');
  await page.getByTestId('map-start').click();
  await expect(page.getByTestId('nav-card')).toBeVisible();
  await page.getByTestId('end-nav').click();
  await expect(page.getByTestId('nav-card')).toHaveCount(0);
});

test('round13 files: category/search/sort, edit-save size, rename conflict, duplicate, delete-undo, trash restore/purge', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-files').click();
  await expect(page.getByTestId('app-files')).toBeVisible();
  await expect(page.getByTestId('file-count')).toContainText('共 7 个文件'); // 全部不含回收站种子
  await expect(page.getByTestId('file-storage')).toContainText('含最近删除');
  // 分类：文档含 PDF；收藏；最近删除
  await page.locator('[data-file-cat="doc"]').click();
  await expect(page.getByTestId('file-count')).toContainText('共 3 个文件');
  await page.locator('[data-file-cat="fav"]').click();
  await expect(page.getByTestId('file-count')).toContainText('共 2 个文件');
  await page.locator('[data-file-cat="all"]').click();
  // 搜索仅当前分类 + Esc 清词
  await page.locator('[data-file-search]').fill('湖边');
  await expect(page.getByTestId('file-count')).toContainText('找到 1 个文件');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('file-count')).toContainText('共 7 个文件');
  await expect(page.locator('[data-file-search]')).toBeFocused();
  // 大小排序：素材包最大置顶
  await page.locator('[data-file-sort="size"]').click();
  await expect(page.locator('[data-file]').first()).toContainText('素材包.zip');
  await page.locator('[data-file-sort="recent"]').click();
  // 星标切换
  await page.locator('[data-file-fav="f-list"]').click();
  await expect(page.locator('[data-file-fav="f-list"]')).toHaveAttribute('aria-pressed', 'true');
  // 详情编辑保存：size 按 UTF-8 字节（中文 3 字节/字）
  await page.locator('[data-file="f-list"]').click();
  await expect(page.getByTestId('file-detail')).toBeVisible();
  await page.locator('[data-file-content]').fill('中文测试');
  await page.getByTestId('file-save').click();
  await expect(page.locator('.toast')).toContainText('文件已保存');
  await expect(page.getByTestId('file-meta')).toContainText('12 B');
  // 重命名冲突自动 (2)（含回收站判定：旧草稿在回收站）
  await page.locator('[data-file-name]').fill('旧草稿.txt');
  await page.getByTestId('file-save').click();
  await expect(page.locator('.toast')).toContainText('重名自动改名为 旧草稿 (2).txt');
  await expect(page.locator('[data-file-name]')).toHaveValue('旧草稿 (2).txt');
  // 非法文件名拒绝
  await page.locator('[data-file-name]').fill('a/b.txt');
  await page.getByTestId('file-save').click();
  await expect(page.locator('.toast')).toContainText('文件名不合法');
  await page.locator('[data-file-name]').fill('旧草稿 (2).txt');
  // 复制一份进副本详情
  await page.getByTestId('file-dup').click();
  await expect(page.locator('.toast')).toContainText('已复制为 旧草稿 (2) (2).txt');
  await page.locator('[data-file-back]').click();
  await expect(page.getByTestId('file-count')).toContainText('共 8 个文件');
  // 新建文本文件直进详情、焦点落正文
  await page.getByTestId('file-new').click();
  await expect(page.getByTestId('file-detail')).toBeVisible();
  await expect(page.locator('[data-file-name]')).toHaveValue('未命名.txt');
  await expect(page.locator('[data-file-content]')).toBeFocused();
  await page.locator('[data-file-content]').fill('新内容');
  await page.keyboard.press('Escape'); // 编辑草稿放弃，仍在详情
  await expect(page.locator('.toast')).toContainText('未保存修改已丢弃');
  await expect(page.locator('[data-file-content]')).toHaveValue('');
  await page.keyboard.press('Escape'); // 详情回列表
  await expect(page.getByTestId('app-files')).toBeVisible();
  // 删除进回收站 + 撤销恢复
  await page.locator('[data-file-del="f-song"]').click();
  await expect(page.locator('.toast')).toContainText('已移到最近删除');
  await expect(page.getByTestId('file-count')).toContainText('共 8 个文件');
  await page.locator('.toast button').click({ force: true });
  await expect(page.getByTestId('file-count')).toContainText('共 9 个文件');
  // 回收站恢复种子旧草稿、彻底删除+撤销
  await page.locator('[data-file-cat="trash"]').click();
  await expect(page.getByTestId('file-count')).toContainText('共 1 个文件');
  await page.locator('[data-file-purge="f-old"]').click();
  await expect(page.getByTestId('file-empty')).toBeVisible();
  await page.locator('.toast button').click({ force: true });
  await expect(page.getByTestId('file-count')).toContainText('共 1 个文件');
  await page.locator('[data-file-restore="f-old"]').click();
  await expect(page.locator('.toast')).toContainText('已恢复');
  await expect(page.getByTestId('file-empty')).toBeVisible();
  // 持久化：刷新后仍在文件页、计数一致
  await page.reload();
  await expect(page.getByTestId('app-files')).toBeVisible();
  await page.locator('[data-file-cat="all"]').click();
  await expect(page.getByTestId('file-count')).toContainText('共 10 个文件');
});

test('round13 files: dirty healing, quota reject, empty-trash undo', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:files', JSON.stringify([
    { id: 'x1', name: '笔记.txt', kind: 'doc', size: 99999, updatedAt: 1000, fav: 'yes', trashed: false, content: '中文' },
    { id: 'x1', name: '重复id.txt', kind: 'doc', content: 'dup' },
    { id: 'x2', name: '笔记.txt', kind: 'img', size: -5, updatedAt: 'junk', fav: true, trashed: false },
    { id: 'x3', name: '坏类型.exe', kind: 'exe', size: 10 },
    { id: 'x4', name: '', kind: 'doc', content: 'noname' },
    { id: 'x5', name: '大文件.zip', kind: 'zip', size: 300 * 1024 * 1024, updatedAt: 2000, trashed: true, trashedAt: 3000 },
    'junk',
  ])));
  await page.reload(); await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-files').click();
  await expect(page.getByTestId('file-count')).toContainText('共 2 个文件'); // 脏条目过滤、重复 id 保首
  await expect(page.locator('[data-file="x1"]')).toContainText('6 B'); // doc size 按 content 重算，不信脏 size
  await expect(page.locator('[data-file="x2"]')).toContainText('笔记 (2).txt'); // 重名载入消歧
  await expect(page.getByTestId('file-storage')).toContainText('256 MB'); // 存储含回收站、进度 clamp
  // 配额满：新建拒绝不静默
  await page.getByTestId('file-new').click();
  await expect(page.locator('.toast')).toContainText('存储空间不足');
  await expect(page.getByTestId('file-detail')).toHaveCount(0);
  // 清空回收站释放 + 撤销整批恢复
  await page.locator('[data-file-cat="trash"]').click();
  await expect(page.getByTestId('file-count')).toContainText('共 1 个文件');
  await page.getByTestId('file-empty-trash').click();
  await expect(page.locator('.toast')).toContainText('最近删除已清空');
  await expect(page.getByTestId('file-empty')).toBeVisible();
  await page.locator('.toast button').click({ force: true });
  await expect(page.getByTestId('file-count')).toContainText('共 1 个文件');
  await page.getByTestId('file-empty-trash').click();
  await expect(page.getByTestId('file-empty')).toBeVisible();
  // 自愈写回
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:files') || '[]'));
  expect(stored.map((f: { id: string }) => f.id)).toEqual(['x1', 'x2']);
  expect(stored[0].size).toBe(6);
  expect(stored[0].fav).toBe(false); // 非严格布尔回 false
});

test('round14 health: ring/water-undo/sleep/heart validation/goals/week chart', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-health').click();
  await expect(page.getByTestId('app-health')).toBeVisible();
  await expect(page.getByTestId('health-steps')).toHaveText('6240'); // 固定种子，不随时间派生
  const ring = page.locator('[role="progressbar"][aria-label="今日步数"]');
  await expect(ring).toHaveAttribute('aria-valuetext', /已走 6240 步，目标 8000 步，78%/);
  await page.locator('[data-health-act="steps+500"]').click();
  await expect(page.getByTestId('health-steps')).toHaveText('6740');
  await expect(page.locator('[data-health-act="steps+500"]')).toBeFocused(); // 焦点留按钮
  await page.locator('[data-health-act="steps-500"]').click();
  await expect(page.getByTestId('health-steps')).toHaveText('6240');
  // 饮水 +250 带撤销（增量减法），减一杯独立
  await expect(page.getByTestId('health-water')).toContainText('1250 / 2000');
  await page.getByTestId('health-drink').click();
  await expect(page.getByTestId('health-water')).toContainText('1500 / 2000');
  await page.locator('.toast button').click({ force: true });
  await expect(page.getByTestId('health-water')).toContainText('1250 / 2000');
  await page.locator('[data-health-act="water-250"]').click();
  await expect(page.getByTestId('health-water')).toContainText('1000 / 2000');
  // 睡眠 +/-、心率校验（越界 aria-invalid+错误文案，空=未记录）
  await expect(page.getByTestId('health-sleep')).toContainText('7 小时 32 分');
  await page.locator('[data-health-act="sleep+30"]').click();
  await expect(page.getByTestId('health-sleep')).toContainText('8 小时 2 分');
  await page.locator('[data-health-heart-input]').fill('500');
  await page.getByTestId('health-heart-save').click();
  await expect(page.locator('[data-health-heart-input]')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#health-heart-err')).toBeVisible();
  await expect(page.getByTestId('health-heart')).toContainText('68'); // 越界不落盘
  await page.locator('[data-health-heart-input]').fill('72');
  await page.getByTestId('health-heart-save').click();
  await expect(page.getByTestId('health-heart')).toContainText('72 次/分');
  // 目标步进 + 周图汇总 label 含今天 + 免责声明可达
  await page.locator('[data-health-act="goal+1000"]').click();
  await expect(page.getByTestId('health-goal')).toHaveText('9000');
  await expect(page.getByTestId('health-week')).toContainText('达标');
  await expect(page.locator('[role="img"]')).toHaveAttribute('aria-label', /近7天步数：.*今天 6240 步.*平均/);
  await expect(page.getByTestId('app-health')).toContainText('不构成健康建议');
  // 持久化：刷新后步数/目标保留
  await page.reload(); // 路由恢复回健康页
  await expect(page.getByTestId('app-health')).toBeVisible();
  await expect(page.getByTestId('health-goal')).toHaveText('9000');
  await expect(page.getByTestId('health-water')).toContainText('1000 / 2000');
});

test('round14 health: dirty healing field-independent, dup-date first, future dropped, ensureToday', async ({ page }) => {
  const today = await page.evaluate(() => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  await page.evaluate((t) => localStorage.setItem('phone18:health', JSON.stringify({ goal: 'junk', waterGoal: 260, days: [
    { date: t, steps: 999999, water: -5, sleepMin: 2000, heart: 29 },
    { date: t, steps: 1, water: 1, sleepMin: 1, heart: 60 },
    { date: '2999-01-01', steps: 5, water: 5, sleepMin: 5, heart: 60 },
    { date: '2026-13-40', steps: 5, water: 5, sleepMin: 5, heart: 60 },
    'junk' ] })), today);
  await page.reload(); await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-health').click();
  await expect(page.getByTestId('health-steps')).toHaveText('100000'); // 同日取首+clamp，goal 脏不连累 days
  await expect(page.getByTestId('health-goal')).toHaveText('8000');
  await expect(page.getByTestId('health-water-goal')).toHaveText('250'); // 就近取整
  await expect(page.getByTestId('health-heart')).toContainText('未记录'); // heart 29 回未记录
  await expect(page.locator('[data-health-act="steps+500"]')).toBeDisabled(); // 上限禁用不静默
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:health') || '{}'));
  expect(stored.days).toHaveLength(1); // 未来/非法/重复/脏条目全过滤，自愈写回
  expect(stored.days[0].steps).toBe(100000);
  // 无今日记录时 ensureToday 补 0（不回种子整表）
  await page.evaluate(() => localStorage.setItem('phone18:health', JSON.stringify({ goal: 8000, waterGoal: 2000, days: [] })));
  await page.reload(); // 路由恢复回健康页
  await expect(page.getByTestId('app-health')).toBeVisible();
  await expect(page.getByTestId('health-steps')).toHaveText('0');
  await expect(page.getByTestId('health-sleep')).toContainText('未记录');
});

test('round15 wallet: topup/spend undo by txn, add validation, default, delete-undo restores default, redeem', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-wallet').click();
  await expect(page.getByTestId('app-wallet')).toBeVisible();
  await expect(page.getByTestId('wallet-disclaimer')).toContainText('不产生真实支付');
  await expect(page.locator('[data-wallet-card="w-transit"]')).toHaveAttribute('aria-label', /城市交通卡.*余额 36\.50 元.*默认卡/);
  await expect(page.locator('[data-wallet-card="w-coffee"]')).toContainText('天后到期');
  // 详情：充值/消费/撤销按 txn 精确移除
  await page.locator('[data-wallet-card="w-transit"]').click();
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥36.50');
  await page.getByTestId('wallet-top50').click();
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥86.50');
  await page.waitForTimeout(300);
  await page.getByTestId('wallet-spend5').click();
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥81.50');
  await page.locator('.toast button').click({ force: true }); // 撤销消费
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥86.50');
  await expect(page.getByTestId('app-wallet')).toContainText('模拟充值');
  // Esc 回列表焦点落原行
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-wallet-card="w-transit"]')).toBeFocused();
  // 加卡校验：尾号非 4 位 aria-invalid；合法添加不抢默认
  await page.getByTestId('wallet-add-toggle').click();
  await page.locator('[data-wallet-title]').fill('健身房会员卡');
  await page.locator('[data-wallet-code]').fill('12');
  await page.waitForTimeout(300);
  await page.getByTestId('wallet-add').click();
  await expect(page.locator('[data-wallet-code]')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#wallet-err')).toContainText('4 位数字');
  await page.locator('[data-wallet-code]').fill('5566');
  await page.locator('[data-wallet-kind="member"]').click();
  await page.waitForTimeout(300);
  await page.getByTestId('wallet-add').click();
  await expect(page.getByTestId('app-wallet')).toContainText('健身房会员卡');
  await expect(page.locator('[data-wallet-card="w-transit"]')).toHaveAttribute('aria-label', /默认卡/);
  // 优惠券核销 + 撤销恢复
  await page.locator('[data-wallet-card="w-coffee"]').click();
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥15.00');
  await page.waitForTimeout(300);
  await page.getByTestId('wallet-redeem').click();
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥0.00');
  await page.locator('.toast button').click({ force: true });
  await expect(page.getByTestId('wallet-balance')).toHaveText('¥15.00');
  await page.keyboard.press('Escape');
  // 删默认卡：默认回落第一张，撤销恢复卡+默认
  await page.locator('[data-wallet-card="w-transit"]').click();
  await page.waitForTimeout(300);
  await page.getByTestId('wallet-delete').click();
  await expect(page.locator('[data-wallet-card="w-transit"]')).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('默认卡已切换为');
  await page.locator('.toast button').click({ force: true });
  await expect(page.locator('[data-wallet-card="w-transit"]')).toHaveAttribute('aria-label', /默认卡/);
  // 持久化
  await page.reload();
  await expect(page.getByTestId('app-wallet')).toBeVisible();
  await expect(page.getByTestId('app-wallet')).toContainText('健身房会员卡');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:wallet') || '{}'));
  expect(stored.cards.find((c: { id: string }) => c.id === 'w-transit').balance).toBe(8650);
  expect(stored.defaultId).toBe('w-transit');
});

test('round15 wallet: dirty healing, code tail-only, orphan txn, expired badge, default fallback', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:wallet', JSON.stringify({ defaultId: 'nope', cards: [
    { id: 'x1', kind: 'transit', title: '<b>旧交通卡</b>', code: '6222021234564821', balance: 1234.6, expiry: '2020-01-01' },
    { id: 'x2', kind: 'coupon', title: '残缺券', code: '12', balance: 100, expiry: '' },
    { id: 'x3', kind: 'hack', title: '脏卡', code: '9999', balance: 100, expiry: '' } ], txns: [
    { id: 'g1', cardId: 'ghost', label: '历史消费', amount: -500, at: Date.now() - 1000 },
    { id: 'g2', cardId: 'x1', label: '零元', amount: 0, at: Date.now() } ] })));
  await page.reload(); await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-wallet').click();
  await expect(page.getByTestId('app-wallet')).toBeVisible();
  await expect(page.locator('[data-wallet-card]')).toHaveCount(1); // 残缺/脏卡过滤
  await expect(page.locator('[data-wallet-card="x1"]')).toContainText('尾号 4821'); // 只留尾号不存全号
  await expect(page.locator('[data-wallet-card="x1"]')).toContainText('已过期');
  await expect(page.locator('[data-wallet-card="x1"]')).toHaveAttribute('aria-label', /默认卡/); // defaultId 回落
  await expect(page.getByTestId('app-wallet')).toContainText('已删除卡'); // 孤儿流水容错
  await expect(page.getByTestId('app-wallet')).not.toContainText('零元');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:wallet') || '{}'));
  expect(stored.cards).toHaveLength(1); expect(stored.cards[0].balance).toBe(1235); // 自愈写回 round
  expect(stored.cards[0].code).toBe('4821');
});

test('round16 store: search/category, install progress+cancel, wishlist, detail uninstall-undo, update-all merged', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-store').click();
  await expect(page.getByTestId('app-store')).toBeVisible();
  await expect(page.getByTestId('store-summary')).toContainText('不产生真实交易');
  await expect(page.locator('[data-store-open]')).toHaveCount(12);
  await expect(page.locator('[data-store-tab="updates"]')).toContainText('更新 (2)');
  // 分类 + 搜索局部更新保焦点，Esc 清词
  await page.locator('[data-store-cat="工具"]').click();
  await expect(page.locator('[data-store-open]')).toHaveCount(3);
  await page.locator('[data-store-cat="全部"]').click();
  await page.locator('[data-store-search]').fill('番茄');
  await expect(page.locator('[data-store-open]')).toHaveCount(1);
  await expect(page.locator('[data-store-search]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-store-open]')).toHaveCount(12);
  // 获取：进度条 progressbar + 取消（取消后不安装，迟到完成被 token 丢弃）
  await page.locator('[data-store-act="get:quick-note"]').click();
  await expect(page.locator('[role="progressbar"]')).toHaveAttribute('aria-label', /正在安装 闪念笔记/);
  await page.locator('[data-store-cancel="quick-note"]').click();
  await expect(page.locator('[data-store-act="get:quick-note"]')).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page.locator('[data-store-act="get:quick-note"]')).toBeVisible(); // 未幽灵安装
  // 重新获取装完 -> 打开
  await page.locator('[data-store-act="get:quick-note"]').click();
  await expect(page.locator('[data-store-act="open:quick-note"]')).toBeVisible({ timeout: 3000 });
  // 心愿单切换 aria-pressed
  await page.locator('[data-store-wish="mind-map"]').click();
  await expect(page.locator('[data-store-wish="mind-map"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-store-tab="wishlist"]').click();
  await expect(page.locator('[data-store-open]')).toHaveCount(2);
  // 详情卸载 + 撤销恢复（不删心愿单：pixel-quest 仍在心愿单）
  await page.locator('[data-store-tab="installed"]').click();
  await page.locator('[data-store-open="lofi-radio"]').click();
  await expect(page.getByTestId('app-store')).toContainText('已装 v2.0.0');
  await page.getByTestId('store-uninstall').click();
  await expect(page.locator('[data-store-open="lofi-radio"]')).toHaveCount(0);
  await page.locator('.toast button').click({ force: true });
  await expect(page.locator('[data-store-open="lofi-radio"]')).toBeVisible();
  // 全部更新合并一条 toast，更新页签清空
  await page.locator('[data-store-tab="updates"]').click();
  await expect(page.locator('[data-store-open]')).toHaveCount(2);
  await page.getByTestId('store-update-all').click();
  await expect(page.getByTestId('store-empty')).toContainText('最新版本', { timeout: 4000 });
  await expect(page.locator('.toast')).toContainText('已更新 2 个应用');
  // 持久化
  await page.reload();
  await expect(page.getByTestId('app-store')).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:store') || '{}'));
  expect(stored.installed['focus-timer']).toBe('2.1.0');
  expect(stored.installed['quick-note']).toBe('1.4.2');
  expect(stored.wishlist).toContain('pixel-quest');
});

test('round16 store: dirty healing, flight refuses new install, Esc detail back', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:store', JSON.stringify({
    installed: { 'focus-timer': '2.0.0', 'lofi-radio': '9.9.9', ghost: '1.0.0' },
    wishlist: ['mind-map', 'mind-map', 'ghost'] })));
  await page.reload(); await unlock(page);
  await page.locator('[data-home-page="1"]').click();
  await page.getByTestId('app-store').click();
  await expect(page.getByTestId('app-store')).toBeVisible();
  await expect(page.locator('[data-store-tab="updates"]')).toContainText('更新 (1)'); // 合法旧版保留，未来版回目录
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:store') || '{}'));
  expect(stored.installed).toEqual({ 'focus-timer': '2.0.0', 'lofi-radio': '2.0.0' }); // 自愈写回，未知 id 过滤
  expect(stored.wishlist).toEqual(['mind-map']);
  // 飞行模式：获取拒绝 toast、按钮不禁用、不排队
  await page.evaluate(() => { const cc = JSON.parse(localStorage.getItem('phone18:control-center') || '{}'); cc.flight = true; localStorage.setItem('phone18:control-center', JSON.stringify(cc)); });
  await page.reload();
  await expect(page.getByTestId('app-store')).toBeVisible();
  await expect(page.getByTestId('store-summary')).toContainText('飞行模式已开启');
  await expect(page.locator('[data-store-act="get:quick-note"]')).toBeEnabled();
  await page.locator('[data-store-act="get:quick-note"]').click();
  await expect(page.locator('.toast')).toContainText('飞行模式');
  await expect(page.locator('[data-store-act="get:quick-note"]')).toBeVisible(); // 未开始安装
  // 详情 Esc 回列表焦点落原行
  await page.locator('[data-store-open="mind-map"]').click();
  await expect(page.getByTestId('app-store')).toContainText('枝叶脑图');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-store-open="mind-map"]')).toBeFocused();
});

test('round17: lock camera no-unlock exits, notif overflow, refresh guard', async ({ page }) => {
  // 通知溢出：5 条只显 3 + 还有 2 条
  await page.evaluate(() => localStorage.setItem('phone18:notifications', JSON.stringify([1,2,3,4,5].map(i => ({ id: 'n'+i, title: '通知'+i, body: '正文', time: '现在', icon: '🔔', hue: 200 })))));
  await page.reload();
  await expect(page.getByTestId('lock-notifs-more')).toContainText('还有 2 条通知');
  await page.getByTestId('lock-notifs-more').click();
  await expect(page.getByTestId('notification-center')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  // 锁屏相机：不解锁，控制中心音乐跳转被拒，手势条回锁屏
  await page.locator('[data-lock-act="camera"]').click();
  await expect(page.getByTestId('app-camera')).toBeVisible();
  let st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(st.unlocked).toBe(false); expect(st.lockCamera).toBe(true);
  await page.getByRole('button', { name: '打开控制中心' }).click();
  await page.getByTestId('cc-music-cc').click();
  await expect(page.locator('.toast')).toContainText('请先解锁');
  await expect(page.getByTestId('app-camera')).toBeVisible(); // 仍在锁屏相机，未绕过
  await page.reload(); // 刷新恢复锁屏相机，仍未解锁
  await expect(page.getByTestId('app-camera')).toBeVisible();
  st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(st.unlocked).toBe(false); expect(st.lockCamera).toBe(true);
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  // 正常解锁进相机：出口回主屏不误伤
  await unlock(page); await openApp(page, 'camera');
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
});

test('round17: badges/store cap, dynamic tiles, status summary, search IME/enter/empty, jiggle search', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:messages', JSON.stringify([
    { id: 't1', name: '甲', hue: 130, unread: 60, msgs: [] }, { id: 't2', name: '乙', hue: 200, unread: 60, msgs: [] }])));
  await page.reload();
  await unlock(page);
  await expect(page.getByTestId('messages-badge')).toHaveText('99+'); // 显示封顶
  await expect(page.getByTestId('dock-messages')).toHaveAttribute('aria-label', /120 条未读/); // label 真实数
  await expect(page.getByTestId('store-badge')).toHaveText('2'); // 商店可更新角标（种子 2 个旧版）
  await expect(page.getByTestId('app-store')).toHaveAttribute('aria-label', /2 个可更新/);
  // 动态图标：日历显今日日期，时钟显 HH:MM
  const today = await page.evaluate(() => new Date().getDate());
  await expect(page.getByTestId('app-calendar')).toContainText(String(today));
  await page.locator('[data-home-page="1"]').click();
  await expect(page.locator('[data-tile-clock]').first()).toHaveText(/^\d{2}:\d{2}$/);
  await page.locator('[data-home-page="0"]').click();
  // 状态栏摘要（sr）与指示
  await expect(page.getByTestId('status-summary')).toContainText('电量 86%');
  await page.getByRole('button', { name: '打开控制中心' }).click();
  await page.getByTestId('cc-focus').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('status-summary')).toContainText('专注模式已开启');
  await expect(page.getByTestId('status-icons')).toContainText('🌙');
  // 抖动编辑态点搜索：退出编辑并打开搜索
  const icon = page.getByTestId('app-camera'); const box = await icon.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + 30); await page.mouse.down();
  await page.waitForTimeout(650); await page.mouse.up();
  await expect(page.getByTestId('jiggle-done')).toBeVisible();
  await page.locator('[data-search]').click();
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await expect(page.getByTestId('jiggle-done')).toHaveCount(0);
  // 搜索：初始全部 18 + 计数；空态回显转义 + 清除恢复焦点
  await expect(page.locator('[data-search-results] [data-app]')).toHaveCount(18);
  await expect(page.locator('[data-search-count]')).toContainText('共 18 个');
  const input = page.locator('[data-search-input]');
  await input.fill('不存在<img src=x onerror=alert(1)>');
  await expect(page.locator('[data-search-results]')).toContainText('没有找到「不存在<img');
  await expect(page.locator('[data-search-results] img')).toHaveCount(0); // 转义未执行
  await page.keyboard.press('Enter'); // 无结果回车无操作
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await page.locator('[data-search-clear]').click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused();
  // IME 组字中回车不打开，确认后回车打开首个
  await input.fill('相');
  await page.evaluate(() => document.querySelector('[data-search-input]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })));
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('app-camera')).toBeVisible();
});

test('round18: dirty early-state healing (settings/cc/gallery/notifs/music/weather non-object)', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('phone18:settings', JSON.stringify('broken'));
    localStorage.setItem('phone18:control-center', JSON.stringify({ wifi: 'yes', bt: 0, flight: false, bright: 9999, vol: -5, flightSaved: { wifi: false, bt: false }, rec: true }));
    localStorage.setItem('phone18:gallery', JSON.stringify({ count: 1e9, shots: 5, favs: 'x', deleted: [0, 0, 99999], meta: 'x' }));
    localStorage.setItem('phone18:notifications', JSON.stringify('broken'));
    localStorage.setItem('phone18:music', JSON.stringify([1, 2]));
    localStorage.setItem('phone18:weather', JSON.stringify(42));
    localStorage.setItem('phone18:recent', JSON.stringify('broken'));
  });
  await page.reload();
  await expect(page.getByTestId('lock-screen')).toBeVisible(); // 不崩整页
  await expect(page.getByTestId('lock-notifs')).toContainText('没有新通知'); // 非数组回空不复活种子
  const st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(st.cc).toMatchObject({ wifi: true, bt: true, bright: 100, vol: 0, flightSaved: null, rec: false });
  expect(st.gallery.count + st.gallery.shots).toBe(500);
  expect(st.gallery.favs).toEqual([]); expect(st.gallery.deleted).toEqual([0]);
  expect(st.settings.theme).toBe('light'); expect(st.music.track).toBe(0); expect(st.weather.city).toBe('嘉兴');
  // 自愈写回：存储中已是合法值
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:control-center')!));
  expect(saved.bright).toBe(100); expect(saved.wifi).toBe(true);
  // 相册达上限拒绝拍摄
  await unlock(page); await openApp(page, 'camera');
  await page.locator('[data-shutter]').click();
  await expect(page.locator('.toast')).toContainText('相册已达上限');
});

test('round18: settings connectivity + sliders share CC state both ways, reset copy', async ({ page }) => {
  await unlock(page); await openApp(page, 'settings');
  await expect(page.getByTestId('set-cc-wifi')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('set-cc-flight').click(); // 设置页开飞行：Wi-Fi 显示关（同源派生）
  await expect(page.getByTestId('set-cc-flight')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('set-cc-wifi')).toHaveAttribute('aria-checked', 'false');
  // 设置页滑杆改亮度/音量
  await page.locator('#set-bright').fill('30');
  await page.locator('#set-vol').fill('0');
  let st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(st.cc.bright).toBe(30); expect(st.cc.vol).toBe(0);
  // 打开控制中心（浮层与设置页滑杆共存）：显示同步，改浮层滑杆同步回设置页
  await page.getByRole('button', { name: '打开控制中心' }).click();
  await expect(page.getByTestId('cc-flight')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#cc-bright')).toHaveValue('30');
  await expect(page.locator('#cc-vol')).toHaveValue('0');
  await page.locator('#cc-bright').fill('80');
  await expect(page.locator('#set-bright')).toHaveValue('80'); // 不可见的那个也同步
  await expect(page.locator('#set-bright')).toHaveAttribute('aria-valuetext', '80%');
  await page.getByTestId('cc-flight').click(); // 关飞行恢复 Wi-Fi（单出口逻辑）
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('set-cc-wifi')).toHaveAttribute('aria-checked', 'true');
  st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(st.cc).toMatchObject({ flight: false, wifi: true, bright: 80 });
  // 清空弹窗文案概括全部数据
  await page.getByTestId('reset-data').click();
  await expect(page.getByTestId('reset-dialog')).toContainText('全部本地模拟数据');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('reset-dialog')).toHaveCount(0);
});

test('round19: speed-scaled durations, scaleX bars, eco decor, notif drag no transition', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-speed="0.5"]').click(); // 0.5x: --dur=640ms, page 过渡 ~1s
  const pageDur = await page.evaluate(() => getComputedStyle(document.querySelector('.page')!).transitionDuration);
  expect(parseFloat(pageDur)).toBeGreaterThan(0.9);
  await page.locator('[data-speed="1"]').click();
  // 通知左滑跟手期 transition:none，松手回弹恢复
  await page.getByRole('button', { name: '打开通知中心' }).click();
  const card = page.locator('[data-notif]').first();
  const box = await card.boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + box!.height / 2);
  await page.mouse.down(); await page.mouse.move(box!.x + box!.width * 0.8 - 40, box!.y + box!.height / 2, { steps: 5 });
  expect(await card.evaluate(el => (el as HTMLElement).style.transition)).toBe('none');
  await page.mouse.up();
  expect(await card.evaluate(el => (el as HTMLElement).style.transition)).toBe('');
  await page.keyboard.press('Escape');
  // 音乐进度条 scaleX 呈现（不改 width）
  await openApp(page, 'music');
  const barStyle = await page.locator('[data-music-bar]').evaluate(el => (el as HTMLElement).style.transform);
  expect(barStyle).toContain('scaleX(');
  await page.locator('[data-play]').click();
  // eco：唱片降速不消失、天气粒子不生成
  await page.evaluate(() => document.documentElement.classList.add('eco'));
  const discDur = await page.evaluate(() => getComputedStyle(document.querySelector('.disc-big')!).animationDuration);
  expect(discDur).toBe('18s');
  await page.getByTestId('homebar').click(); await openApp(page, 'weather');
  await expect(page.locator('.particle')).toHaveCount(0);
});

test('round19: undo toast pauses while undo button focused, resumes after blur', async ({ page }) => {
  await unlock(page);
  await page.getByRole('button', { name: '打开通知中心' }).click();
  await page.clock.install();
  await page.locator('[data-clear-all]').click();
  const undo = page.locator('.toast button');
  await expect(undo).toBeVisible();
  await undo.focus();
  await page.clock.fastForward(10000); // 超过 6s：聚焦暂停，不消失
  await expect(page.locator('.toast')).toBeVisible();
  await undo.evaluate(el => (el as HTMLElement).blur());
  await page.clock.fastForward(7000); // 续跑剩余后到期消失
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('round20: sr h1, expanded touch targets, contrast colors, scroll region keyboard', async ({ page }) => {
  await expect(page.locator('h1.sr')).toHaveText('锁屏');
  await unlock(page);
  await expect(page.locator('h1.sr')).toHaveText('主屏幕');
  // 徽标深红（白字 5.38）；搜索 pill 纵扩命中：点视觉框上方 5px 仍打开搜索
  const badgeBg = await page.locator('.appicon .badge').first().evaluate(el => getComputedStyle(el).backgroundColor);
  expect(badgeBg).toBe('rgb(215, 0, 21)');
  const pill = await page.locator('.searchpill').boundingBox();
  await page.mouse.click(pill!.x + pill!.width / 2, pill!.y - 5);
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  // 灵动岛仅向下扩：点岛下沿外 6px 打开岛浮层
  const isl = await page.getByTestId('island').boundingBox();
  await page.mouse.click(isl!.x + isl!.width / 2, isl!.y + isl!.height + 6);
  await expect(page.getByTestId('island-sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  // 设置：滚动区 region+tabindex、键盘滚动、开关纵扩命中、accent/开关绿对比色
  await openApp(page, 'settings');
  await expect(page.locator('h1')).toHaveCount(1);
  const sc = page.locator('.scroll[role="region"]');
  await expect(sc).toHaveAttribute('aria-label', '设置内容');
  await expect(sc).toHaveAttribute('tabindex', '0');
  await sc.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => sc.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await sc.evaluate(el => { el.scrollTop = 0; }); // 回顶部，免开关被 apphead/状态栏盖住
  const sw = page.locator('.appview [data-set-toggle="sound"]'); // 面板 aside 也有同名开关，限定 App 内
  const before = await sw.getAttribute('aria-checked');
  const swBox = await sw.boundingBox();
  await page.mouse.click(swBox!.x + swBox!.width / 2, swBox!.y - 4); // 视觉框外 4px，::before 扩至 44
  await expect(page.locator('.appview [data-set-toggle="sound"]')).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  const segBg = await page.locator('.seg button[aria-pressed="true"]').first().evaluate(el => getComputedStyle(el).backgroundColor);
  expect(segBg).toBe('rgb(0, 113, 227)'); // accent #0071e3
  // 输入框键盘焦点圈恢复（文本框程序聚焦即匹配 :focus-visible）
  await page.getByTestId('homebar').click(); await openApp(page, 'notes');
  const input = page.locator('[data-note-search]');
  await input.focus();
  const outline = await input.evaluate(el => { const s = getComputedStyle(el); return `${s.outlineStyle} ${s.outlineWidth}`; });
  expect(outline).toBe('solid 3px');
  // 计算器运算符橙底深字
  await page.getByTestId('homebar').click(); await openApp(page, 'calculator');
  const opColor = await page.locator('.calc-grid .op').first().evaluate(el => getComputedStyle(el).color);
  expect(opColor).toBe('rgb(17, 17, 17)');
});

test('round20: landscape compact topbar, prefers-contrast vars, coarse-pointer input 16px', async ({ page, browser }) => {
  await unlock(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.topbar .seg')).toBeHidden();
  await expect(page.locator('.brand small')).toBeHidden();
  const devH = await page.locator('.device').evaluate(el => el.getBoundingClientRect().height);
  expect(devH).toBeGreaterThan(320); // 390-58=332，旧公式仅 294
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.emulateMedia({ contrast: 'more' });
  const muted = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--muted').trim());
  expect(muted).toBe('#3d4654');
  await page.emulateMedia({ contrast: null });
  // 触屏（pointer:coarse）输入框 16px 防 iOS 聚焦放大
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const mp = await ctx.newPage();
  await mp.goto('#/home');
  await mp.evaluate(() => localStorage.clear());
  await mp.reload();
  await mp.getByTestId('app-notes').click();
  const fs = await mp.locator('[data-note-search]').evaluate(el => getComputedStyle(el).fontSize);
  expect(fs).toBe('16px');
  await ctx.close();
});

test('round21: backup export content, usage, privacy note', async ({ page }) => {
  await unlock(page); await openApp(page, 'settings');
  await expect(page.getByTestId('storage-usage')).toContainText('个数据块');
  await expect(page.getByTestId('app-settings')).toContainText('备份文件含本机全部模拟数据');
  const dl = page.waitForEvent('download');
  await page.getByTestId('backup-export').click();
  const download = await dl;
  expect(download.suggestedFilename()).toMatch(/^phone18-backup-\d{8}-\d{4}\.json$/);
  const path = await download.path();
  const fs = await import('node:fs');
  const parsed = JSON.parse(fs.readFileSync(path!, 'utf8'));
  expect(parsed.app).toBe('phone18-concept-backup'); expect(parsed.version).toBe(1);
  expect(Object.keys(parsed.data)).toContain('notes');
  expect(Object.keys(parsed.data)).not.toContain('lastRoute');
  await expect(page.locator('.toast')).toContainText('已导出备份');
});

test('round21: import confirm/esc/invalid, overwrite + reload self-heal, proto ignored', async ({ page }) => {
  await unlock(page); await openApp(page, 'settings');
  const file = page.getByTestId('backup-file');
  // 无效文件：toast、无确认弹窗、不写
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await expect(page.locator('.toast')).toContainText('不是有效的 JSON');
  await expect(page.getByTestId('import-dialog')).toHaveCount(0);
  const backup = '{"app":"phone18-concept-backup","version":1,"exportedAt":"2026-12-29T00:00:00Z","data":{"notes":[{"id":"imp1","title":"导入的备忘","body":"x","updated":"","updatedAt":1}],"weather":{"city":"__proto__","unit":"C","offset":{},"updatedAt":0,"refreshCount":0},"__proto__":{"polluted":1},"unknown":1}}';
  // Esc 取消：不写不刷新
  await file.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.getByTestId('import-dialog')).toContainText('忽略 2 个未知项');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('import-dialog')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('phone18:notes'))).not.toContain('imp1');
  // 确认导入：覆盖+刷新，脏城市自愈回嘉兴，原型未污染
  await file.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.getByTestId('import-dialog')).toBeVisible();
  await Promise.all([page.waitForEvent('load'), page.getByTestId('confirm-import').click()]);
  await expect(page.getByTestId('app-settings')).toBeVisible();
  const after = await page.evaluate(() => ({ notes: localStorage.getItem('phone18:notes') ?? '', weather: localStorage.getItem('phone18:weather') ?? '', polluted: ({} as Record<string, unknown>).polluted }));
  expect(after.notes).toContain('导入的备忘');
  expect(after.weather).toContain('嘉兴');
  expect(after.polluted).toBeUndefined();
});

test('round22: manifest/icons/meta valid, theme-color follows theme', async ({ page }) => {
  const m = await page.evaluate(async () => {
    const r = await fetch('manifest.webmanifest'); const j = await r.json();
    const dims = await Promise.all(j.icons.map(async (i: { src: string }) => {
      const b = new DataView(await (await fetch(i.src)).arrayBuffer());
      return [b.getUint32(16), b.getUint32(20)]; // PNG IHDR 宽高
    }));
    return { ok: r.ok, j, dims, theme: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') };
  });
  expect(m.ok).toBe(true);
  expect(m.j.display).toBe('standalone'); expect(m.j.start_url).toBe('./'); expect(m.j.scope).toBe('./');
  expect(m.j.icons.map((i: { purpose: string }) => i.purpose)).toEqual(['any', 'any', 'maskable']);
  expect(m.dims).toEqual([[192, 192], [512, 512], [512, 512]]);
  expect(m.apple).toContain('apple-touch-icon.png'); expect(m.theme).toBe('#eef2f7');
  await unlock(page); await openApp(page, 'settings');
  await expect(page.getByTestId('app-settings')).toContainText('可添加到主屏幕');
  await page.getByTestId('theme-oled').click();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#000000');
  await page.getByTestId('theme-light').click();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#eef2f7');
});

test.describe('round22 SW', () => {
  test.use({ serviceWorkers: 'allow' });
  test('round22: SW registers, offline reload opens, localStorage intact', async ({ page, context }) => {
    await page.evaluate(() => localStorage.setItem('phone18:offline-probe', '1'));
    const active = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active) && reg.scope.endsWith('/iphone18-web-concept/');
    });
    expect(active).toBe(true);
    await page.reload(); // 受 SW 控制后再离线
    await expect(page.getByTestId('lock-screen')).toBeVisible();
    expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.getByTestId('lock-screen')).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('phone18:offline-probe'))).toBe('1');
      await unlock(page); // 离线可交互
    } finally {
      await context.setOffline(false);
      await page.evaluate(async () => { // 清理防污染后续用例
        for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
        for (const k of await caches.keys()) await caches.delete(k);
        localStorage.removeItem('phone18:offline-probe');
      });
    }
  });
});

test('round23 global search: grouped content hits, deep links mark read/clear unread, keyboard+Esc layers', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-search]').click();
  const input = page.locator('[data-search-input]');
  await input.fill('南湖');
  // 分组：备忘录/邮件/信息/文件均命中默认种子，回收站文件（旧草稿）不搜
  await expect(page.locator('[data-search-results]')).toContainText('备忘录');
  await expect(page.getByTestId('search-hit-note-note2')).toBeVisible();
  await expect(page.getByTestId('search-hit-mail-mail2')).toBeVisible();
  await expect(page.locator('[data-search-count]')).toContainText('个结果');
  // ↑↓ 高亮 + aria-selected，Esc 先清词不关浮层
  await input.press('ArrowDown');
  await expect(page.locator('[data-search-hit][aria-selected="true"]')).toHaveCount(1);
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await input.press('Escape');
  await expect(page.getByTestId('search-sheet')).toBeHidden();
  // 邮件深链：进详情标已读（角标 2→1）
  await expect(page.getByTestId('dock-mail')).toHaveAttribute('aria-label', /2 封未读/);
  await page.locator('[data-search]').click();
  await page.locator('[data-search-input]').fill('评审纪要');
  await page.getByTestId('search-hit-mail-mail1').click();
  await expect(page.locator('[data-mail-back]')).toBeFocused();
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('dock-mail')).toHaveAttribute('aria-label', /1 封未读/);
  // 信息深链清未读
  await page.locator('[data-search]').click();
  await page.locator('[data-search-input]').fill('滑动切换活动');
  await page.getByTestId('search-hit-thread-t-xiaolin').click();
  await expect(page.getByRole('log')).toContainText('滑动切换活动');
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('dock-messages')).not.toHaveAttribute('aria-label', /未读/);
});

test('round23 global search: note/file/calendar/wallet deep links, multi-term AND, trash excluded', async ({ page }) => {
  await unlock(page);
  const search = async (q: string) => {
    if (!(await page.getByTestId('home-screen').isVisible().catch(() => false))) await page.getByTestId('homebar').click();
    await page.locator('[data-search]').click();
    await page.locator('[data-search-input]').fill(q);
  };
  await search('旧草稿'); // 回收站文件不进结果
  await expect(page.locator('[data-search-results]')).toContainText('没有找到');
  await page.locator('[data-search-clear]').click();
  await page.locator('[data-search-input]').fill('概念机 灵感'); // 多词 AND 跨标题/正文
  await page.getByTestId('search-hit-note-note1').click();
  await expect(page.getByTestId('note-editor')).toBeVisible();
  await expect(page.locator('[data-note-title]')).toHaveValue('概念机灵感');
  await search('设计评审.pdf');
  await page.getByTestId('search-hit-file-f-pdf').click();
  await expect(page.locator('[data-file-back]')).toBeFocused();
  await search('设计评审 15:00');
  await page.locator('[data-testid^="search-hit-event-"]').first().click();
  await expect(page.getByTestId('app-calendar')).toContainText('设计评审 15:00');
  await search('4821'); // 钱包种子卡尾号可搜、只显尾号
  await expect(page.locator('[data-testid^="search-hit-card-"]').first()).toContainText('尾号 4821');
  await page.locator('[data-testid^="search-hit-card-"]').first().click();
  await expect(page.locator('[data-wallet-back]')).toBeFocused();
});

test('round24 widgets: page1 weather/calendar content, labels, deep links', async ({ page }) => {
  await unlock(page);
  const wx = page.getByTestId('widget-weather');
  await expect(wx).toBeVisible();
  await expect(wx).toHaveAttribute('aria-label', /天气小组件，.+，打开天气/);
  await expect(wx).not.toHaveAttribute('aria-live', /.*/);
  const cal = page.getByTestId('widget-calendar');
  await expect(cal).toContainText('设计评审 15:00'); // 种子今日日程
  await expect(cal).toHaveAttribute('aria-label', /日历小组件，.+今日 1 个日程.+打开日历/);
  await cal.click(); // 深链到今日日程日
  await expect(page.getByTestId('app-calendar')).toContainText('设计评审 15:00');
  await page.getByTestId('homebar').click();
  await page.getByTestId('widget-weather').click();
  await expect(page.getByTestId('app-weather')).toBeVisible();
});

test('round24 widgets: page2 health/music, long-press no jiggle, jiggle click exits, drag from widget switches page, small height hides', async ({ page }) => {
  await unlock(page);
  // 从小组件上起手横滑切页，不误开天气
  const wx = await page.getByTestId('widget-weather').boundingBox();
  await page.mouse.move(wx!.x + wx!.width * 0.8, wx!.y + wx!.height / 2); await page.mouse.down();
  await page.mouse.move(wx!.x - 60, wx!.y + wx!.height / 2, { steps: 10 }); await page.mouse.up();
  await expect(page.locator('[data-home-page="1"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.waitForTimeout(650);
  await expect(page.getByTestId('widget-health')).toHaveAttribute('aria-label', /健康小组件，今日步数 \d+ 步，目标 \d+ 步，\d+%，饮水 \d+ 毫升，打开健康/);
  await expect(page.getByTestId('widget-music')).toHaveAttribute('aria-label', /音乐小组件，已暂停：.+，打开音乐/);
  // 长按小组件不进编辑态
  const hb = await page.getByTestId('widget-health').boundingBox();
  await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + hb!.height / 2);
  await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  await expect(page.getByTestId('jiggle-done')).toHaveCount(0);
  await expect(page.getByTestId('home-screen')).toBeVisible(); // 长按松手也不误开健康（click 抑制或无动作均可，但不能进 App）
  // 长按图标进编辑后点小组件只退出编辑不打开
  const icon = await page.getByTestId('app-clock').boundingBox();
  await page.mouse.move(icon!.x + icon!.width / 2, icon!.y + icon!.height / 2);
  await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  await expect(page.getByTestId('jiggle-done')).toBeVisible();
  await page.getByTestId('widget-music').click();
  await expect(page.getByTestId('jiggle-done')).toHaveCount(0);
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.getByTestId('widget-health').click();
  await expect(page.getByTestId('app-health')).toBeVisible();
  await page.getByTestId('homebar').click();
  // 小高度隐藏小组件防溢出，图标仍可用
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId('widget-health')).toBeHidden();
  await expect(page.getByTestId('app-clock')).toBeVisible();
});

test('round25 wallpaper: pick in settings applies to home+lock, pressed/check/focus, persists', async ({ page }) => {
  await unlock(page);
  await expect(page.getByTestId('wallpaper')).toHaveClass(/wp-aurora/); // 默认极光与旧版一致
  await openApp(page, 'settings');
  const dawn = page.getByTestId('wallpaper-dawn');
  await expect(page.getByTestId('wallpaper-aurora')).toHaveAttribute('aria-pressed', 'true');
  await dawn.click();
  await expect(dawn).toHaveAttribute('aria-pressed', 'true');
  await expect(dawn).toHaveAttribute('aria-label', '壁纸：晨曦，已选中');
  await expect(dawn.locator('[data-wp-check]')).toBeVisible();
  await expect(page.getByTestId('wallpaper-aurora')).toHaveAttribute('aria-pressed', 'false');
  await expect(dawn).toBeFocused(); // 不整页 render，焦点不丢
  await page.getByTestId('homebar').click();
  await expect(page.getByTestId('wallpaper')).toHaveClass(/wp-dawn/);
  await page.locator('[data-go-lock]').click();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  await expect(page.getByTestId('wallpaper')).toHaveClass(/wp-dawn/); // 锁屏主屏共用
  await page.reload();
  await expect(page.getByTestId('wallpaper')).toHaveClass(/wp-dawn/); // 持久化
});

test('round25 wallpaper: dirty stored value heals to aurora, hard reset returns aurora', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:settings', JSON.stringify({ theme: 'dark', wallpaper: 'evil-class' })));
  await page.reload();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  await expect(page.getByTestId('wallpaper')).toHaveClass(/wp-aurora/);
  const healed = await page.evaluate(() => JSON.parse(localStorage.getItem('phone18:settings')!).wallpaper);
  expect(healed).toBe('aurora'); // 自愈写回
  await unlock(page); await openApp(page, 'settings');
  await page.getByTestId('wallpaper-ocean').click();
  await expect(page.getByTestId('wallpaper-ocean')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('reset-data').click();
  await page.locator('[data-confirm-reset]').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.getByTestId('wallpaper')).toHaveClass(/wp-aurora/);
});

test('round26 notifs: grouped, tap consumes+deep-links+undo, unread untouched, swipe no deep-link', async ({ page }) => {
  await unlock(page);
  await page.locator('[data-zone="notifs"]').click();
  await expect(page.getByTestId('notification-center')).toContainText('共 3 条');
  await expect(page.getByTestId('notif-group')).toHaveCount(3);
  await expect(page.locator('#notif-group-0')).toContainText('信息 · 1 条');
  const before = await page.evaluate(() => (window as any).__PHONE_STATE__.unread);
  await page.locator('[data-notif-open="n1"]').click();
  await expect(page.getByTestId('app-messages')).toBeVisible(); // 深链打开信息 App
  const st = await page.evaluate(() => (window as any).__PHONE_STATE__);
  expect(st.notifCount).toBe(2); // 已消费
  expect(st.unread).toBe(before); // 不改 App 未读真源
  await page.locator('.toast button').click(); // 撤销恢复
  await page.getByTestId('homebar').click();
  await page.locator('[data-zone="notifs"]').click();
  await expect(page.locator('[data-notif]')).toHaveCount(3); // 恢复回原组
  await expect(page.locator('[data-notif]').first()).toHaveAttribute('data-notif', 'n1');
  // 左滑清除不误触深链
  const box = await page.locator('[data-notif="n1"]').boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.8, box!.y + 20);
  await page.mouse.down(); await page.mouse.move(box!.x + 10, box!.y + 20, { steps: 8 }); await page.mouse.up();
  await expect(page.getByTestId('notification-center')).toBeVisible();
  await expect(page.locator('[data-notif]')).toHaveCount(2);
});

test('round26 notifs: locked center tap does not deep-link/consume, unknown app non-button', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('phone18:notifications', JSON.stringify([
    { id: 'u1', app: '未知应用', icon: '🔔', hue: 1, title: '神秘通知', body: 'x', time: '刚刚' },
    { id: 'k1', app: '天气', icon: '⛅', hue: 200, title: '嘉兴', body: '晴', time: '刚刚' },
    { id: 'u2', app: '未知应用', icon: '🔔', hue: 1, title: '第二条', body: 'y', time: '刚刚' },
  ])));
  await page.reload();
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  await page.locator('[data-open-notifs]').first().click();
  await expect(page.getByTestId('notification-center')).toBeVisible();
  await expect(page.getByTestId('notif-group')).toHaveCount(2); // 未知应用组仍显示且合并
  await expect(page.locator('#notif-group-0')).toContainText('未知应用 · 2 条');
  await expect(page.locator('[data-notif-open="u1"]')).toHaveCount(0); // 未知 app 非按钮
  await page.locator('[data-notif-open="k1"]').click(); // 锁屏态点通知不深链不消费
  await expect(page.locator('.toast')).toContainText('请先解锁后打开');
  await expect(page.getByTestId('notification-center')).toBeVisible();
  await expect(page.locator('[data-notif]')).toHaveCount(3);
  await page.locator('[data-clear-notif="u1"]').click(); // 未知 app ✕ 可用，焦点落相邻
  await expect(page.locator('[data-notif]')).toHaveCount(2);
  const focusInSheet = await page.evaluate(() => !!document.activeElement?.closest('[data-testid="notification-center"]'));
  expect(focusInSheet).toBe(true);
});

test('round27 shortcuts: locked guard, ctrl+K search focus+esc restore, input guard', async ({ page }) => {
  await page.keyboard.press('Control+k'); // 锁屏不触发，不绕过解锁
  await expect(page.getByTestId('search-sheet')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+H');
  await expect(page.getByTestId('lock-screen')).toBeVisible();
  await unlock(page);
  await expect(page.locator('[data-search]')).toHaveAttribute('aria-keyshortcuts', 'Control+K Meta+K');
  await page.locator('[data-search]').focus();
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('search-sheet')).toBeVisible();
  await expect(page.locator('[data-search-input]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-sheet')).toHaveCount(0);
  await expect(page.locator('[data-search]')).toBeFocused(); // 焦点恢复触发元素
  // 输入框聚焦时不触发
  await openApp(page, 'notes');
  const noteSearch = page.locator('[data-note-search], input[placeholder*="搜索"]').first();
  if (await noteSearch.count()) { await noteSearch.focus(); await page.keyboard.press('Control+k');
    await expect(page.getByTestId('search-sheet')).toHaveCount(0); }
});

test('round27 shortcuts: ctrl+shift+H home+focus, overlay priority, guide', async ({ page }) => {
  await unlock(page);
  await expect(page.locator('[data-go-home]')).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+H Meta+Shift+H');
  await expect(page.getByTestId('kbd-hint')).toContainText(/Ctrl\+K|⌘K/);
  await openApp(page, 'settings');
  await expect(page.getByTestId('kbd-guide')).toContainText(/Ctrl\+K|⌘K/);
  await page.keyboard.press('Control+Shift+H');
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await expect(page.locator('[data-search]')).toBeFocused();
  // 浮层打开时快捷键不触发（浮层优先，Esc 先关）
  await page.locator('[data-zone="control"]').click();
  await expect(page.getByTestId('control-center')).toBeVisible();
  await page.keyboard.press('Control+Shift+H');
  await expect(page.getByTestId('control-center')).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('search-sheet')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('control-center')).toHaveCount(0);
});

test('round28 settings search: filter by control label/alias, count, esc layers, leave clears', async ({ page }) => {
  await unlock(page);
  await openApp(page, 'settings');
  const input = page.getByTestId('settings-search');
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(6);
  await input.fill('亮度'); // 控件 label 命中连接卡
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(1);
  await expect(page.locator('#set-bright')).toBeVisible();
  await expect(page.locator('[data-settings-count]')).toContainText('找到 1 个设置卡片');
  await expect(input).toBeFocused();
  await input.fill('WALLPAPER'); // 英文别名+大小写不敏感
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(1);
  await expect(page.getByTestId('wallpaper-aurora')).toBeVisible();
  await input.fill('备份 导出'); // 多词 AND
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(1);
  await expect(page.getByTestId('backup-export')).toBeVisible();
  // render 重放：点主题触发整页 render 后过滤保持（先搜主题卡内控件）
  await input.fill('壁纸');
  await page.getByTestId('theme-dark').click();
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(1);
  await expect(input).toHaveValue('壁纸');
  await input.focus();
  await page.keyboard.press('Control+k'); // 输入框聚焦不触发全局搜索
  await expect(page.getByTestId('search-sheet')).toHaveCount(0);
  await page.keyboard.press('Escape'); // 有词清词，焦点留输入框
  await expect(input).toHaveValue('');
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(6);
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape'); // 空词失焦，不退出设置页
  await expect(input).not.toBeFocused();
  await expect(page.getByTestId('app-settings')).toBeVisible();
  // 离开设置页清查询
  await input.fill('音量');
  await input.blur(); // 输入框聚焦时快捷键守卫，失焦后回主屏
  await page.keyboard.press('Control+Shift+H');
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await openApp(page, 'settings');
  await expect(page.getByTestId('settings-search')).toHaveValue('');
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(6);
});

test('round28 settings search: empty state + clear button restores focus', async ({ page }) => {
  await unlock(page);
  await openApp(page, 'settings');
  const input = page.getByTestId('settings-search');
  await input.fill('不存在的设置xyz');
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(0);
  await expect(page.locator('[data-settings-empty]')).toBeVisible();
  await expect(page.locator('[data-settings-count]')).toContainText('无匹配设置');
  await page.getByTestId('settings-clear').click();
  await expect(page.locator('[data-set-card]:not([hidden])')).toHaveCount(6);
  await expect(input).toBeFocused();
});
