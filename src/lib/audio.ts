import { blipGain } from './state';
let ctx: AudioContext | null = null;
let vol = 46; // 与控制中心音量同步（载入/滑杆/重置时 setBlipVolume），vol=0 静音
export function setBlipVolume(v: number) { vol = Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 46; }
export function blip(enabled: boolean, freq = 660) {
  const gain = blipGain(vol);
  if (!enabled || gain <= 0) return; // 音效关或音量 0 均不播，单一判断
  try {
    ctx ??= new AudioContext(); // 仅在用户手势触发的 blip 内创建，载入时不建
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(.06 * gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .15);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .16);
  } catch { /* 无 WebAudio 环境容错 */ }
}
