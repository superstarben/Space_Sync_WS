#!/usr/bin/env node
/* sync-server.mjs — 进度同步服务端（零依赖）
 *
 * 用法：
 *   node tools/sync-server.mjs                 # 端口 8787，令牌随机生成并打印
 *   node tools/sync-server.mjs 8787            # 指定端口
 *   SMPS_SYNC_TOKEN=mysecret node tools/sync-server.mjs
 *
 * 数据落在 <仓库根>/.smps-sync/sync-data.json（放在站点目录之外，
 * 否则静态服务器会把它当普通文件吐出去）。
 *
 * 接口：
 *   POST /api/sync        {dev, ops:[{id,qid,v,t}]}  → {ok, rev, added}
 *   GET  /api/sync?since=<ms>&dev=<id>               → {rev, ops:[...]}
 *   GET  /api/health                                 → {ok, rev, ops, devices}
 *
 * 鉴权：Authorization: Bearer <token>。这是给「自己的几台设备」用的，
 * 不是多用户系统 —— 没有账号、没有权限模型，别拿去给外人开。
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 8787);
const DATA_FILE = process.argv[3] || join(ROOT, '..', '.smps-sync', 'sync-data.json');
const TOKEN = process.env.SMPS_SYNC_TOKEN || randomBytes(9).toString('hex');

let state = { rev: 0, ops: [] };
try {
  if (existsSync(DATA_FILE)) {
    const j = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    if (j && Array.isArray(j.ops)) state = { rev: j.rev || j.ops.length, ops: j.ops };
  }
} catch (e) {
  console.warn('[sync] 数据文件读取失败，从空库开始：', e.message);
}

const seen = new Set(state.ops.map((o) => o.id));
let saveTimer = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      mkdirSync(dirname(DATA_FILE), { recursive: true });
      writeFileSync(DATA_FILE, JSON.stringify(state), 'utf8');
    } catch (e) {
      console.error('[sync] 写盘失败：', e.message);
    }
  }, 200);
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-max-age': '86400'
};

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { ...CORS, 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
  res.end(body);
}

function authed(req) {
  const h = req.headers.authorization || '';
  const got = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  return got && got === TOKEN;
}

function readBody(req, limit = 1 << 20) {
  return new Promise((ok, bad) => {
    let n = 0;
    const chunks = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > limit) { bad(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', bad);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return;
  }

  if (url.pathname === '/api/health') {
    const devs = new Set(state.ops.map((o) => o.dev));
    return send(res, 200, { ok: true, rev: state.rev, ops: state.ops.length, devices: devs.size });
  }

  if (!url.pathname.startsWith('/api/sync')) {
    return send(res, 404, { error: 'not found' });
  }

  if (!authed(req)) {
    return send(res, 401, { error: 'unauthorized — 需要 Authorization: Bearer <token>' });
  }

  // 推送
  if (req.method === 'POST') {
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: 'bad json' }); }
    if (!body || !Array.isArray(body.ops)) return send(res, 400, { error: 'expect {ops:[...]}' });

    let added = 0;
    for (const o of body.ops) {
      if (!o || typeof o.id !== 'string' || typeof o.qid !== 'string') continue;
      if (typeof o.t !== 'number') continue;
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      state.ops.push({ id: o.id, qid: o.qid, v: o.v ? 1 : 0, t: o.t, dev: String(o.dev || body.dev || '?') });
      added++;
    }
    if (added) { state.rev++; persist(); }
    return send(res, 200, { ok: true, rev: state.rev, added });
  }

  // 拉取
  if (req.method === 'GET') {
    const since = Number(url.searchParams.get('since') || 0) || 0;
    const ops = state.ops.filter((o) => o.t > since).sort((a, b) => a.t - b.t).slice(0, 5000);
    return send(res, 200, { rev: state.rev, ops });
  }

  return send(res, 405, { error: 'method not allowed' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  SMPS Lab 同步服务');
  console.log('  ' + '-'.repeat(52));
  console.log('  地址   http://127.0.0.1:' + PORT);
  console.log('  令牌   ' + TOKEN);
  console.log('  数据   ' + DATA_FILE);
  console.log('  已有   ' + state.ops.length + ' 条操作 / rev ' + state.rev);
  console.log('');
  console.log('  把这个地址和令牌填进「学习路径」页底部的同步卡片。');
  console.log('');
});
