/* ============================================================
   家庭小药箱 — Service Worker
   缓存策略：静态资源 Cache First · HTML Network First
   ============================================================ */

const CACHE_NAME = 'mc-cache-v1.0.0';

// 需要预缓存的静态资源
const STATIC_ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/storage.js',
  './js/ui.js',
  './manifest.json'
];

// -------- 安装：预缓存静态资源 --------
self.addEventListener('install', (event) => {
  console.log('📦 SW: 正在安装...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('📦 SW: 预缓存静态资源');
        return cache.addAll(STATIC_ASSETS).catch(err => {
          console.warn('SW: 部分资源缓存失败（非致命）', err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

// -------- 激活：清理旧缓存 --------
self.addEventListener('activate', (event) => {
  console.log('✅ SW: 已激活');
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME)
          .map(key => {
            console.log('🗑 SW: 清理旧缓存', key);
            return caches.delete(key);
          })
      );
    }).then(() => self.clients.claim())
  );
});

// -------- 拦截请求 --------
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 跳过非 GET 请求
  if (request.method !== 'GET') return;

  // 跳过 Chrome 扩展请求
  if (!request.url.startsWith('http')) return;

  const url = new URL(request.url);

  // HTML 文件：Network First（确保获取最新版本）
  if (request.destination === 'document' || url.pathname.endsWith('.html')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // 静态资源：Cache First（CSS/JS/JSON/图标）
  if (
    request.destination === 'style' ||
    request.destination === 'script' ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // 其他请求：Network First 降级到缓存
  event.respondWith(networkFirst(request));
});

// -------- 策略：Cache First --------
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    // 离线且无缓存，返回空响应
    return new Response('离线不可用', { status: 503 });
  }
}

// -------- 策略：Network First --------
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response('离线不可用', { status: 503 });
  }
}
