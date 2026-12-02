/* build-standalone.mjs — 把多文件站点打包成单个 HTML
 *
 * 用途：手机上不方便部署服务器时，直接把 dist/smps-lab-standalone.html
 *       拷到手机（微信传给自己 / 数据线 / 云盘），用浏览器打开即可，
 *       不依赖网络、不依赖 Service Worker、不需要「添加到桌面」。
 *
 * 用法：node tools/build-standalone.mjs
 * 输出：dist/smps-lab-standalone.html
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'dist');
const OUT = join(OUT_DIR, 'smps-lab-standalone.html');

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const escapeScript = (js) => js.replace(/<\/script/gi, '<\\/script');

let html = read('index.html');
let cssCount = 0;
let jsCount = 0;
let bytes = 0;

// 1) 内联样式表
html = html.replace(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => {
  const css = read(href);
  bytes += Buffer.byteLength(css);
  cssCount++;
  return `<style>\n/* ==== ${href} ==== */\n${css}\n</style>`;
});

// 2) 内联脚本
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const js = read(src);
  bytes += Buffer.byteLength(js);
  jsCount++;
  return `<script>\n/* ==== ${src} ==== */\n${escapeScript(js)}\n</script>`;
});

// 3) 单文件形态下 manifest / Service Worker 无意义，去掉引用（注册脚本本身有协议判断，留着无害）
html = html.replace(/<link[^>]*rel="manifest"[^>]*>\s*/g, '');
html = html.replace(/<link[^>]*rel="apple-touch-icon"[^>]*>\s*/g, '');

// 4) 顶部加一行说明，方便日后认出这是什么文件
html = html.replace(
  '<!DOCTYPE html>',
  '<!DOCTYPE html>\n<!-- SMPS Lab 单文件离线版（由 tools/build-standalone.mjs 生成，勿直接编辑） -->'
);

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, html, 'utf8');

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(`内联 ${cssCount} 个样式表、${jsCount} 个脚本`);
console.log(`输出 ${OUT}`);
console.log(`体积 ${kb(Buffer.byteLength(html))}（其中内联资源 ${kb(bytes)}）`);
