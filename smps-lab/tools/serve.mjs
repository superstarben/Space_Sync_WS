#!/usr/bin/env node
/* ===========================================================
   serve.mjs — 零依赖本地预览服务器
   用法：node tools/serve.mjs [端口]        默认 8080
   仅用于本地预览；本页也可直接双击 index.html 打开。
   =========================================================== */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
// 第二个参数可指定根目录：用来模拟「站点挂在子路径下」，例如
//   node tools/serve.mjs 8080 ..      → http://127.0.0.1:8080/smps-lab/
const ROOT = process.argv[3] ? resolve(process.argv[3]) : DEFAULT_ROOT;
const PORT = Number(process.argv[2] || process.env.PORT || 8080);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let p = decodeURIComponent(url.pathname);
    if (p === '/' || p === '') p = '/index.html';

    // 防目录穿越：规范化后必须仍在 ROOT 之内
    const target = normalize(join(ROOT, p));
    if (target !== ROOT && !target.startsWith(ROOT + sep)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('403 Forbidden');
    }

    // 目录 → 取里面的 index.html（和 GitHub Pages 等静态托管的行为一致，
    // 否则预缓存里的 './' 在子路径下会 404，Service Worker 装不上）
    let file = target;
    let body;
    try {
      body = await readFile(file);
    } catch (err) {
      if (err.code === 'EISDIR') {
        file = join(target, 'index.html');
        body = await readFile(file);
      } else {
        throw err;
      }
    }
    res.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache'
    });
    res.end(body);
  } catch (err) {
    const code = err.code === 'ENOENT' || err.code === 'EISDIR' ? 404 : 500;
    res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(code === 404 ? '404 Not Found' : '500 ' + err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  SMPS Lab · 本地预览已启动');
  console.log('  → http://127.0.0.1:' + PORT + '/');
  console.log('  → http://127.0.0.1:' + PORT + '/#/topology/buck');
  console.log('');
  console.log('  Ctrl+C 停止。根目录：' + ROOT);
  console.log('');
});
