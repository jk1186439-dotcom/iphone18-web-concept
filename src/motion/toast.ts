let cancelCurrent: (() => void) | null = null; // 单例：新 toast 替换时先取消旧计时，防旧 timer 误关新 toast

export function toast(msg: string, action?: { label: string; fn: () => void }) {
  cancelCurrent?.();
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span></span>`;
  t.querySelector('span')!.textContent = msg;
  // 带撤销动作的 toast 给足操作时间（6s），普通提示 3.2s；悬停/聚焦暂停、离开按剩余续跑
  let remaining = action ? 6000 : 3200;
  let startedAt = 0;
  let timer = 0;
  let paused = false;
  let done = false;
  const close = () => {
    if (done) return; done = true;
    clearTimeout(timer);
    if (cancelCurrent === cancel) cancelCurrent = null;
    t.classList.remove('show'); setTimeout(() => t.remove(), 300);
  };
  const cancel = () => { // 被新 toast 替换：立即清计时与节点，不走退场动画
    if (done) return; done = true;
    clearTimeout(timer); t.remove();
  };
  cancelCurrent = cancel;
  const arm = () => { startedAt = Date.now(); timer = window.setTimeout(close, remaining); };
  const pause = () => {
    if (paused || done) return; paused = true;
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
    clearTimeout(timer);
  };
  const resume = () => { if (!paused || done) return; paused = false; arm(); };
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { action.fn(); close(); };
    let hovering = false, focused = false; // 悬停与聚焦任一在场即暂停，两者都离开才续跑
    b.addEventListener('pointerenter', () => { hovering = true; pause(); });
    b.addEventListener('pointerleave', () => { hovering = false; if (!focused) resume(); });
    b.addEventListener('focus', () => { focused = true; pause(); });
    b.addEventListener('blur', () => { focused = false; if (!hovering) resume(); });
    t.append(b);
  }
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  arm();
}
