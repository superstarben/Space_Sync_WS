#!/usr/bin/env node
/* check-sync.mjs — 后台同步自检（零依赖）
 *
 * 用法：node tools/check-sync.mjs
 *
 * 它做的是一整套真实链路：
 *   1. 起静态服务器 + 同步服务端
 *   2. 浏览器 A：配置同步 → 答对一道题 → 操作进队列 → 推到服务端
 *   3. 断网答题 → 队列留在 IndexedDB → 恢复网络 → 让 Service Worker 补发
 *   4. 浏览器 B（另一个 profile，等于另一台设备）：打开就拉到 A 的进度
 */
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 8125);
const SYNC_PORT = PORT + 1;
const BASE = `http://127.0.0.1:${PORT}/index.html`;
const SYNC = `http://127.0.0.1:${SYNC_PORT}`;
const TOKEN = process.env.SMPS_SYNC_TOKEN || 'check-' + randomBytes(4).toString('hex');
const DATA = join(tmpdir(), 'smps-sync-check', 'data-' + Date.now() + '.json');

const CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];
const BROWSER = process.env.BROWSER || CANDIDATES.find((p) => existsSync(p));
if (!BROWSER) { console.error('找不到 Edge / Chrome。'); process.exit(1); }

const out = [];
let failed = 0;
const ok = (label, cond, extra = '') => {
  if (!cond) failed++;
  out.push(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
};

/* ---------- 服务器 ---------- */
const staticSrv = spawn(process.execPath, [join(ROOT, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' });
const startSync = () => spawn(process.execPath, [join(ROOT, 'tools/sync-server.mjs'), String(SYNC_PORT), DATA], {
  stdio: 'ignore', env: { ...process.env, SMPS_SYNC_TOKEN: TOKEN }
});
let syncSrv = startSync();
async function waitSync(up) {
  for (let i = 0; i < 40; i++) {
    let alive = false;
    try { alive = (await fetch(SYNC + '/api/health')).ok; } catch { alive = false; }
    if (alive === up) return true;
    await sleep(150);
  }
  return false;
}
for (let i = 0; i < 40; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch { /* 等 */ }
  await sleep(150);
}

/* ---------- 一个浏览器实例 = 一台设备 ---------- */
async function launch(cdpPort, profile) {
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  const proc = spawn(BROWSER, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${cdpPort}`, 'about:blank'
  ], { stdio: 'ignore' });

  let ws = null, idc = 0;

  const rpc = (method, params = {}) => {
    const id = ++idc;
    return new Promise((res, rej) => {
      const onMsg = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id !== id) return;
        ws.removeEventListener('message', onMsg);
        m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result);
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).ok) break; } catch { /* 等 */ }
    await sleep(200);
  }

  async function open(url) {
    const t = await (await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json();
    ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    await rpc('Page.enable');
    await rpc('Runtime.enable');
    return t.id;
  }

  async function ev(expression) {
    const r = await rpc('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }

  return { proc, open, ev, rpc, nav: (u) => rpc('Page.navigate', { url: u }), reload: () => rpc('Page.reload', { ignoreCache: false }), kill: () => proc.kill() };
}

const CFG = `localStorage.setItem('smps.sync', JSON.stringify({url:${JSON.stringify(SYNC)},token:${JSON.stringify(TOKEN)},dev:DEVID}))`;
const IDB_DUMP = `(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('smps-sync', 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = (n) => new Promise((res, rej) => { const r = db.transaction(n, 'readonly').objectStore(n).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const out = await all('outbox').catch(() => []);
  const inbox = await all('inbox').catch(() => []);
  return JSON.stringify({ out: out.length, inbox: inbox.length });
})()`;

const PROFILE_A = join(tmpdir(), 'smps-sync-prof-a');
const PROFILE_B = join(tmpdir(), 'smps-sync-prof-b');
let A = null, B = null;

try {
  /* ============ 设备 A ============ */
  A = await launch(PORT + 100, PROFILE_A);
  await A.open(BASE);
  await sleep(1200);

  const hasSync = await A.ev(`'SyncManager' in window`);
  ok('浏览器支持 Background Sync', hasSync === true, 'SyncManager=' + hasSync);

  await A.ev(CFG.replace('DEVID', `'devA'`));
  await A.reload();               // 只有整页重新加载，sync.js 才会读到新配置
  await sleep(1500);
  await A.nav(BASE + '#/lesson/l1');
  await sleep(1500);

  // 答对 q101（B 选项 ≈21%）
  await A.ev(`document.querySelector('.q-card[data-q="q101"] .q-opt[data-i="1"]').click()`);
  await sleep(2000);

  let h = await (await fetch(SYNC + '/api/health')).json();
  ok('前台答题后即时推送', h.ops >= 1, 'ops=' + h.ops);

  const queue0 = JSON.parse(await A.ev(IDB_DUMP));
  ok('推送成功后队列清空', queue0.out === 0, 'outbox=' + queue0.out);

  /* ---------- 服务端不可达 → 队列留在本地 ---------- */
  syncSrv.kill();
  await waitSync(false);
  await sleep(400);

  await A.ev(`document.querySelector('.q-card[data-q="q102"] .q-opt[data-i="2"]').click()`);
  await sleep(1200);

  const queue1 = JSON.parse(await A.ev(IDB_DUMP));
  ok('服务端不可达时操作进 IndexedDB 队列', queue1.out >= 1, 'outbox=' + queue1.out);

  const tags = await A.ev(`(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!reg || !reg.sync) return 'no-syncmanager';
    for (let i = 0; i < 20; i++) {
      const t = await reg.sync.getTags().catch(() => []);
      if (t.includes('smps-sync')) return JSON.stringify(t);
      await new Promise((r) => setTimeout(r, 200));
    }
    const cur = await reg.sync.getTags().catch(() => []);
    let probe = '';
    try { await reg.sync.register('smps-probe'); probe = 'manual-ok'; }
    catch (e) { probe = 'manual-fail:' + e.name + ':' + e.message; }
    return 'empty tags=' + JSON.stringify(cur) + ' ' + probe;
  })()`);
  ok('写队列时注册了后台同步任务', /smps-sync/.test(String(tags)), 'tags=' + tags);

  /* ---------- 服务端恢复 → SW 补发 ---------- */
  syncSrv = startSync();
  await waitSync(true);
  await sleep(400);

  const flushed = await A.ev(`(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return 'no-reg';
    const sw = reg.active || reg.waiting || reg.installing;
    if (!sw) return 'no-sw';
    sw.postMessage({ type: 'smps:flush' });
    return 'sent';
  })()`);
  await sleep(2500);

  const queue2 = JSON.parse(await A.ev(IDB_DUMP));
  h = await (await fetch(SYNC + '/api/health')).json();
  ok('Service Worker 后台补发成功', queue2.out === 0 && h.ops >= 2, `outbox=${queue2.out} ops=${h.ops} sw=${flushed}`);

  /* ============ 设备 B ============ */
  B = await launch(PORT + 200, PROFILE_B);
  await B.open(BASE);
  await sleep(1000);
  await B.ev(CFG.replace('DEVID', `'devB'`));
  await B.reload();
  await sleep(1200);
  await B.nav(BASE + '#/learn');
  await sleep(3000);

  const stat = await B.ev(`(document.querySelector('.lp-stat') || {}).textContent || ''`);
  ok('另一台设备拉到进度', /答对\s*1\s*\/\s*50/.test(stat.replace(/\s+/g, ' ')), stat.trim().replace(/\s+/g, ' '));

  const card = await B.ev(`(document.querySelector('.lp-card') || {}).className || ''`);
  ok('拉到的题在路径卡片上生效', /done|doing/.test(card), 'class=' + card);

  const bQueue = JSON.parse(await B.ev(IDB_DUMP));
  ok('拉取后收件箱已清空', bQueue.inbox === 0, 'inbox=' + bQueue.inbox);

} catch (e) {
  failed++;
  out.push('ERROR ' + e.message);
} finally {
  if (A) A.kill();
  if (B) B.kill();
  staticSrv.kill();
  try { syncSrv.kill(); } catch { /* ignore */ }
  await sleep(800);
  try { rmSync(PROFILE_A, { recursive: true, force: true }); } catch { /* ignore */ }
  try { rmSync(PROFILE_B, { recursive: true, force: true }); } catch { /* ignore */ }
  console.log('');
  console.log('  同步自检 · ' + BASE);
  console.log('  ' + '-'.repeat(52));
  for (const l of out) console.log('  ' + l);
  console.log('');
  console.log(failed === 0 ? '  全部通过 ✓' : `  ${failed} 项未通过 ✗`);
  console.log('');
  process.exit(failed === 0 ? 0 : 1);
}
