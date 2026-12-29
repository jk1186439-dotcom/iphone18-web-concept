// 全局键盘快捷键判定（纯函数，不碰 DOM）：仅 Ctrl/Cmd+K 搜索、Ctrl/Cmd+Shift+H 主屏。
// 锁屏快捷键不设：与浏览器保留键冲突且低频误触代价高（round27 DeepSeek 审查采纳砍 L）。
export interface ShortcutEvent { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean; repeat: boolean; isComposing: boolean; keyCode?: number }
export interface ShortcutCtx { unlocked: boolean; hasModal: boolean; hasOverlay: boolean; activeIsInput: boolean }
export type ShortcutAction = 'search' | 'home' | null;

export function shortcutAction(e: ShortcutEvent, ctx: ShortcutCtx): ShortcutAction {
  if (e.repeat || e.isComposing || e.keyCode === 229) return null; // 长按连发/IME 组字不触发
  if (ctx.hasModal || ctx.hasOverlay || ctx.activeIsInput) return null; // 弹窗>浮层>输入框优先
  if (!ctx.unlocked) return null; // 锁屏（含锁屏相机）不绕过解锁
  if (e.altKey) return null; // AltGr/多修饰叠加不拦截，避免误伤字符输入
  if (e.ctrlKey === e.metaKey) return null; // 恰一个主修饰键（Win/Linux Ctrl、Mac Cmd）
  const k = e.key.toLowerCase();
  if (k === 'k' && !e.shiftKey) return 'search';
  if (k === 'h' && e.shiftKey) return 'home';
  return null;
}

export const isMacPlatform = (platform: string) => /mac|iphone|ipad|ipod/i.test(platform || '');
export const shortcutLabels = (mac: boolean) => mac
  ? { search: '⌘K', home: '⌘⇧H', mod: '⌘' }
  : { search: 'Ctrl+K', home: 'Ctrl+Shift+H', mod: 'Ctrl' };
