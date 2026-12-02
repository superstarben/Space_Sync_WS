/* SMPS Lab — Service Worker
 *
 * 让「添加到桌面」后的应用在断网、飞行模式下也能完整打开。
 *
 * 策略：
 *   · 页面导航（HTML）—— network-first，2.5 s 内没响应就直接用缓存（弱网/断网秒开）。
 *   · 静态资源（CSS/JS/数据/图标）—— cache-first：命中即返回，没有再联网并回填。
 *
 * 站点是纯静态、零外部请求，所以不存在「旧数据」风险。
 * 更新方式：改动任何资源后把 VERSION 改一个值（例如 v0.4.0 → v0.4.1），
 * 浏览器下次打开会发现 sw.js 变了 → 装新 SW → 重新预缓存 → 旧缓存删除。
 */
const VERSION = 'smps-lab-v0.5.2';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/calc.js',
  './assets/js/plot.js',
  './assets/js/learn.js',
  './assets/js/sync.js',
  './assets/js/app.js',
  './assets/js/install.js',
  './assets/img/icon-180.png',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/icon-maskable-512.png',
  './data/topologies.js',
  './data/topologies-forward.js',
  './data/topologies-bridge.js',
  './data/formulas.js',
  './data/lessons.js'
];

const NAV_TIMEOUT = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // 站点没有任何跨域请求

  // 1) 页面导航：先联网（限时），失败或超时用缓存
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([
        fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('nav-timeout')), NAV_TIMEOUT))
      ]).catch(() =>
        caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || caches.match('./index.html'))
          .then((hit) => hit || new Response('离线，且缓存里没有页面。', {
            status: 503,
            headers: { 'content-type': 'text/plain; charset=utf-8' }
          }))
      )
    );
    return;
  }

  // 2) 静态资源：先缓存，未命中再联网并回填
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});

/* ===============================================================
   后台同步
   ---------------------------------------------------------------
   页面关掉以后，这里仍然会被浏览器唤醒：
     · sync 事件 —— 断网时页面注册的「等有网了帮我发一下」
     · periodicsync —— 已安装应用定期拉一次（Chromium 会按互动频率决定
       到底多久叫醒你，12 小时只是下限，别指望它准时）
   数据放在 IndexedDB：Service Worker 读不到 localStorage。
   =============================================================== */
const DB_NAME = 'smps-sync';
const ST_OUT = 'outbox', ST_META = 'meta', ST_IN = 'inbox';

function openIDB() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = () => {
      const d = rq.result;
      if (!d.objectStoreNames.contains(ST_OUT)) d.createObjectStore(ST_OUT, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(ST_META)) d.createObjectStore(ST_META, { keyPath: 'k' });
      if (!d.objectStoreNames.contains(ST_IN)) d.createObjectStore(ST_IN, { keyPath: 'id' });
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbAll = (db, n) => wrap(db.transaction(n, 'readonly').objectStore(n).getAll());
const idbGet = (db, n, k) => wrap(db.transaction(n, 'readonly').objectStore(n).get(k));
const idbPut = (db, n, v) => wrap(db.transaction(n, 'readwrite').objectStore(n).put(v));
const idbDel = (db, n, k) => wrap(db.transaction(n, 'readwrite').objectStore(n).delete(k));

async function flush() {
  const db = await openIDB();
  const cfgM = await idbGet(db, ST_META, 'cfg');
  const cfg = (cfgM && cfgM.v) || {};
  if (!cfg.url) return 'ok';          // 没配服务器，没什么可同步的

  const base = cfg.url.replace(/\/+$/, '');
  const headers = { 'content-type': 'application/json' };
  if (cfg.token) headers.authorization = 'Bearer ' + cfg.token;

  // 1) 把队列推上去
  const ops = await idbAll(db, ST_OUT);
  if (ops.length) {
    try {
      const r = await fetch(base + '/api/sync', {
        method: 'POST', headers, body: JSON.stringify({ dev: cfg.dev, ops })
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      await Promise.all(ops.map((o) => idbDel(db, ST_OUT, o.id)));
      await idbPut(db, ST_META, { k: 'lastPush', v: Date.now() });
    } catch (e) {
      return 'retry';               // 关键：让 sync 事件失败，浏览器才会带着退避策略重试
    }
  }

  // 2) 拉别人的操作，先塞进 inbox，等页面打开时再合并
  try {
    const lastM = await idbGet(db, ST_META, 'lastPull');
    const since = (lastM && lastM.v) || 0;
    const r = await fetch(base + '/api/sync?since=' + since + '&dev=' + encodeURIComponent(cfg.dev), { headers });
    if (r.ok) {
      const j = await r.json();
      const remote = (j.ops || []).filter((o) => o.dev !== cfg.dev);
      if (remote.length) {
        await Promise.all(remote.map((o) => idbPut(db, ST_IN, o)));
        const maxT = remote.reduce((a, o) => Math.max(a, o.t), since);
        await idbPut(db, ST_META, { k: 'lastPull', v: maxT });
      }
    }
  } catch (e) { /* 拉不到就算了，下次再说 */ }

  // 3) 通知还开着的窗口刷新进度
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  clients.forEach((c) => c.postMessage({ type: 'smps:synced' }));
  return 'ok';
}

self.addEventListener('sync', (e) => {
  if (e.tag !== 'smps-sync') return;
  // 失败必须让 promise 拒绝：只有 reject，浏览器才会保留这个 tag 并按退避策略重试；
  // 如果 resolve，Chrome 认为「同步完成」，直接把这个注册删掉，队列就永远躺在那儿了。
  e.waitUntil(flush().then((r) => {
    if (r === 'retry') throw new Error('smps-sync failed, retry later');
  }));
});

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'smps-pull') e.waitUntil(flush());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'smps:flush') e.waitUntil(flush());
});
