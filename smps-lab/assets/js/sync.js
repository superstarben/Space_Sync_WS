/* ===========================================================
   sync.js — 多设备进度同步
   设计要点（为什么这样写）：
   1) Service Worker 读不到 localStorage，所以待发操作必须同时写进
      IndexedDB —— 页面关掉以后，后台同步只能从 IDB 取数据。
   2) 同步单位是「操作」（qid + 对错 + 时间戳），不是整份状态。
      追加 + 按时间戳取最新，天然处理两台设备同时答题的冲突。
   3) 后台由 SW 负责（sync / periodicsync），页面只负责入队与呈现。
   =========================================================== */
(function () {
  'use strict';
  var S = window.SMPS;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var CFG_KEY = 'smps.sync';
  var DB_NAME = 'smps-sync';
  var DB_VER = 1;
  var ST_OUT = 'outbox', ST_META = 'meta', ST_IN = 'inbox';

  /* ---------------- 配置 ---------------- */
  var cfg = { url: '', token: '', dev: '' };
  try {
    var raw = localStorage.getItem(CFG_KEY);
    if (raw) {
      var o = JSON.parse(raw) || {};
      cfg.url = o.url || ''; cfg.token = o.token || ''; cfg.dev = o.dev || '';
    }
  } catch (e) { }
  if (!cfg.dev) cfg.dev = 'd' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { }
    // SW 也要读，镜像一份到 IDB
    return put(ST_META, { k: 'cfg', v: { url: cfg.url, token: cfg.token, dev: cfg.dev } }).catch(function () { });
  }

  /* ---------------- IndexedDB ---------------- */
  var _dbp = null;
  function idb() {
    if (_dbp) return _dbp;
    _dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no-idb')); return; }
      var rq = indexedDB.open(DB_NAME, DB_VER);
      rq.onupgradeneeded = function () {
        var d = rq.result;
        if (!d.objectStoreNames.contains(ST_OUT)) d.createObjectStore(ST_OUT, { keyPath: 'id' });
        if (!d.objectStoreNames.contains(ST_META)) d.createObjectStore(ST_META, { keyPath: 'k' });
        if (!d.objectStoreNames.contains(ST_IN)) d.createObjectStore(ST_IN, { keyPath: 'id' });
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('idb-fail')); };
    });
    return _dbp;
  }
  function wrap(r) {
    return new Promise(function (res, rej) {
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function store(name, mode) {
    return idb().then(function (d) { return d.transaction(name, mode).objectStore(name); });
  }
  function put(name, v) { return store(name, 'readwrite').then(function (s) { return wrap(s.put(v)); }); }
  function get(name, k) { return store(name, 'readonly').then(function (s) { return wrap(s.get(k)); }); }
  function all(name) { return store(name, 'readonly').then(function (s) { return wrap(s.getAll()); }); }
  function del(name, k) { return store(name, 'readwrite').then(function (s) { return wrap(s.delete(k)); }); }

  /* ---------------- 入队 ---------------- */
  var seq = 0;
  function queue(qid, v, t) {
    var op = { id: cfg.dev + '-' + (t || Date.now()) + '-' + (++seq), qid: qid, v: v ? 1 : 0, t: t || Date.now(), dev: cfg.dev };
    return put(ST_OUT, op).then(function () {
      paint();
      schedule();
      return op;
    }).catch(function () { });
  }

  /* ---------------- 网络 ---------------- */
  function api(path) {
    var base = cfg.url.replace(/\/+$/, '');
    return base + path;
  }
  function headers() {
    var h = { 'content-type': 'application/json' };
    if (cfg.token) h.authorization = 'Bearer ' + cfg.token;
    return h;
  }

  function push() {
    if (!cfg.url) return Promise.resolve({ skipped: 'no-url' });
    return all(ST_OUT).then(function (ops) {
      if (!ops.length) return { pushed: 0 };
      return fetch(api('/api/sync'), {
        method: 'POST', headers: headers(), mode: 'cors',
        body: JSON.stringify({ dev: cfg.dev, ops: ops })
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        return Promise.all(ops.map(function (o) { return del(ST_OUT, o.id); }))
          .then(function () { return touch('lastPush'); })
          .then(function () { return { pushed: ops.length, rev: j.rev }; });
      });
    }).catch(function (e) { return { error: String(e.message || e) }; });
  }

  function pull() {
    if (!cfg.url) return Promise.resolve({ skipped: 'no-url' });
    return get(ST_META, 'lastPull').then(function (m) {
      var since = (m && m.v) || 0;
      return fetch(api('/api/sync?since=' + since + '&dev=' + encodeURIComponent(cfg.dev)), { headers: headers(), mode: 'cors' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          var ops = (j.ops || []).filter(function (o) { return o.dev !== cfg.dev; });
          if (!ops.length) return { applied: 0 };
          var maxT = ops.reduce(function (a, o) { return Math.max(a, o.t); }, since);
          return Promise.all(ops.map(function (o) { return put('inbox', o); }))
            .then(function () { return touch('lastPull', maxT); })
            .then(applyInbox);
        });
    }).catch(function (e) { return { error: String(e.message || e) }; });
  }

  function touch(k, v) { return put(ST_META, { k: k, v: v == null ? Date.now() : v }); }

  /* ---------------- 应用远端操作 ---------------- */
  function applyInbox() {
    return all('inbox').then(function (ops) {
      if (!ops.length) return { applied: 0 };
      var changed = S.learn.applyRemote ? S.learn.applyRemote(ops) : 0;
      return Promise.all(ops.map(function (o) { return del('inbox', o.id); })).then(function () {
        paint();
        if (changed) refreshView();
        return { applied: ops.length, changed: changed };
      });
    }).catch(function () { return { applied: 0 }; });
  }

  function refreshView() {
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;   // 别打断正在输入的人
    if (S.app && S.app.refresh) S.app.refresh();
  }

  /* ---------------- 调度：前台立即推，后台交给 SW ---------------- */
  function schedule() {
    if (!cfg.url) return;
    if (navigator.onLine === false) { registerSync(); return; }
    push().then(function (r) {
      if (r && r.error) { registerSync(); return; }
      return pull();
    });
  }

  function registerSync() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg.sync && reg.sync.register) return reg.sync.register('smps-sync');
      return null;
    }).catch(function () { });
  }

  function registerPeriodic() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg.periodicSync && reg.periodicSync.register) {
        return reg.periodicSync.register('smps-pull', { minInterval: 12 * 60 * 60 * 1000 })
          .catch(function () { });
      }
      return null;
    }).catch(function () { });
  }

  /* ---------------- 状态 ---------------- */
  var last = { pending: 0, lastPush: 0, lastPull: 0 };

  function status() {
    return Promise.all([all(ST_OUT).catch(function () { return []; }), get(ST_META, 'lastPush').catch(function () { }), get(ST_META, 'lastPull').catch(function () { })])
      .then(function (a) {
        last.pending = a[0].length;
        last.lastPush = (a[1] && a[1].v) || 0;
        last.lastPull = (a[2] && a[2].v) || 0;
        return {
          pending: last.pending, lastPush: last.lastPush, lastPull: last.lastPull,
          online: navigator.onLine !== false, on: !!cfg.url,
          supported: !!(navigator.serviceWorker && 'SyncManager' in window),
          url: cfg.url
        };
      });
  }

  function ago(t) {
    if (!t) return '—';
    var d = Date.now() - t;
    if (d < 60000) return '刚刚';
    if (d < 3600000) return Math.round(d / 60000) + ' 分钟前';
    if (d < 86400000) return Math.round(d / 3600000) + ' 小时前';
    return Math.round(d / 86400000) + ' 天前';
  }

  /* ---------------- UI ---------------- */
  function cardHTML() {
    var url = cfg.url || '';
    return '<div class="card sync-card" id="syncCard"><div class="card-h"><h2>同步到多台设备</h2>'
      + '<span class="badge" id="syncBadge">' + (cfg.url ? '已配置' : '未开启') + '</span></div>'
      + '<p class="muted" style="margin:-4px 0 14px;font-size:13px">'
      + '填上自建同步服务器地址，答完题会自动排队；断网时队列留在浏览器里，等联网后由 Service Worker 在后台补发。'
      + '不填也能用，进度只存在本机。</p>'
      + '<div class="sync-row"><label>服务器</label><input type="text" id="syncUrl" placeholder="https://sync.example.com" value="' + url.replace(/"/g, '&quot;') + '"></div>'
      + '<div class="sync-row"><label>令牌</label><input type="text" id="syncToken" placeholder="服务端启动时打印的 token" value="' + (cfg.token || '').replace(/"/g, '&quot;') + '"></div>'
      + '<div class="sync-row sync-dev"><label>本机 ID</label><code id="syncDev">' + cfg.dev + '</code></div>'
      + '<div class="sync-act"><button class="btn primary" id="syncSave">保存并同步</button>'
      + '<button class="btn ghost" id="syncNow">立即同步</button>'
      + '<button class="btn ghost" id="syncOff">断开</button>'
      + '<span class="sync-state" id="syncState">—</span></div>'
      + '<div class="sync-hint" id="syncHint"></div></div>';
  }

  function bindCard(root) {
    var card = $('#syncCard', root);
    if (!card) return;

    function say(t, cls) {
      var s = $('#syncState', card);
      s.textContent = t;
      s.className = 'sync-state' + (cls ? ' ' + cls : '');
    }

    $('#syncSave', card).onclick = function () {
      cfg.url = ($('#syncUrl', card).value || '').trim();
      cfg.token = ($('#syncToken', card).value || '').trim();
      saveCfg().then(function () {
        bump();
        if (!cfg.url) { say('未配置服务器', 'dim'); return; }
        say('同步中…');
        push().then(function (r) {
          if (r.error) { say('失败：' + r.error, 'bad'); return; }
          return pull().then(function (p) {
            if (p.error) { say('拉取失败：' + p.error, 'bad'); return; }
            say('已同步' + (r.pushed ? ' · 上传 ' + r.pushed : '') + (p.applied ? ' · 收到 ' + p.applied : ''), 'ok');
            registerPeriodic();
          });
        });
      });
    };

    $('#syncNow', card).onclick = function () {
      if (!cfg.url) { say('先填服务器地址', 'bad'); return; }
      say('同步中…');
      push().then(function (r) {
        if (r.error) { say('失败：' + r.error, 'bad'); return; }
        pull().then(function (p) {
          if (p.error) { say('拉取失败：' + p.error, 'bad'); return; }
          say('已同步 · 上传 ' + (r.pushed || 0) + ' · 收到 ' + (p.applied || 0), 'ok');
        });
      });
    };

    $('#syncOff', card).onclick = function () {
      cfg.url = ''; cfg.token = '';
      $('#syncUrl', card).value = ''; $('#syncToken', card).value = '';
      saveCfg().then(function () { bump(); say('已断开，进度只留本机', 'dim'); });
    };

    var hint = $('#syncHint', card);
    if (!('SyncManager' in window)) {
      hint.innerHTML = '⚠ 这个浏览器不支持 Background Sync（Safari / Firefox）。同步仍然可用，但只在页面打开时进行。';
    } else if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      hint.innerHTML = '✓ 支持后台同步：关掉页面后，断网期间的操作仍会在联网时补发。';
    } else {
      hint.innerHTML = '⚠ 当前不是 https，Service Worker 不会注册，后台同步不可用。';
    }

    bump();
  }

  function bump() {
    var b = $('#syncBadge');
    if (b) { b.textContent = cfg.url ? '已配置' : '未开启'; b.className = 'badge ' + (cfg.url ? 'acc' : ''); }
  }

  function paint() {
    var s = $('#syncState');
    if (!s) return;
    status().then(function (st) {
      s.textContent = (st.on ? (st.pending ? '待发 ' + st.pending + ' 条' : '队列空') : '未开启') + ' · 上次 ' + ago(st.lastPush || st.lastPull);
      s.className = 'sync-state ' + (st.pending ? 'warn' : st.on ? 'ok' : 'dim');
    });
  }

  /* ---------------- 启动 ---------------- */
  function start() {
    if (!cfg.url) return;
    saveCfg();
    applyInbox().then(function () { return pull(); }).then(function () {
      return status();
    }).then(function (st) {
      if (st.pending) schedule();
      registerPeriodic();
    });

    window.addEventListener('online', function () { schedule(); });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) applyInbox().then(pull);
    });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'smps:synced') applyInbox();
      });
    }
  }

  S.sync = {
    queue: queue, push: push, pull: pull, status: status,
    cardHTML: cardHTML, bindCard: bindCard, start: start,
    cfg: function () { return cfg; },
    save: saveCfg,
    supported: function () { return !!(window.SyncManager || ('serviceWorker' in navigator)); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
