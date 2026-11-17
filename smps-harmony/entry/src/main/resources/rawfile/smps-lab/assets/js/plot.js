/* ===========================================================
   plot.js — 极简 SVG 波形绘图（无依赖）
   SMPS.plot(el, { title, unit, lines:[{name,color,pts:[[x,y],...]}] })
   =========================================================== */
(function (root) {
  'use strict';

  var PREF = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];

  function autoPrefix(v) {
    var a = Math.abs(v);
    if (!a) return [1, ''];
    for (var i = 0; i < PREF.length; i++) if (a >= PREF[i][0]) return PREF[i];
    return PREF[PREF.length - 1];
  }

  function niceNum(range, round) {
    var exp = Math.floor(Math.log10(range));
    var f = range / Math.pow(10, exp), nf;
    if (round) {
      if (f < 1.5) nf = 1; else if (f < 3) nf = 2; else if (f < 7) nf = 5; else nf = 10;
    } else {
      if (f <= 1) nf = 1; else if (f <= 2) nf = 2; else if (f <= 5) nf = 5; else nf = 10;
    }
    return nf * Math.pow(10, exp);
  }

  /** 选一个"整"的刻度步长，使区间被分成约 n 格 */
  function niceStep(span, n) {
    var raw = span / Math.max(1, n);
    var exp = Math.floor(Math.log10(raw));
    var f = raw / Math.pow(10, exp), nf;
    if (f < 1.5) nf = 1; else if (f < 3) nf = 2; else if (f < 7) nf = 5; else nf = 10;
    return nf * Math.pow(10, exp);
  }

  /**
   * 生成坐标轴：尽量把边界对齐到刻度，但扩展幅度不超过 0.6 格，
   * 避免出现一大块空白（例如 24 V 的数据被拉到 -10 ~ 30 V）。
   */
  function axis(min, max, n) {
    if (!(max > min)) { max = min + (Math.abs(min) || 1) * 0.2; }
    var step = niceStep(max - min, n);
    var loT = Math.floor(min / step) * step;
    var hiT = Math.ceil(max / step) * step;
    var lo = (min - loT) <= step * 0.6 ? loT : min;
    var hi = (hiT - max) <= step * 0.6 ? hiT : max;
    var list = [];
    for (var v = loT; v <= hiT + step * 1e-6; v += step) {
      var t = Math.abs(v) < step * 1e-9 ? 0 : parseFloat(v.toFixed(10));
      if (t >= lo - step * 1e-9 && t <= hi + step * 1e-9) list.push(t);
    }
    return { lo: lo, hi: hi, step: step, ticks: list };
  }

  /** step 为"显示单位"下的刻度间隔，决定小数位数 */
  function fmtTick(v, scale, step) {
    var x = v / scale;
    if (Math.abs(x) < 1e-9) return '0';
    var d = 0;
    if (step > 0) d = Math.max(0, Math.min(4, Math.ceil(-Math.log10(step))));
    return x.toFixed(d);
  }

  function draw(el, cfg) {
    var lines = (cfg.lines || []).filter(function (l) { return l.pts && l.pts.length; });
    if (!lines.length) { el.innerHTML = '<div class="muted" style="padding:20px">无数据</div>'; return; }

    var W = 760, H = cfg.height || 230;
    var pad = { l: 58, r: 16, t: 16, b: 34 };
    var iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;

    var xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    lines.forEach(function (l) {
      l.pts.forEach(function (p) {
        if (p[0] < xmin) xmin = p[0];
        if (p[0] > xmax) xmax = p[0];
        if (p[1] < ymin) ymin = p[1];
        if (p[1] > ymax) ymax = p[1];
      });
    });
    if (ymin > 0) ymin = 0;
    if (ymax < 0) ymax = 0;

    var ax = axis(xmin, xmax, 6);
    var ay = axis(ymin, ymax, 4);
    xmin = ax.lo; xmax = ax.hi; ymin = ay.lo; ymax = ay.hi;
    var xt = ax.ticks, yt = ay.ticks;

    var xp = autoPrefix(Math.max(Math.abs(xt[xt.length - 1] || xmax), Math.abs(xt[0] || xmin)));
    var yp = autoPrefix(Math.max(Math.abs(yt[yt.length - 1] || ymax), Math.abs(yt[0] || ymin)));
    var xs = function (v) { return pad.l + (v - xmin) / (xmax - xmin) * iw; };
    var ys = function (v) { return pad.t + ih - (v - ymin) / (ymax - ymin) * ih; };

    var s = [];
    s.push('<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (cfg.title || '波形') + '">');

    // 网格
    yt.forEach(function (v) {
      var y = ys(v);
      s.push('<line x1="' + pad.l + '" y1="' + y + '" x2="' + (pad.l + iw) + '" y2="' + y + '" stroke="var(--line)" stroke-width="1"/>');
      s.push('<text x="' + (pad.l - 8) + '" y="' + (y + 3.5) + '" text-anchor="end" font-size="10.5" fill="var(--tx-3)" font-family="var(--mono)">' + fmtTick(v, yp[0], ay.step / yp[0]) + '</text>');
    });
    xt.forEach(function (v) {
      var x = xs(v);
      s.push('<line x1="' + x + '" y1="' + pad.t + '" x2="' + x + '" y2="' + (pad.t + ih) + '" stroke="var(--line)" stroke-width="1" opacity=".55"/>');
      s.push('<text x="' + x + '" y="' + (pad.t + ih + 16) + '" text-anchor="middle" font-size="10.5" fill="var(--tx-3)" font-family="var(--mono)">' + fmtTick(v, xp[0], ax.step / xp[0]) + '</text>');
    });

    // 零线
    if (ymin < 0 && ymax > 0) {
      s.push('<line x1="' + pad.l + '" y1="' + ys(0) + '" x2="' + (pad.l + iw) + '" y2="' + ys(0) + '" stroke="var(--line-2)" stroke-width="1"/>');
    }

    // 曲线
    lines.forEach(function (l) {
      var d = l.pts.map(function (p, i) {
        return (i ? 'L' : 'M') + xs(p[0]).toFixed(2) + ' ' + ys(p[1]).toFixed(2);
      }).join(' ');
      if (l.fill) {
        s.push('<path d="' + d + ' L' + xs(xmax) + ' ' + ys(0) + ' L' + xs(xmin) + ' ' + ys(0) + ' Z" fill="' + l.color + '" opacity=".10"/>');
      }
      s.push('<path d="' + d + '" fill="none" stroke="' + l.color + '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>');
    });

    // 轴标签
    s.push('<line x1="' + pad.l + '" y1="' + pad.t + '" x2="' + pad.l + '" y2="' + (pad.t + ih) + '" stroke="var(--line-2)" stroke-width="1"/>');
    s.push('<line x1="' + pad.l + '" y1="' + (pad.t + ih) + '" x2="' + (pad.l + iw) + '" y2="' + (pad.t + ih) + '" stroke="var(--line-2)" stroke-width="1"/>');
    var xName = cfg.xLabel || 't', xUnit = cfg.xUnit === undefined ? 's' : cfg.xUnit;
    s.push('<text x="' + (pad.l + iw) + '" y="' + (H - 2) + '" text-anchor="end" font-size="10.5" fill="var(--tx-3)" font-family="var(--mono)">'
      + (xUnit ? xName + ' / ' + (xp[1] || '') + xUnit : xName) + '</text>');
    s.push('<text x="4" y="' + (pad.t - 5) + '" font-size="10.5" fill="var(--tx-3)" font-family="var(--mono)">' + (yp[1] || '') + (cfg.unit || '') + '</text>');

    // 图例
    var lx = pad.l + 8, ly = pad.t + 12;
    lines.forEach(function (l, i) {
      var y = ly + i * 15;
      s.push('<rect x="' + lx + '" y="' + (y - 6) + '" width="14" height="2.5" rx="1" fill="' + l.color + '"/>');
      s.push('<text x="' + (lx + 20) + '" y="' + (y - 1) + '" font-size="10.5" fill="var(--tx-2)">' + l.name + '</text>');
    });

    s.push('</svg>');
    el.innerHTML = s.join('');
  }

  /** 渲染一组图表卡片 */
  function render(container, waves) {
    container.innerHTML = '';
    if (!waves || !waves.length) return;
    waves.forEach(function (w) {
      var card = document.createElement('div');
      card.className = 'chart-card';
      var head = document.createElement('div');
      head.className = 'chart-title';
      head.innerHTML = '<span>' + w.title + '</span><span class="axis">' + (w.unit || '') + '</span>';
      var box = document.createElement('div');
      card.appendChild(head); card.appendChild(box);
      container.appendChild(card);
      draw(box, w);
    });
  }

  var API = { draw: draw, render: render };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SMPS = root.SMPS || {};
  root.SMPS.plot = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
