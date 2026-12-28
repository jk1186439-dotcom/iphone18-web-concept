export interface EcoState { eco: boolean; low: number; high: number }
// 迟滞纯函数：连续 2 个窗口 fps<30 开 eco，连续 2 个窗口 fps>50 恢复；30-50 为滞回带并清计数
export function nextEcoState(s: EcoState, fps: number): EcoState {
  if (!Number.isFinite(fps) || fps < 0) return s;
  if (fps < 30) { const low = s.low + 1; return { eco: s.eco || low >= 2, low, high: 0 }; }
  if (fps > 50) { const high = s.high + 1; return { eco: s.eco && high < 2, low: 0, high }; }
  return { eco: s.eco, low: 0, high: 0 };
}
export function watchFps(onChange: (eco: boolean) => void) {
  let frames = 0, start = performance.now(), raf = 0, dead = false;
  let state: EcoState = { eco: false, low: 0, high: 0 };
  const resetWindow = () => { frames = 0; start = performance.now(); state = { eco: state.eco, low: 0, high: 0 }; };
  const onVis = () => { if (!document.hidden) resetWindow(); }; // 回前台丢弃跨隐藏窗口，防 fps 稀释误开 eco
  document.addEventListener('visibilitychange', onVis);
  const loop = (t: number) => {
    if (dead) return;
    if (!document.hidden) {
      frames++;
      if (t - start >= 2000) {
        const fps = frames / ((t - start) / 1000);
        const next = nextEcoState(state, fps);
        if (next.eco !== state.eco) onChange(next.eco);
        state = next; frames = 0; start = t;
      }
    } else resetWindow();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => { dead = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); };
}
export const swipeDir=(dx:number,dy:number,threshold=48)=> Math.abs(dx)>Math.abs(dy)?(dx>threshold?'right':dx<-threshold?'left':null):(dy>threshold?'down':dy<-threshold?'up':null);
export const longPressMs=450;
