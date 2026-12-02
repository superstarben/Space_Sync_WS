/* 安装引导 · 全屏开关 · Service Worker 注册
 *
 * 手机上装 PWA 常见的问题，这里逐一处理：
 *   1) 点了「安装」没反应 —— prompt() 失败或被浏览器吞掉时，不再静默消失，
 *      而是换成手动操作指引，告诉用户到底该点哪儿。
 *   2) 关掉后又反复弹 —— 用 localStorage['smps.ih'] 记住状态：
 *      'off'  = 用户主动关过（或取消了系统弹窗），不再打扰；
 *      'done' = 已经以独立窗口跑起来了，永久静默。
 *   3) 装完还有地址栏 —— 说明装成了普通书签（浏览器菜单里的「添加到主屏幕」
 *      在没有 PWA 支持的环境下只会建快捷方式）。指引里直接写明各平台
 *      正确的安装入口，以及「菜单里只有添加书签 = 这个浏览器不支持安装」。
 *   4) 华为浏览器根本不支持安装 —— 除了说明原因，还提供一个替代方案：
 *      顶栏的「全屏」按钮，点一下就能把地址栏藏掉，体验接近独立窗口。
 */
(function () {
  'use strict';

  var hint = document.getElementById('installHint');
  var btn = document.getElementById('installBtn');
  var close = document.getElementById('installX');
  var txt = document.getElementById('ihTxt');
  var fsBtn = document.getElementById('fsBtn');

  var KEY = 'smps.ih';
  var deferred = null;
  var manual = false;
  var ua = navigator.userAgent || '';

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function mq(q) { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } }

  function isStandalone() {
    if (mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)') || mq('(display-mode: minimal-ui)')) return true;
    if (navigator.standalone === true) return true;               // iOS Safari
    return /^android-app:/.test(document.referrer || '');         // Android TWA
  }
  function isIOS() { return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); }
  function isAndroid() { return /Android/.test(ua); }
  function isHuawei() { return /HuaweiBrowser|Huawei/i.test(ua); }

  function tips() {
    if (isHuawei()) {
      return '华为浏览器不支持把网页装成应用（菜单里只有「添加到书签」，装出来就是带地址栏的快捷方式）。<br>' +
             '两个替代方案：点右上角 <b>⛶</b> 进全屏（地址栏就没有了）；或装 <b>Microsoft Edge</b>（华为应用市场有）后用 Edge 打开再装。';
    }
    if (isIOS()) {
      return '在 <b>Safari</b> 里点底部 <b>分享</b> 图标 → <b>添加到主屏幕</b>。<br>' +
             '必须用 Safari：Chrome / 微信里加出来的只是书签，会有地址栏。';
    }
    if (isAndroid()) {
      return '点浏览器右上角 <b>⋮</b> → <b>安装应用</b>（有的版本写「添加到主屏幕」）。<br>' +
             '如果菜单里只有「添加书签」、没有「安装」——说明这个浏览器不支持安装，请换 <b>Chrome</b> 或 <b>Edge</b> 打开再装。';
    }
    return '点地址栏右侧的 <b>安装</b> 图标（屏幕加箭头），或浏览器菜单 → <b>安装 SMPS Lab</b>。';
  }

  function hide() { if (hint) hint.classList.remove('show'); }

  function showManual() {
    if (!hint) return;
    if (!manual) {
      manual = true;
      if (txt) txt.innerHTML = tips();
      hint.classList.add('manual');
    }
    hint.classList.add('show');
  }

  /* ---------- 全屏：给不支持安装的浏览器留一条「无地址栏」的退路 ---------- */

  function fsActive() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }

  function fsLabel() {
    if (!fsBtn) return;
    fsBtn.textContent = fsActive() ? '⤡' : '⛶';
    fsBtn.title = fsActive() ? '退出全屏' : '全屏（隐藏地址栏）';
  }

  if (fsBtn && (document.fullscreenEnabled || document.webkitFullscreenEnabled) && !isStandalone()) {
    fsBtn.hidden = false;
    fsLabel();
    fsBtn.addEventListener('click', function () {
      var el = document.documentElement;
      try {
        if (fsActive()) {
          (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        } else {
          (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' });
        }
      } catch (e) {
        try { el.webkitRequestFullscreen && el.webkitRequestFullscreen(); } catch (e2) {}
      }
      setTimeout(fsLabel, 120);
    });
    document.addEventListener('fullscreenchange', fsLabel);
    document.addEventListener('webkitfullscreenchange', fsLabel);
  }

  /* ---------- 安装提示 ---------- */

  if (isStandalone()) { set('done'); hide(); }   // 已经是独立窗口

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();                       // 拦掉浏览器自带的迷你横幅，用我们自己的
    deferred = e;
    if (isStandalone() || get() === 'off') return;
    setTimeout(function () { if (!manual && hint) hint.classList.add('show'); }, 800);
  });

  window.addEventListener('appinstalled', function () {
    set('done');
    deferred = null;
    hide();
  });

  if (btn) {
    btn.addEventListener('click', function () {
      if (!deferred) { showManual(); return; }
      var p = null;
      try { p = deferred.prompt(); } catch (e) { p = null; }
      var choice = deferred.userChoice;
      deferred = null;
      hide();
      if (choice && choice.then) {
        choice.then(function (r) {
          if (r && r.outcome === 'dismissed') set('off');   // 用户取消了系统弹窗，别再反复问
        }).catch(function () {});
      }
      if (p && p.catch) p.catch(function () { set('off'); });
    });
  }

  if (close) {
    close.addEventListener('click', function () { set('off'); hide(); });
  }

  // 没有 beforeinstallprompt 的浏览器（iOS / 华为 / Firefox 等）：
  // 主动给一次说明，关掉就不再出现
  if (!isStandalone() && get() !== 'off' && (isIOS() || isAndroid()) && !('onbeforeinstallprompt' in window)) {
    setTimeout(function () { if (get() !== 'off') showManual(); }, 2500);
  }
  // 华为浏览器即使有 beforeinstallprompt，装出来也是快捷方式——直接说实话
  if (!isStandalone() && get() !== 'off' && isHuawei()) {
    setTimeout(function () { if (get() !== 'off') showManual(); }, 3000);
  }

  /* ---------- Service Worker ---------- */

  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;   // file:// 双击打开时跳过
  var root = document.documentElement;
  window.addEventListener('load', function () {
    // updateViaCache:'none' 让浏览器每次绕过 HTTP 缓存检查 sw.js，改 VERSION 后能立刻发现新版本
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(function () { return navigator.serviceWorker.ready; })
      .then(function () { root.setAttribute('data-sw', 'ready'); })
      .catch(function (e) {
        root.setAttribute('data-sw', 'failed');
        if (window.console) console.warn('[SMPS] Service Worker 注册失败（不影响使用）:', e);
      });
  });
})();
