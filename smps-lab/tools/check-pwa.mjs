#!/usr/bin/env node
/* check-pwa.mjs — PWA 自检（零依赖）
 *
 * 用法：node tools/check-pwa.mjs
 *
 * 它会：
 *   1. 起一个本地服务器（默认 8124）
 *   2. 用 Edge/Chrome 无头模式 + CDP 打开站点
 *   3. 检查 manifest 是否可解析、是否满足安装条件、Service Worker 是否激活、预缓存条目数
 *   4. 关掉服务器后重新加载页面，确认离线仍能完整打开
 *
 * 需要本机装有 Edge 或 Chrome；找不到会直接报错退出。
 */
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 8124);
/* 第二个参数可传子路径，用来验证「站点挂在 /仓库名/ 下」的部署（GitHub Pages 项目站点）。
 *   node tools/check-pwa.mjs 8124 /smps-lab/
 * 此时服务器根目录上移一层，站点实际位于 http://127.0.0.1:8124/smps-lab/ */
const SUB = (process.argv[3] || '').replace(/^\/+|\/+$/g, '');
const SERVE_ROOT = SUB ? resolve(ROOT, '..') : ROOT;
const PREFIX = SUB ? `/${SUB}/` : '/';
const CDP_PORT = PORT + 100;
/* 也可以用环境变量直接验证线上站点（会跳过离线那一组，因为没法在远端断网）：
 *   SMPS_PWA_URL=https://user.github.io/repo/ node tools/check-pwa.mjs */
const EXTERNAL = (process.env.SMPS_PWA_URL || '').replace(/\/+$/, '');
const BASE = EXTERNAL ? EXTERNAL + '/' : `http://127.0.0.1:${PORT}${PREFIX}`;
const PROFILE = join(tmpdir(), 'smps-pwa-check-profile');

const CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];
const BROWSER = process.env.BROWSER || CANDIDATES.find((p) => existsSync(p));
if (!BROWSER) {
  console.error('找不到 Edge / Chrome，可用环境变量 BROWSER 指定可执行文件路径。');
  process.exit(1);
}

const out = [];
let failed = 0;
const ok = (label, cond, extra = '') => {
  if (!cond) failed++;
  out.push(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
};

/* ---------- 1. 本地服务器（验证线上站点时跳过） ---------- */
const server = EXTERNAL ? null : spawn(process.execPath, [join(ROOT, 'tools/serve.mjs'), String(PORT), SERVE_ROOT], { stdio: 'ignore' });
for (let i = 0; !EXTERNAL && i < 40; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch { /* 还没起来 */ }
  await sleep(150);
}

/* ---------- 2. 浏览器 ---------- */
const browser = spawn(BROWSER, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${CDP_PORT}`, 'about:blank'
], { stdio: 'ignore' });

let ws = null;
let idc = 0;
function rpc(method, params = {}) {
  const id = ++idc;
  return new Promise((resolve, reject) => {
    const onMsg = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id !== id) return;
      ws.removeEventListener('message', onMsg);
      m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result);
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalIn(expression, timeoutMs = 20000) {
  const r = await rpc('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: timeoutMs });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function openPage(url) {
  const t = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  await rpc('Page.enable');
  await rpc('Runtime.enable');
  return t.id;
}

try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).ok) break; } catch { /* 等 */ }
    await sleep(200);
  }

  const target = await openPage(BASE + 'index.html');
  await sleep(4000);   // 留时间给 SW 安装（真实时间）

  const brand = await evalIn(`document.querySelector('.brand b')?.textContent || ''`);
  ok('页面可打开', brand === 'SMPS Lab', 'brand=' + brand);

  const man = await rpc('Page.getAppManifest');
  ok('manifest 可解析', !!man.url && !(man.errors || []).length, 'errors=' + JSON.stringify(man.errors || []));

  try {
    const inst = await rpc('Page.getInstallabilityErrors');
    const errs = (inst.installabilityErrors || []).map((e) => e.errorId);
    ok('满足安装条件', errs.length === 0, 'errors=' + JSON.stringify(errs));
  } catch {
    out.push('SKIP  安装条件检查（当前浏览器不支持该 CDP 命令）');
  }

  const sw = await evalIn(`
    (async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return JSON.stringify({ ok: false });
      const ready = await Promise.race([
        navigator.serviceWorker.ready.then(() => true),
        new Promise((r) => setTimeout(() => r(false), 8000))
      ]);
      let entries = 0;
      for (const k of await caches.keys()) entries += (await (await caches.open(k)).keys()).length;
      return JSON.stringify({ ok: true, ready, state: reg.active?.state || null, entries });
    })()
  `);
  const swObj = JSON.parse(sw);
  ok('Service Worker 已激活', swObj.ok && swObj.ready && swObj.state === 'activated', 'state=' + swObj.state);
  ok('预缓存已填充', swObj.entries >= 18, 'entries=' + swObj.entries);

  /* ---------- 3. 断网（验证线上站点时跳过：远端没法真的断掉） ---------- */
  if (EXTERNAL) {
    out.push('SKIP  断网测试（验证线上站点时不可用，请本地跑一遍完整版）');
  } else {
    server.kill();
    await sleep(600);
    await rpc('Page.navigate', { url: BASE + 'index.html' });
    await sleep(2500);

    const offline = await evalIn(`
      (async () => {
        const len = (document.querySelector('#app') || {}).innerHTML?.length || 0;
        const nav = document.querySelectorAll('.nav a').length;
        const r = await fetch('./assets/js/calc.js', { cache: 'no-store' }).catch(() => null);
        return JSON.stringify({ len, nav, js: r ? r.status : 'network-error' });
      })()
    `);
    const off = JSON.parse(offline);
    ok('关掉服务器后仍能打开', off.len > 1000, 'app 内容长度=' + off.len);
    ok('离线时导航完整', off.nav >= 7, 'nav=' + off.nav);
    ok('离线时脚本可读', off.js === 200, 'calc.js → ' + off.js);
  }

  ws.close();
  await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target}`).catch(() => {});
} catch (e) {
  failed++;
  out.push('ERROR ' + e.message);
} finally {
  browser.kill();
  if (server) server.kill();
  await sleep(700);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch { /* Windows 上可能被占用，忽略 */ }
  console.log('');
  console.log('  PWA 自检 · ' + BASE);
  console.log('  ' + '-'.repeat(52));
  for (const line of out) console.log('  ' + line);
  console.log('');
  console.log(failed === 0 ? '  全部通过 ✓' : `  ${failed} 项未通过 ✗`);
  console.log('');
  process.exit(failed === 0 ? 0 : 1);
}
