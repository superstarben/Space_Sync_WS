/* ===========================================================
   learn.js — 学习模式：路径、课程、判分、复习队列
   纯前端，进度存 localStorage('smps.learn')
   =========================================================== */
(function () {
  'use strict';
  var S = window.SMPS;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function strip(h) { return String(h).replace(/<[^>]+>/g, ''); }

  /* ---------------- 进度存储 ---------------- */
  var KEY = 'smps.learn';
  var db = { q: {}, qt: {}, last: '', seen: 0 };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) { var o = JSON.parse(raw); if (o && typeof o === 'object') { db.q = o.q || {}; db.qt = o.qt || {}; db.last = o.last || ''; db.seen = o.seen || 0; } }
  } catch (e) { }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { }
  }

  function allQ() {
    var out = [];
    S.lessons.forEach(function (l) { l.qs.forEach(function (q) { out.push(q); }); });
    return out;
  }

  function lessonScore(l) {
    var n = 0;
    l.qs.forEach(function (q) { if (db.q[q.id] === 1) n++; });
    return n;
  }

  function totalQ() { return allQ().length; }
  function totalRight() {
    var n = 0;
    allQ().forEach(function (q) { if (db.q[q.id] === 1) n++; });
    return n;
  }
  function doneLessons() {
    return S.lessons.filter(function (l) { return lessonScore(l) === l.qs.length; }).length;
  }
  function nextLesson() {
    for (var i = 0; i < S.lessons.length; i++) {
      var l = S.lessons[i];
      if (lessonScore(l) < l.qs.length) return l;
    }
    return null;
  }
  function wrongList() {
    return allQ().filter(function (q) { return db.q[q.id] === 0; });
  }

  function summary() {
    var t = totalQ(), r = totalRight();
    var nx = nextLesson();
    return {
      lessons: S.lessons.length, done: doneLessons(),
      q: t, right: r, wrong: wrongList().length,
      next: nx, pct: t ? Math.round(r / t * 100) : 0,
      started: Object.keys(db.q).length > 0
    };
  }

  /* ---------------- 判题 ---------------- */
  function sameSet(a, b) {
    a = a.slice().sort(); b = b.slice().sort();
    return a.length === b.length && a.every(function (x, i) { return x === b[i]; });
  }

  function grade(q, ans) {
    if (q.type === 'multi') return sameSet(ans, q.a);
    if (q.type === 'num') {
      if (ans === null || isNaN(ans)) return false;
      var tol = q.tol == null ? 0.05 : q.tol;
      return Math.abs(ans - q.a) <= Math.abs(q.a) * tol + 1e-9;
    }
    return ans === q.a;   // choice / judge
  }

  function typeName(t) {
    return t === 'multi' ? '多选' : t === 'num' ? '计算' : t === 'judge' ? '判断' : '单选';
  }

  /* ---------------- 题目渲染 ---------------- */
  var LETTER = ['A', 'B', 'C', 'D', 'E', 'F'];

  function qCard(q, no) {
    var h = '<div class="q-card" data-q="' + q.id + '">';
    h += '<div class="q-top"><span class="q-no">Q' + no + '</span><span class="q-type">' + typeName(q.type) + '</span></div>';
    h += '<div class="q-text">' + q.q + '</div>';

    if (q.type === 'num') {
      h += '<div class="q-num"><input type="text" inputmode="decimal" placeholder="填数值" data-num>';
      if (q.unit) h += '<span class="q-unit">' + q.unit + '</span>';
      h += '<button class="btn primary" data-submit>提交</button></div>';
    } else {
      var opts = q.opts || ['正确', '错误'];
      h += '<div class="q-opts" data-multi="' + (q.type === 'multi' ? 1 : 0) + '">';
      opts.forEach(function (o, i) {
        h += '<button class="q-opt" data-i="' + i + '"><span class="oi">' + (q.type === 'judge' ? (i === 0 ? '✓' : '✕') : LETTER[i]) + '</span><span>' + o + '</span></button>';
      });
      h += '</div>';
      if (q.type === 'multi') h += '<button class="btn primary q-submit" data-submit>提交答案</button>';
    }
    h += '<div class="q-why" hidden></div>';
    h += '</div>';
    return h;
  }

  function bindQ(card, q, onChange) {
    var why = $('.q-why', card);
    var locked = false;

    function finish(ok, picked, extra) {
      locked = true;
      card.classList.add(ok ? 'ok' : 'no');
      var correct = q.type === 'multi' ? q.a : [q.type === 'judge' ? (q.a ? 0 : 1) : q.a];
      card.querySelectorAll('.q-opt').forEach(function (b) {
        var i = +b.dataset.i;
        if (correct.indexOf(i) >= 0) b.classList.add('right');
        else if (picked.indexOf(i) >= 0) b.classList.add('wrong');
        else b.classList.add('dim');
      });
      why.hidden = false;
      why.innerHTML = '<div class="q-res">' + (ok ? '✓ 答对了' : '✕ 不对') + (extra ? '　' + extra : '') + '</div>'
        + '<div class="q-exp">' + q.why + '</div>'
        + '<button class="btn ghost q-redo" type="button">再试一次</button>';
      $('.q-redo', why).onclick = function () {
        card.classList.remove('ok', 'no');
        card.querySelectorAll('.q-opt').forEach(function (b) { b.classList.remove('right', 'wrong', 'dim', 'answer', 'sel'); });
        var ni = $('[data-num]', card); if (ni) { ni.value = ''; ni.disabled = false; }
        why.hidden = true; locked = false;
      };
      if (db.q[q.id] !== 1) db.q[q.id] = ok ? 1 : 0;
      db.qt[q.id] = Date.now();
      save();
      if (S.sync) S.sync.queue(q.id, db.q[q.id], db.qt[q.id]);
      if (onChange) onChange(ok);
    }

    if (q.type === 'multi') {
      var picked = [];
      card.querySelectorAll('.q-opt').forEach(function (b) {
        b.onclick = function () {
          if (locked) return;
          var i = +b.dataset.i, k = picked.indexOf(i);
          if (k >= 0) { picked.splice(k, 1); b.classList.remove('sel'); }
          else { picked.push(i); b.classList.add('sel'); }
        };
      });
      $('[data-submit]', card).onclick = function () { if (!locked) finish(grade(q, picked), picked); };
    } else if (q.type === 'num') {
      var inp = $('[data-num]', card);
      function submit() {
        if (locked) return;
        var v = parseFloat(String(inp.value).replace(/[, ]/g, ''));
        finish(grade(q, v), [], '正确答案：<b>' + q.a + '</b>' + (q.unit ? ' ' + q.unit : ''));
      }
      $('[data-submit]', card).onclick = submit;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    } else {
      card.querySelectorAll('.q-opt').forEach(function (b) {
        b.onclick = function () {
          if (locked) return;
          var i = +b.dataset.i;
          var ans = q.type === 'judge' ? (i === 0) : i;
          finish(grade(q, ans), [i]);
        };
      });
    }
  }

  /* ---------------- 实验台 ---------------- */
  function demoBlock(d, i) {
    var ctrl = d.ctrl.map(function (c) {
      return '<div class="demo-row">'
        + '<label>' + c.label + ' <b class="dv" data-v="' + c.k + '">' + fmt(c.min) + '</b>' + (c.unit ? ' ' + c.unit : '') + '</label>'
        + '<input type="range" data-k="' + c.k + '" min="' + c.min + '" max="' + c.max + '" step="' + (c.step || 1) + '" value="' + (d.base[c.k] != null ? d.base[c.k] : c.min) + '">'
        + '</div>';
    }).join('');
    return '<div class="demo" data-demo="' + i + '">'
      + '<div class="demo-h"><span>◉ 实验台</span><i>拖动滑块，看结果怎么跟着变</i></div>'
      + '<div class="demo-ctrl">' + ctrl + '</div>'
      + '<div class="demo-out"></div>'
      + '</div>';
  }

  function fmt(v) {
    if (Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-3 && v !== 0)) return v.toExponential(2);
    return Math.abs(v) >= 10 ? String(Math.round(v)) : String(+(+v).toFixed(3));
  }

  function initDemos(root, defs) {
    root.querySelectorAll('.demo').forEach(function (box) {
      var d = defs[+box.dataset.demo];
      if (!d) return;
      var out = $('.demo-out', box);
      function run() {
        var p = {};
        Object.keys(d.base).forEach(function (k) { p[k] = d.base[k]; });
        box.querySelectorAll('input[type=range]').forEach(function (inp) {
          var v = parseFloat(inp.value);
          p[inp.dataset.k] = v;
          var lab = $('[data-v="' + inp.dataset.k + '"]', box);
          if (lab) lab.textContent = fmt(v);
          var mn = parseFloat(inp.min), mx = parseFloat(inp.max);
          if (lab && mx > mn) inp.style.setProperty('--p', ((v - mn) / (mx - mn) * 100).toFixed(1));
        });
        var fn = S.calc[d.calc];
        var res = fn ? fn(p) : null;
        if (!res || !res.ok) {
          out.innerHTML = (res && res.errs ? res.errs : ['无法计算']).map(function (e) {
            return '<div class="note bad"><span class="ni">✕</span><div>' + e + '</div></div>';
          }).join('');
          return;
        }
        var pool = res.rows.concat(res.stress || []);
        function find(tok) {
          var n = String(strip(tok)).replace(/\s+/g, '').toLowerCase();
          return pool.filter(function (x) {
            return String(strip(x.k)).replace(/\s+/g, '').toLowerCase().indexOf(n) >= 0;
          })[0];
        }
        out.innerHTML = d.show.map(function (tok) {
          var r = find(tok);
          if (!r) return '';
          return '<div class="demo-chip"><div class="k">' + r.k + '</div><div class="v">' + r.v + ' <small>' + (r.u || '') + '</small></div></div>';
        }).join('');
      }
      box.querySelectorAll('input[type=range]').forEach(function (inp) { inp.oninput = run; });
      run();
    });
  }

  /* ---------------- 路径页 ---------------- */
  function pathView(p, root) {
    var s = summary();
    var nx = s.next;
    var h = '';

    h += '<div class="lp-hero">'
      + '<div class="lp-hero-l">'
      + '<h1>学习路径 <span class="badge acc">' + s.lessons + ' 节 · ' + s.q + ' 题</span></h1>'
      + '<p class="lead">不是读完，是<b>答会</b>。每节课先用两三道预测题逼你自己推理，再看讲解，最后用检查点收口。答错的题会进复习队列。</p>'
      + '<div class="lp-actions">'
      + (nx ? '<a class="btn primary" href="#/lesson/' + nx.id + '">' + (s.started ? '继续学习' : '开始第 1 节') + '：' + nx.title + ' →</a>'
        : '<a class="btn primary" href="#/review">全部学完 · 去复习错题 →</a>')
      + '<a class="btn ghost" href="#/review">复习错题' + (s.wrong ? '（' + s.wrong + '）' : '') + '</a>'
      + '</div></div>'
      + '<div class="lp-ring" style="--p:' + s.pct + '"><div class="lp-ring-in"><b>' + s.pct + '%</b><span>掌握度</span></div></div>'
      + '</div>';

    h += '<div class="lp-bar"><div class="lp-bar-f" style="width:' + s.pct + '%"></div></div>'
      + '<div class="lp-stat"><span>已学完 <b>' + s.done + '</b> / ' + s.lessons + ' 节</span><span>答对 <b>' + s.right + '</b> / ' + s.q + ' 题</span><span>待复习 <b>' + s.wrong + '</b> 题</span></div>';

    var idx = 0;
    S.lessonMods.forEach(function (m) {
      var ls = S.lessons.filter(function (l) { return l.m === m.id; });
      if (!ls.length) return;
      h += '<section class="block"><h2>' + m.name + ' <span class="badge" style="margin-left:6px">' + ls.length + ' 节</span></h2>'
        + '<p class="muted" style="margin:-6px 0 14px">' + m.desc + '</p>'
        + '<div class="lp-grid">';
      ls.forEach(function (l) {
        idx++;
        var sc = lessonScore(l), tot = l.qs.length, pct = Math.round(sc / tot * 100);
        var st = sc === tot ? 'done' : (Object.keys(db.q).some(function (k) { return /^q/.test(k) && l.qs.some(function (q) { return q.id === k; }); }) ? 'doing' : 'new');
        h += '<a class="lp-card ' + st + '" href="#/lesson/' + l.id + '">'
          + '<div class="lp-c-top"><span class="lp-num">' + String(idx).padStart(2, '0') + '</span>'
          + '<span class="lp-min">' + l.min + ' 分钟</span>'
          + (st === 'done' ? '<span class="lp-ok">✓ 已掌握</span>' : '') + '</div>'
          + '<h3>' + l.title + '</h3>'
          + '<div class="lp-en">' + l.en + '</div>'
          + '<p class="lp-goal">' + l.goal + '</p>'
          + '<div class="lp-prog"><i style="width:' + pct + '%"></i></div>'
          + '<div class="lp-c-foot"><span>' + sc + '/' + tot + ' 题</span><span class="lp-go">' + (st === 'new' ? '开始' : st === 'done' ? '复习' : '继续') + ' →</span></div>'
          + '</a>';
      });
      h += '</div></section>';
    });

    h += '<div class="note info" style="margin-top:24px"><span class="ni">i</span><div>'
      + '<b>怎么用这条路才有效</b><br>先猜后看：预测题答错不要紧，先给出一个答案，再接讲解，记忆留存会高很多。'
      + '每节课不超过 12 分钟，一次学 1~2 节就够。学完 12 节，你已经覆盖了从原理到选型的主干；'
      + '剩下的深度靠「拓扑图鉴」和「参数计算器」自己按需挖掘。</div></div>';

    if (S.sync) h += S.sync.cardHTML();

    root.innerHTML = h;
    if (S.sync) S.sync.bindCard(root);

    // 键盘：J / K 上下节
    window.onkeydown = function (e) {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'j' || e.key === 'J') { var a = $('.lp-card'); if (a) location.hash = a.getAttribute('href'); }
    };
  }

  /* ---------------- 课程页 ---------------- */
  function lessonView(id, root) {
    var l = S.lessons.filter(function (x) { return x.id === id; })[0];
    if (!l) {
      root.innerHTML = '<div class="card"><h2>没有这节课</h2><p class="muted">链接可能过期了。<a href="#/learn">回到学习路径</a>。</p></div>';
      return;
    }
    var mod = S.lessonMods.filter(function (x) { return x.id === l.m; })[0];
    var n = S.lessons.indexOf(l) + 1;
    var prev = S.lessons[n - 2], next = S.lessons[n];

    db.last = l.id; db.seen = (db.seen || 0) + 1; save();

    var demos = [];
    var pre = l.qs.filter(function (q) { return q.pre; });
    var post = l.qs.filter(function (q) { return !q.pre; });

    var h = '<div class="lp-crumb"><a href="#/learn">← 学习路径</a><span>/</span><span>' + mod.name + '</span><span>/</span><span>第 ' + n + ' 节</span></div>';

    h += '<div class="lp-lesson-h">'
      + '<div class="lp-lesson-l"><h1>' + l.title + '</h1>'
      + '<div class="lp-en">' + l.en + ' · 约 ' + l.min + ' 分钟</div>'
      + '<p class="lp-goal-big"><b>本节目标：</b>' + l.goal + '</p></div>'
      + '<div class="lp-lesson-r" id="lScore"></div>'
      + '</div>';

    h += '<section class="lp-sec lp-pre"><h2>① 先猜一猜</h2>'
      + '<p class="muted" style="margin:-4px 0 14px">先别往下读。凭直觉给个答案——答错比答对更有价值，因为它暴露了你现在的模型哪里不对。<span style="opacity:.75">（点击选项立即判分，答完可看解析）</span></p>'
      + '<div class="q-list">' + pre.map(function (q, i) { return qCard(q, i + 1); }).join('') + '</div></section>';

    h += '<section class="lp-sec"><h2>② 讲清楚</h2><div class="lp-body">';
    l.body.forEach(function (b) {
      if (b.p) h += '<p>' + b.p + '</p>';
      else if (b.f) h += '<div class="formula-blk"><div class="formula">' + b.f[0] + '</div><div class="f-note">' + b.f[1] + '</div></div>';
      else if (b.note) h += '<div class="note ' + b.note.s + '"><span class="ni">' + (b.note.s === 'warn' ? '!' : b.note.s === 'bad' ? '✕' : 'i') + '</span><div>' + b.note.t + '</div></div>';
      else if (b.demo) { h += demoBlock(b.demo, demos.length); demos.push(b.demo); }
    });
    h += '</div></section>';

    if (post.length) {
      h += '<section class="lp-sec"><h2>③ 检查点</h2>'
        + '<p class="muted" style="margin:-4px 0 14px">这一节的收口。全部答对，这节课就算掌握。</p>'
        + '<div class="q-list">' + post.map(function (q, i) { return qCard(q, pre.length + i + 1); }).join('') + '</div></section>';
    }

    h += '<div class="lp-sum"><span class="lp-sum-tag">一句话带走</span><p>' + l.sum + '</p></div>';

    h += '<div class="lp-nav">'
      + (prev ? '<a class="btn ghost" href="#/lesson/' + prev.id + '">← ' + prev.title + '</a>' : '<a class="btn ghost" href="#/learn">← 学习路径</a>')
      + (l.ref ? '<a class="btn ghost" href="' + l.ref.h + '">深入：' + l.ref.t + ' ↗</a>' : '')
      + (next ? '<a class="btn primary" href="#/lesson/' + next.id + '">下一节：' + next.title + ' →</a>' : '<a class="btn primary" href="#/review">全部学完 · 去复习 →</a>')
      + '</div>';

    root.innerHTML = h;

    // 绑定题目
    var cards = root.querySelectorAll('.q-card');
    function refreshScore() {
      var sc = lessonScore(l), tot = l.qs.length, pct = Math.round(sc / tot * 100);
      var box = $('#lScore');
      if (!box) return;
      box.innerHTML = '<div class="lp-mini"><b>' + sc + '/' + tot + '</b><span>本课答对</span></div>'
        + '<div class="lp-prog"><i style="width:' + pct + '%"></i></div>';
    }
    l.qs.forEach(function (q, i) {
      var card = root.querySelector('.q-card[data-q="' + q.id + '"]');
      if (card) bindQ(card, q, function () {
        refreshScore();
        var all = S.lessons.indexOf(l) + 1;
        if (lessonScore(l) === l.qs.length && !root.dataset.finished) {
          root.dataset.finished = '1';
          var done = el('<div class="note tip" style="margin-top:18px"><span class="ni">✓</span><div><b>这一节掌握了。</b>接着下一节，或者去复习队列清掉之前的错题。</div></div>');
          var nav = $('.lp-nav');
          if (nav) root.insertBefore(done, nav);
        }
      });
    });
    refreshScore();
    initDemos(root, demos);
    window.scrollTo(0, 0);
    window.onkeydown = null;
  }

  /* ---------------- 复习页 ---------------- */
  function reviewView(p, root) {
    var wrong = wrongList();
    var h = '<div class="lp-crumb"><a href="#/learn">← 学习路径</a><span>/</span><span>错题复习</span></div>';
    h += '<h1>错题复习 <span class="badge ' + (wrong.length ? 'warn' : 'acc') + '">' + wrong.length + ' 题</span></h1>';

    if (!wrong.length) {
      h += '<p class="lead" style="margin:10px 0 18px">这里收的是你答错过的题。同一道题答对一次，它就从队列里消失；答错会继续留着。</p>';
      h += '<div class="note tip" style="margin-top:4px"><span class="ni">✓</span><div><b>队列是空的。</b>'
        + '要么你还没开始做题，要么错题都已经清掉了——<a href="#/learn">回学习路径</a>继续。</div></div>';
      h += '<div class="grid g2" style="margin-top:18px">'
        + '<div class="card"><div class="card-h"><h2>为什么只收错题</h2></div>'
        + '<p style="font-size:13.5px;line-height:1.8;color:var(--tx-2);margin:0">做对的题你已经会了，重复做只是自我安慰。'
        + '答错才说明某个环节的心智模型和现实不符——那才是需要修的地方。队列只保留这些点，直到你真正改对为止。</p></div>'
        + '<div class="card"><div class="card-h"><h2>怎么判断「真的会了」</h2></div>'
        + '<p style="font-size:13.5px;line-height:1.8;color:var(--tx-2);margin:0 0 14px">数值题判分容差 5 %，'
        + '猜对不成立。答完后看解析里每一步的假设，能自己复述一遍，才算过。</p>'
        + '<a class="btn primary" href="#/learn">去学习路径 →</a></div>'
        + '</div>';
      root.innerHTML = h;
      return;
    }

    h += '<p class="lead" style="margin:10px 0 18px">这些题你答过一次没答对。重做一遍，答对了它就自动从队列里消失。</p>';
    h += '<div class="q-list">' + wrong.map(function (q, i) {
      var l = S.lessons.filter(function (x) { return x.id === q.l; })[0];
      var owner = S.lessons.filter(function (x) { return x.qs.indexOf(q) >= 0; })[0];
      return '<div class="q-wrap"><div class="q-src">出自：' + (owner ? '<a href="#/lesson/' + owner.id + '">' + owner.title + '</a>' : '—') + '</div>'
        + qCard(q, i + 1) + '</div>';
    }).join('') + '</div>';

    root.innerHTML = h;
    wrong.forEach(function (q) {
      var card = root.querySelector('.q-card[data-q="' + q.id + '"]');
      if (card) bindQ(card, q, function () {
        setTimeout(function () {
          var badge = $('h1 .badge');
          if (badge) { var nn = wrongList().length; badge.textContent = nn + ' 题'; badge.className = 'badge ' + (nn ? 'warn' : 'acc'); }
        }, 10);
      });
    });
    window.onkeydown = null;
  }

  /* ---------------- 远端进度合并 ----------------
     操作是追加式的（qid + 对错 + 时间戳），所以合并规则只有一条：
     同一个 qid 取时间戳最新的那次。两台设备同时答同一题也不会打架。 */
  function applyRemote(ops) {
    var changed = 0;
    (ops || []).forEach(function (o) {
      if (!o || !o.qid) return;
      var curT = db.qt[o.qid] || 0;
      if (o.t && o.t <= curT) return;
      if (db.q[o.qid] !== o.v) { db.q[o.qid] = o.v; changed++; }
      db.qt[o.qid] = o.t || Date.now();
    });
    if (changed) save();
    return changed;
  }

  /* ---------------- 导出 ---------------- */
  S.learn = { summary: summary, nextLesson: nextLesson, save: save, applyRemote: applyRemote, db: function () { return db; } };
  S.learnViews = { learn: pathView, lesson: lessonView, review: reviewView };
})();
