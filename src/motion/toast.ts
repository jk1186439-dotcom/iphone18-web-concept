export function toast(msg: string, action?: { label: string; fn: () => void }) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span></span>`;
  t.querySelector('span')!.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { action.fn(); t.remove(); };
    t.append(b);
  }
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  // 带撤销动作的 toast 给足操作时间（6s），普通提示 3.2s
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, action ? 6000 : 3200);
}
