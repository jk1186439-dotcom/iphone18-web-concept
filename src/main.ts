import './styles/tokens.css'; import './styles/base.css'; import './styles/layout.css';
import './styles/components.css'; import './styles/glass.css'; import './styles/motion.css';
import { init } from './app';
init();

// PWA 离线壳：仅生产注册（dev/E2E 非专项用例不干扰），load 后注册不阻塞首屏，失败静默降级
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(err => console.warn('SW 注册失败，离线能力不可用', err));
  });
}
