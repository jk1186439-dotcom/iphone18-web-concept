/* Phone 18 Concept 离线壳：导航 network-first（防旧版粘滞），同源静态 cache-first。
   改缓存逻辑/清单时 bump VERSION 触发 SW 更新；activate 保留上一版缓存，
   避免仍停留在旧页面的 hashed chunk 被清掉 404。不 skipWaiting：新版下次打开接管，不打断当前模拟。 */
const VERSION = 26;
const CACHE = `phone18-v${VERSION}`;
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    // 预缓存 hashed 资源：静态 sw.js 不知道构建文件名，解析 index.html 的 src/href 提取
    try {
      const html = await (await fetch('./index.html')).text();
      const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((m) => m[1]).filter((u) => u.includes('assets/'));
      await cache.addAll(assets);
    } catch { /* 解析失败不阻塞安装，静态资源走运行时缓存 */ }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => {
      const m = /^phone18-v(\d+)$/.exec(k);
      return m && Number(m[1]) < VERSION - 1; // 只清更旧的，保留上一版给未刷新旧页
    }).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 跨域直通
  if (request.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(request);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', res.clone());
        return res;
      } catch {
        return (await caches.match('./index.html', { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) {
      const cache = await caches.open(CACHE);
      cache.put(request, res.clone());
    }
    return res;
  })());
});
