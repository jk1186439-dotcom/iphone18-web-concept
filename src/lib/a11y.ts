// Focus trap for modal sheets. Listener lives on document and focusables are
// recomputed per Tab, so a full re-render rebinding (cleanup -> bind) never
// stacks listeners; only one trap is active at a time (single overlay state).
export function trapFocus(container: HTMLElement) {
  const focusables = () => [...container.querySelectorAll<HTMLElement>('button,input,textarea,[tabindex]')]
    .filter(e => !e.hasAttribute('disabled') && e.offsetParent !== null);
  const h = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !container.isConnected) return;
    const els = focusables(); if (!els.length) return;
    const first = els[0]!, last = els[els.length - 1]!;
    if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', h, true);
  return () => document.removeEventListener('keydown', h, true);
}
