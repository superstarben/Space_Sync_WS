/* ===========================================================
   app.js — 路由、视图与交互
   =========================================================== */
(function () {
  'use strict';

  var S = window.SMPS;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var app = $('#app');
  var crumbEl = $('#crumb');

  /* ---------------- 全局状态 ---------------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('smps.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('smps.' + k, v); } catch (e) { } }
  };
  var state = { level: store.get('level', 'basic'), theme: store.get('theme', 'dark') };

  function applyChrome() {
    document.documentElement.setAttribute('data-level', state.level);
    document.documentElement.setAttribute('data-theme', state.theme);
    document.querySelectorAll('.level-switch button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.lv === state.level);
    });
    var tb = $('#themeBtn');
    if (tb) tb.textContent = state.theme === 'dark' ? '☀' : '☾';
  }

  /* ---------------- 导航数据 ---------------- */
  var NAV = [
    { id: '', t: '首页', ic: '◈' },
    { id: 'learn', t: '学习路径', ic: '✦' },
    { id: 'topologies', t: '拓扑图鉴', ic: '▤' },
    { id: 'calculators', t: '参数计算器', ic: '∑' },
    { id: 'cheatsheet', t: '公式速查', ic: 'ƒ' },
    { id: 'selection', t: '器件选型', ic: '▦', soon: 1 },
    { id: 'design', t: '设计向导', ic: '✓', soon: 1 },
    { id: 'docs', t: '文档整理', ic: '❐', soon: 1 }
  ];

  var TITLE = {
    '': '首页', learn: '学习路径', lesson: '学习路径', review: '学习路径',
    topologies: '拓扑图鉴', topology: '拓扑图鉴', calculators: '参数计算器',
    calc: '参数计算器', cheatsheet: '公式速查', selection: '器件选型', design: '设计向导', docs: '文档整理'
  };

  function buildNav() {
    var box = $('#nav');
    box.innerHTML = '<div class="nav-group">工作台</div>' + NAV.map(function (n) {
      return '<a href="#/' + n.id + '" data-nav="' + n.id + '"><span class="ico">' + n.ic + '</span>' + n.t +
        (n.soon ? '<span class="tag-mini">规划中</span>' : '') + '</a>';
    }).join('');
  }

  function markNav(route) {
    var id = route.name;
    if (id === 'topology') id = 'topologies';
    if (id === 'calc') id = 'calculators';
    if (id === 'lesson' || id === 'review') id = 'learn';
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      a.classList.toggle('active', a.dataset.nav === id);
    });
  }

  /* ---------------- 路由 ---------------- */
  function parse() {
    var raw = location.hash.replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
    return { name: parts[0] || '', param: parts[1] || '' };
  }

  var VIEWS = {
    '': home, topologies: topoList, topology: topoDetail,
    calculators: calcList, calc: calcView, cheatsheet: cheatsheet,
    selection: soon('器件选型', '▦', '把 MOSFET、二极管、电容、磁芯、控制器做成可筛选的器件库：按 Vds、Rds(on)、Qg、封装、纹波电流排序，并给出「给定需求 → 推荐器件 + 理由」的选型向导。'),
    design: soon('设计向导', '✓', '从需求到样机的分步流程：拓扑选择 → 规格定义 → 参数计算 → 器件选型 → 变压器设计 → 环路补偿 → PCB 布局 → EMI 整改 → 热测试 → 验证清单。每一步带检查项与完成标准，可勾选并导出。'),
    docs: soon('文档整理', '❐', '标准索引（IEC 62368-1、CISPR 32/25、IEC 61000-3-2）、经典书单与应用笔记清单、公式推导存档，支持把本地 PDF 拖入建立索引（浏览器本地存储，不上传任何文件）。')
  };

  // 学习模块（learn.js）提供的视图
  if (S.learnViews) {
    VIEWS.learn = S.learnViews.learn;
    VIEWS.lesson = S.learnViews.lesson;
    VIEWS.review = S.learnViews.review;
  }

  function paramLabel(name, param) {
    if (name === 'calc' && CALCS[param]) return CALCS[param].title;
    if (name === 'lesson') {
      var l = (S.lessons || []).filter(function (x) { return x.id === param; })[0];
      if (l) return l.title;
    }
    if (name === 'topology') {
      var t = S.topologies.filter(function (x) { return x.id === param; })[0];
      if (t) return t.name;
    }
    return param;
  }

  function route() {
    var r = parse();
    var fn = VIEWS[r.name] || notFound;
    markNav(r);
    crumbEl.innerHTML = '<b>' + (TITLE[r.name] || '未找到') + '</b>' + (r.param ? ' / ' + paramLabel(r.name, r.param) : '');
    app.innerHTML = '';
    fn(r.param, app);
    window.scrollTo(0, 0);
  }

  /* ---------------- 首页 ---------------- */
  function home(p, root) {
    root.innerHTML = ''
      + '<div class="hero">'
      + '  <h1>把开关电源的<span class="hl">知识、计算与选型</span><br>放进同一个工作台</h1>'
      + '  <p>不是又一本文档合集。想让知识真正留下来，就按「学习路径」走：先猜、再看、最后算一遍。每个拓扑都带可交互的参数计算与波形，公式可以代入自己的规格直接算。</p>'
      + '  <div class="hero-actions">'
      + '    <a class="btn primary" href="#/learn">开始学习 →</a>'
      + '    <a class="btn" href="#/topologies">拓扑图鉴</a>'
      + '    <a class="btn ghost" href="#/calculators">参数计算器</a>'
      + '    <a class="btn ghost" href="#/cheatsheet">公式速查</a>'
      + '  </div>'
      + '  <div class="kpi">'
      + '    <div><div class="n">' + (S.lessons ? S.lessons.length : 0) + '</div><div class="l">节课</div></div>'
      + '    <div><div class="n">' + S.topologies.length + '</div><div class="l">拓扑详解</div></div>'
      + '    <div><div class="n">' + Object.keys(CALCS).length + '</div><div class="l">在线计算器</div></div>'
      + '    <div><div class="n">' + countFormulas() + '</div><div class="l">速查公式</div></div>'
      + '    <div><div class="n">0</div><div class="l">外部依赖</div></div>'
      + '  </div>'
      + '</div>'
      + lpBanner()
      + '<div class="grid g3" style="margin-top:32px">'
      + tile('#/learn', '✦', '学习路径', '12 节课、50 道题：先答预测题再看讲解，每节一个实验台，答错自动进复习队列。')
      + tile('#/topologies', '▤', '拓扑图鉴', '从 Buck / Boost 到反激、正激、推挽、半桥、全桥、LLC、移相全桥：原理、波形、公式、器件应力、优缺点、常见坑。')
      + tile('#/calculators', '∑', '参数计算器', '输入自己的规格，实时得到占空比、电感、电容、器件应力与波形。')
      + '</div>'
      + '<div class="grid g3" style="margin-top:14px">'
      + tile('#/cheatsheet', 'ƒ', '公式速查', countFormulas() + ' 条常用公式，按基础 / 器件 / 磁学 / 损耗 / 环路分组。')
      + tile('#/design', '✓', '设计向导 <span class="badge">规划中</span>', '从需求到样机的分步清单，每步带检查项与完成标准。')
      + tile('#/docs', '❐', '文档整理 <span class="badge">规划中</span>', '标准、书单、应用笔记索引，支持本地 PDF 建索引。')
      + '</div>'
      + '<div class="card" style="margin-top:22px">'
      + '  <div class="card-h"><h2>两种用法</h2></div>'
      + '  <div class="pc-grid">'
      + '    <div class="pc pro"><h4>系统学一遍（推荐）</h4><ul>'
      + '      <li><b>先猜后看</b>：每节课的预测题，答错比答对更有价值。</li>'
      + '      <li><b>实验台</b>：拖动参数，看公式里的量怎么互相牵制。</li>'
      + '      <li><b>检查点</b>：算一遍才算会，判分容差 5 %，错了有解析。</li>'
      + '      <li><b>复习队列</b>：错题自动收进队列，重做对了才消失。</li>'
      + '    </ul></div>'
      + '    <div class="pc con"><h4>当速查手册用</h4><ul>'
      + '      <li>查拓扑：图鉴里每个拓扑都有应力表和常见坑。</li>'
      + '      <li>查公式：速查页 50 条，支持关键词过滤。</li>'
      + '      <li>算参数：计算器给边界校验，不只给数字。</li>'
      + '      <li>顶栏搜索直接跳到任意页。</li>'
      + '    </ul></div>'
      + '  </div>'
      + '</div>'
      + '<div class="note warn" style="margin-top:16px"><span class="ni">⚠</span><div>本站参数为<b>一阶工程估算</b>，用于快速定方向与初值，不能替代器件手册、仿真与实测。量产设计必须按厂商数据手册复核损耗、降额、安规与热设计。</div></div>';
  }

  function lpBanner() {
    if (!S.learn) return '';
    var s = S.learn.summary();
    var nx = s.next;
    var short = nx ? (nx.title.length > 11 ? nx.title.slice(0, 11) + '…' : nx.title) : '';
    var cta = nx
      ? '<a class="btn primary" href="#/lesson/' + nx.id + '" title="' + nx.title + '">' + (s.started ? '继续：' + short : '从第一节开始 →') + '</a>'
      : '<a class="btn primary" href="#/review">全部学完 · 去复习 →</a>';
    return '<div class="lp-home">'
      + '<div class="lp-home-l">'
      + '  <div class="lp-home-tag">学习模式</div>'
      + '  <h2>' + s.lessons + ' 节课 · ' + s.q + ' 道题：把「看得懂」变成「算得出」</h2>'
      + '  <p>每节课 8~12 分钟：先答两道预测题 → 看讲解 → 拖实验台 → 过检查点。答错的题自动进复习队列。</p>'
      + '  <div class="lp-prog"><i style="width:' + s.pct + '%"></i></div>'
      + '  <div class="lp-home-stat"><span>已掌握 <b>' + s.done + '</b> / ' + s.lessons + ' 节</span><span>答对 <b>' + s.right + '</b> / ' + s.q + ' 题</span>'
      + (s.wrong ? '<span>待复习 <b>' + s.wrong + '</b></span>' : '') + '</div>'
      + '</div>'
      + '<div class="lp-home-r">' + cta + '</div>'
      + '</div>';
  }

  function countFormulas() {
    return S.formulas.reduce(function (a, g) { return a + g.items.length; }, 0);
  }

  function tile(href, icn, title, desc) {
    return '<a class="tile" href="' + href + '"><span class="icn">' + icn + '</span><h3>' + title + '</h3><p>' + desc + '</p></a>';
  }

  function soon(title, icn, desc) {
    return function (p, root) {
      root.innerHTML = '<div class="card soon">'
        + '<div class="icn">' + icn + '</div>'
        + '<h2>' + title + ' · 规划中</h2>'
        + '<p>' + desc + '</p>'
        + '<p class="muted">当前版本聚焦「拓扑图鉴 + 参数计算器」。这一模块在下一阶段实现，先看看已有的内容？</p>'
        + '<div class="hero-actions" style="justify-content:center"><a class="btn primary" href="#/topologies">拓扑图鉴</a><a class="btn" href="#/calculators">参数计算器</a></div>'
        + '</div>';
    };
  }

  function notFound() {
    app.innerHTML = '<div class="card soon"><div class="icn">∅</div><h2>页面不存在</h2><p>检查地址或回到首页。</p><a class="btn" href="#/">回首页</a></div>';
  }

  /* ---------------- 拓扑列表 ---------------- */
  function topoList(p, root) {
    root.innerHTML = ''
      + '<h1>拓扑图鉴</h1>'
      + '<p class="lead" style="margin-top:8px">每个拓扑按同一套结构展开：原理 → 工作过程 → 波形 → 公式 → 器件应力 → 优缺点 → 常见坑。入门层讲清"为什么"，进阶层讲环路、损耗与工艺。</p>'
      + '<div class="card" style="margin-top:18px">'
      + '  <div class="card-h"><h2>拓扑选型决策</h2><span class="sub">三步缩小范围</span></div>'
      + '  <div class="decision">'
      + '    <div>'
      + '      <div class="q"><label>是否需要电气隔离？</label><select id="dIso"><option value="no">不需要（共地）</option><option value="yes">需要（市电 / 安全隔离）</option></select></div>'
      + '      <div class="q"><label>输出功率量级</label><select id="dP"><option value="5">≤ 10 W</option><option value="50" selected>10 ~ 100 W</option><option value="250">100 ~ 500 W</option><option value="800">500 W ~ 1 kW</option><option value="3000">&gt; 1 kW</option></select></div>'
      + '      <div class="q"><label>电压关系</label><select id="dRel"><option value="down">输出低于输入（降压）</option><option value="up">输出高于输入（升压）</option><option value="both">宽范围，可能升降压</option></select></div>'
      + '    </div>'
      + '    <div class="out" id="dOut"></div>'
      + '  </div>'
      + '</div>'
      + (function () {
        var fams = ['非隔离', '隔离'];
        return fams.map(function (fam) {
          var list = S.topologies.filter(function (t) { return t.family === fam; });
          if (!list.length) return '';
          return '<section class="block" style="margin-top:26px"><h2>' + fam + '拓扑 <span class="badge" style="margin-left:6px">' + list.length + ' 个</span></h2>'
            + '<div class="topo-grid" style="margin-top:14px">' + list.map(function (t) {
              return '<a class="topo-card" href="#/topology/' + t.id + '">'
                + '<div style="display:flex;gap:8px;align-items:center"><h3>' + t.name + '</h3></div>'
                + '<div class="en">' + t.en + '</div>'
                + '<p>' + t.lead.replace(/<[^>]+>/g, '').slice(0, 76) + '…</p>'
                + '<div class="spec-row">'
                + t.specs.slice(0, 3).map(function (s) { return '<div class="spec"><div class="k">' + s.k + '</div><div class="v">' + s.v + '</div></div>'; }).join('')
                + '</div>'
                + '<div class="chips" style="margin-top:4px">' + t.tags.map(function (g) { return '<span class="badge">' + g + '</span>'; }).join('') + '</div>'
                + '</a>';
            }).join('') + '</div></section>';
        }).join('');
      })()
      + '<div class="note info" style="margin-top:22px"><span class="ni">ⓘ</span><div>已覆盖 <b>10 个</b>最常用拓扑：非隔离的 Buck / Boost，隔离的反激、正激、双管正激、推挽、半桥、全桥、LLC、移相全桥。三电平、交错并联、SEPIC / Ćuk、有源钳位正激等留待后续版本。</div></div>';

    var iso = $('#dIso'), pw = $('#dP'), rel = $('#dRel'), out = $('#dOut');
    function upd() {
      var r = recommend({ iso: iso.value === 'yes', p: +pw.value, rel: rel.value });
      out.innerHTML = '<h3>' + r.name + '</h3><div class="why">' + r.why + '</div>'
        + (r.link ? '<div style="margin-top:12px"><a class="btn primary" href="' + r.link + '">查看该拓扑 →</a></div>' : '');
    }
    [iso, pw, rel].forEach(function (e) { e.onchange = upd; });
    upd();
  }

  function recommend(v) {
    if (v.iso) {
      if (v.p <= 100) return { name: '反激（Flyback）', why: '百瓦以内的隔离电源，反激的成本与复杂度最低：单管、单变压器即可实现隔离与多路输出。小功率优先 QR/BCM 模式以提高效率、降低 EMI。', link: '#/topology/flyback' };
      if (v.p <= 200) return { name: '反激（CCM）或 双管正激', why: '100 ~ 200 W 处于反激的收益边界：CCM 反激成本最低，但二极管反向恢复与 RHP 零点明显；双管正激的变压器单向磁化、MOS 应力只有 Vin，效率与可靠性更好，代价是需要输出电感与两路隔离驱动。', link: '#/topology/forward2' };
      if (v.p <= 500) return { name: '双管正激 / 半桥 / LLC 半桥', why: '这个功率段反激的变压器体积与损耗已不划算。追求效率与 EMI 选 LLC 半桥；追求简单可靠、宽输入选双管正激；追求成本与成熟度选半桥（隔直电容天然抗偏磁）。', link: '#/topology/halfbridge' };
      if (v.p <= 1500) return { name: 'LLC 全桥 / 移相全桥（PSFB）', why: '千瓦级要软开关才能把效率做上去：LLC 全桥适合输入稳定、追求峰值效率；PSFB 适合宽输入范围、需要严格稳压与限流的场合（通信电源、充电桩）。', link: '#/topology/psfb' };
      return { name: '全桥 LLC / 移相全桥 / 多相交错', why: '千瓦以上要同时解决器件应力、效率与热。谐振变换器（LLC）配合同步整流是效率主流；宽输入大功率选移相全桥；超大电流考虑多相交错并联，超高压输入考虑三电平。', link: '#/topology/llc' };
    }
    if (v.rel === 'down') {
      return { name: 'Buck（降压）', why: '非隔离降压的第一选择，器件应力最小、控制最简单、效率最高。注意高边驱动需要自举，输入是脉冲电流，输入电容与 EMI 要重点处理。压差极大或需要扩流时可考虑多相 Buck。', link: '#/topology/buck' };
    }
    if (v.rel === 'up') {
      return { name: 'Boost（升压）', why: '非隔离升压的标准方案，输入电流连续、驱动简单。但必须处理右半平面零点与输出短路保护，升压比超过 5 倍时建议改用隔离拓扑或级联方案。', link: '#/topology/boost' };
    }
    return { name: '四开关 Buck-Boost / SEPIC / Ćuk', why: '输入电压可能高于也可能低于输出时：要最高效率选四开关 Buck-Boost（两个半桥 + 单电感，可平滑切换模式）；要单管最简单选 SEPIC（正输出）或 Ćuk（负输出），代价是效率与器件应力。本版尚未收录，可先参考 Buck/Boost 两页的设计逻辑。' };
  }

  /* ---------------- 拓扑详情 ---------------- */
  function topoDetail(id, root) {
    var t = S.topologies.filter(function (x) { return x.id === id; })[0];
    if (!t) return notFound();

    var res = null;
    if (t.chartParams) {
      var fn = S.calc[t.id];
      if (fn) res = fn(t.chartParams);
    }

    root.innerHTML = ''
      + '<div style="display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap">'
      + '  <div style="flex:1;min-width:280px">'
      + '    <div class="chips" style="margin-bottom:8px">'
      + t.tags.map(function (g) { return '<span class="badge ' + (g === t.family ? 'acc' : '') + '">' + g + '</span>'; }).join('')
      + '    </div>'
      + '    <h1>' + t.name + '</h1>'
      + '    <div class="mono" style="color:var(--tx-3);font-size:12.5px;margin-top:4px;letter-spacing:.5px">' + t.en + '</div>'
      + '    <p class="lead" style="margin-top:12px">' + t.lead + '</p>'
      + '  </div>'
      + '</div>'
      + '<div class="spec-row" style="margin-top:18px">'
      + t.specs.map(function (s) { return '<div class="spec"><div class="k">' + s.k + '</div><div class="v">' + s.v + '</div></div>'; }).join('')
      + '</div>'
      + '<div class="level-hint" style="margin-top:16px"><span id="lvlIco">◐</span><span id="lvlTxt"></span></div>'

      + block('原理：先建立直觉', t.principle.map(function (x) { return '<p>' + x + '</p>'; }).join(''))

      + '<section class="block"><h2>一个周期发生了什么</h2><ol class="steps">'
      + t.steps.map(function (s) { return '<li><b>' + s.t + '</b><span>' + s.d + '</span></li>'; }).join('')
      + '</ol></section>'

      + '<section class="block"><h2>典型波形 <span class="badge" style="margin-left:6px">按本页示例工况实时计算</span></h2>'
      + '<div class="card" id="waveBox"></div></section>'

      + '<section class="block"><h2>核心公式</h2><div class="card">'
      + t.formulas.map(function (f) {
        return '<div class="f-item"><div class="f-name">' + f.n + '</div><div class="formula">' + f.f + '</div>'
          + (f.note ? '<div class="f-note">' + f.note + '</div>' : '') + '</div>';
      }).join('')
      + '</div></section>'

      + '<section class="block"><h2>器件应力</h2><div class="tbl-wrap"><table><thead><tr><th>参数</th><th>表达式 / 取值</th><th>说明</th></tr></thead><tbody>'
      + t.stress.map(function (s) { return '<tr><td>' + s.p + '</td><td class="mono">' + s.v + '</td><td class="muted">' + s.note + '</td></tr>'; }).join('')
      + '</tbody></table></div></section>'

      + '<section class="block"><h2>优点与代价</h2><div class="pc-grid">'
      + '<div class="pc pro"><h4>✓ 优点</h4><ul>' + t.pros.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>'
      + '<div class="pc con"><h4>✕ 代价 / 局限</h4><ul>' + t.cons.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>'
      + '</div></section>'

      + '<div class="lvl-pro">'
      + '<section class="block"><h2>进阶：环路、损耗与工艺</h2>'
      + t.pro.map(function (s) {
        return '<div class="card" style="margin-top:12px"><h3 style="margin-bottom:10px">' + s.h + '</h3>'
          + (s.p ? s.p.map(function (x) { return '<p>' + x + '</p>'; }).join('') : '')
          + (s.list ? '<ul>' + s.list.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '')
          + '</div>';
      }).join('')
      + '</section></div>'

      + '<section class="block"><h2>常见坑（按出错频率排序）</h2>'
      + '<div class="grid" style="gap:10px">'
      + t.pitfalls.map(function (x, i) {
        return '<div class="note warn"><span class="ni">' + (i + 1) + '</span><div><b>' + x.t + '</b><br>' + x.d + '</div></div>';
      }).join('')
      + '</div></section>'

      + '<div class="card" style="margin-top:24px;display:flex;align-items:center;gap:14px;flex-wrap:wrap">'
      + '  <div style="flex:1;min-width:240px"><h3>用自己的规格算一遍</h3><p class="muted" style="margin:4px 0 0">打开 ' + t.name + ' 计算器，输入你的 Vin / Vout / Iout / fsw。</p></div>'
      + '  <a class="btn primary" href="#/calc/' + t.id + '">打开计算器 →</a>'
      + '</div>';

    // 波形
    if (res && res.ok) S.plot.render($('#waveBox'), res.waves);

    updateLevelText();
  }

  function block(title, inner) {
    return '<section class="block"><h2>' + title + '</h2>' + inner + '</section>';
  }

  function updateLevelText() {
    var t = $('#lvlTxt'), i = $('#lvlIco');
    if (!t) return;
    if (state.level === 'pro') {
      t.innerHTML = '当前显示 <b>进阶</b> 层：包含小信号模型、损耗分解、环路补偿与工艺细节。';
      i.textContent = '◆';
    } else {
      t.innerHTML = '当前显示 <b>入门</b> 层：看懂原理与设计流程即可。切到「进阶」可展开小信号、损耗与工艺内容。';
      i.textContent = '◐';
    }
  }

  /* ---------------- 计算器 ---------------- */

  // 正激族 / 桥式族的公共输入字段（它们的计算函数参数名完全一致）
  function xfFields(o) {
    return [
      { k: 'vinMin', l: '最低输入 V<sub>in,min</sub>', u: 'V', d: o.vinMin, step: 1 },
      { k: 'vinMax', l: '最高输入 V<sub>in,max</sub>', u: 'V', d: o.vinMax, step: 1 },
      { k: 'vout', l: '输出电压 V<sub>out</sub>', u: 'V', d: o.vout, step: 0.1 },
      { k: 'iout', l: '输出电流 I<sub>out</sub>', u: 'A', d: o.iout, step: 0.5 },
      { k: 'fsw', l: '开关频率 f<sub>sw</sub>', u: 'kHz', d: o.fsw, step: 10, mul: 1000 },
      { k: 'n', l: '匝比 n = N<sub>p</sub>/N<sub>s</sub>', u: '0 = 自动', d: 0, step: 0.1, hint: '填 0 时按目标 Dmax 自动反算' },
      { k: 'dmax', l: '目标最大占空比', u: '', d: o.dmax, step: 0.01, hint: '0.40 ~ 0.45 常用' },
      { k: 'ripple', l: '纹波系数 r', u: 'ΔIL/Iout', d: o.ripple, step: 0.05, hint: '0.2 ~ 0.4 常用' },
      { k: 'vf', l: '二极管压降 V<sub>f</sub>', u: 'V', d: o.vf, step: 0.05 },
      { k: 'eff', l: '预估效率 η', u: '', d: o.eff, step: 0.01 },
      { k: 'dvout', l: '输出纹波', u: '%', d: 1, step: 0.1 }
    ];
  }

  var CALCS = {
    buck: {
      title: 'Buck 降压计算器',
      sub: '输入规格 → 占空比、电感、电容、器件应力与波形',
      fields: [
        { k: 'vin', l: '输入电压 V<sub>in</sub>', u: 'V', d: 24, step: 0.1 },
        { k: 'vout', l: '输出电压 V<sub>out</sub>', u: 'V', d: 5, step: 0.1 },
        { k: 'iout', l: '输出电流 I<sub>out</sub>', u: 'A', d: 3, step: 0.1 },
        { k: 'fsw', l: '开关频率 f<sub>sw</sub>', u: 'kHz', d: 500, step: 10, mul: 1000 },
        { k: 'ripple', l: '纹波系数 r', u: 'ΔIL/Iout', d: 0.35, step: 0.05, hint: '0.2 ~ 0.4 常用' },
        { k: 'vf', l: '二极管压降 V<sub>f</sub>', u: 'V', d: 0.45, step: 0.05 },
        { k: 'rds', l: 'MOS 导通电阻', u: 'mΩ', d: 20, step: 1, mul: 0.001 },
        { k: 'dvout', l: '输出纹波', u: '%', d: 1, step: 0.1 },
        { k: 'esr', l: '输出电容 ESR', u: 'mΩ', d: 5, step: 1, mul: 0.001 }
      ]
    },
    boost: {
      title: 'Boost 升压计算器',
      sub: '含右半平面零点估算 —— 决定你的环路带宽上限',
      fields: [
        { k: 'vin', l: '输入电压 V<sub>in</sub>', u: 'V', d: 12, step: 0.1 },
        { k: 'vout', l: '输出电压 V<sub>out</sub>', u: 'V', d: 48, step: 0.5 },
        { k: 'iout', l: '输出电流 I<sub>out</sub>', u: 'A', d: 1, step: 0.1 },
        { k: 'fsw', l: '开关频率 f<sub>sw</sub>', u: 'kHz', d: 300, step: 10, mul: 1000 },
        { k: 'ripple', l: '纹波系数 r', u: 'ΔIL/Iin', d: 0.35, step: 0.05 },
        { k: 'vf', l: '二极管压降 V<sub>f</sub>', u: 'V', d: 0.6, step: 0.05 },
        { k: 'rds', l: 'MOS 导通电阻', u: 'mΩ', d: 30, step: 1, mul: 0.001 },
        { k: 'dvout', l: '输出纹波', u: '%', d: 1, step: 0.1 }
      ]
    },
    flyback: {
      title: '反激变换器计算器',
      sub: '匝比、初级电感、电流应力、变压器 AP 与 RCD 钳位',
      fields: [
        { k: 'vinMin', l: '最低输入 V<sub>in,min</sub>', u: 'V', d: 200, step: 1 },
        { k: 'vinMax', l: '最高输入 V<sub>in,max</sub>', u: 'V', d: 400, step: 1 },
        { k: 'vout', l: '输出电压 V<sub>out</sub>', u: 'V', d: 12, step: 0.1 },
        { k: 'iout', l: '输出电流 I<sub>out</sub>', u: 'A', d: 3, step: 0.1 },
        { k: 'fsw', l: '开关频率 f<sub>sw</sub>', u: 'kHz', d: 65, step: 1, mul: 1000 },
        { k: 'n', l: '匝比 n = Np/Ns', u: '0 = 自动', d: 0, step: 0.1, hint: '填 0 时按目标 Dmax 自动反算' },
        { k: 'dmax', l: '目标最大占空比', u: '', d: 0.45, step: 0.01, hint: '0.4 ~ 0.5 常用' },
        { k: 'krp', l: 'CCM 深度 K<sub>rp</sub>', u: 'ΔI/Ipk', d: 0.6, step: 0.05, hint: '1.0 = DCM 临界，0.3 = 深 CCM' },
        { k: 'vf', l: '二极管压降 V<sub>f</sub>', u: 'V', d: 0.5, step: 0.05 },
        { k: 'eff', l: '预估效率 η', u: '', d: 0.85, step: 0.01 },
        { k: 'dvout', l: '输出纹波', u: '%', d: 1, step: 0.1 },
        { k: 'llk', l: '漏感比例 L<sub>lk</sub>/L<sub>p</sub>', u: '%', d: 1.5, step: 0.1 }
      ]
    },
    forward: {
      title: '正激变换器计算器',
      sub: '匝比、复位绕组、输出电感、MOS 应力与变压器 AP',
      fields: xfFields({ vinMin: 200, vinMax: 400, vout: 12, iout: 10, fsw: 100, dmax: 0.45, ripple: 0.3, vf: 0.5, eff: 0.85 })
    },
    forward2: {
      title: '双管正激计算器',
      sub: '每管只承受 Vin —— 拿一半耐压换一只管子',
      fields: xfFields({ vinMin: 300, vinMax: 420, vout: 24, iout: 10, fsw: 100, dmax: 0.45, ripple: 0.3, vf: 0.5, eff: 0.9 })
    },
    pushpull: {
      title: '推挽变换器计算器',
      sub: '低压输入双管交替 —— 注意 2·Vin 应力与偏磁',
      fields: xfFields({ vinMin: 22, vinMax: 26, vout: 48, iout: 5, fsw: 100, dmax: 0.45, ripple: 0.3, vf: 0.5, eff: 0.9 })
    },
    halfbridge: {
      title: '半桥变换器计算器',
      sub: '分压电容 + 隔直电容：天然不偏磁的桥式结构',
      fields: xfFields({ vinMin: 300, vinMax: 400, vout: 12, iout: 20, fsw: 100, dmax: 0.45, ripple: 0.3, vf: 0.5, eff: 0.9 })
    },
    fullbridge: {
      title: '全桥变换器计算器',
      sub: '四管桥式大功率方案：初级电流只有半桥的一半',
      fields: xfFields({ vinMin: 300, vinMax: 400, vout: 48, iout: 20, fsw: 100, dmax: 0.45, ripple: 0.3, vf: 0.5, eff: 0.9 })
    },
    llc: {
      title: 'LLC 谐振变换器计算器',
      sub: '谐振腔参数、增益曲线与 ZVS 边界',
      fields: [
        { k: 'vinNom', l: '额定输入 V<sub>in,nom</sub>', u: 'V', d: 400, step: 1 },
        { k: 'vinMin', l: '最低输入 V<sub>in,min</sub>', u: 'V', d: 360, step: 1 },
        { k: 'vinMax', l: '最高输入 V<sub>in,max</sub>', u: 'V', d: 420, step: 1 },
        { k: 'vout', l: '输出电压 V<sub>out</sub>', u: 'V', d: 12, step: 0.1 },
        { k: 'iout', l: '输出电流 I<sub>out</sub>', u: 'A', d: 25, step: 0.5 },
        { k: 'fr', l: '谐振频率 f<sub>r</sub>', u: 'kHz', d: 100, step: 5, mul: 1000 },
        { k: 'k', l: '电感比 k = L<sub>m</sub>/L<sub>r</sub>', u: '', d: 6, step: 0.5, hint: '4 ~ 10 常用' },
        { k: 'q', l: '品质因数 Q', u: '', d: 0.4, step: 0.05, hint: '0.3 ~ 0.5 常用' },
        { k: 'n', l: '匝比 n = Np/Ns', u: '0 = 自动', d: 0, step: 0.1, hint: '填 0 时按额定点反算' },
        { k: 'vf', l: '二极管压降 V<sub>f</sub>', u: 'V', d: 0.5, step: 0.05 }
      ]
    },
    psfb: {
      title: '移相全桥计算器',
      sub: '移相角、ZVS 判据、占空比丢失与谐振电感',
      fields: xfFields({ vinMin: 300, vinMax: 400, vout: 12, iout: 50, fsw: 100, dmax: 0.45, ripple: 0.3, vf: 0.5, eff: 0.9 }).concat([
        { k: 'lr', l: '谐振电感 L<sub>r</sub>', u: 'µH', d: 50, step: 1, mul: 1e-6, hint: '含变压器漏感' },
        { k: 'coss', l: '单管 C<sub>oss</sub>', u: 'pF', d: 500, step: 50, hint: '查器件手册' }
      ])
    }
  };

  function calcList(p, root) {
    root.innerHTML = '<h1>参数计算器</h1>'
      + '<p class="lead" style="margin-top:8px">全部在一阶模型内完成：伏秒平衡、梯形波电流、ESR 与容性纹波分开计。结果下方给出边界校验，红色项必须改设计。</p>'
      + '<div class="grid g3" style="margin-top:18px">'
      + Object.keys(CALCS).map(function (k) {
        var c = CALCS[k];
        return '<a class="tile" href="#/calc/' + k + '"><span class="icn">∑</span><h3>' + c.title + '</h3><p>' + c.sub + '</p></a>';
      }).join('')
      + '</div>'
      + '<div class="note info" style="margin-top:18px"><span class="ni">ⓘ</span><div>计算器使用与拓扑页相同的引擎（<span class="mono">calc.js</span>），所以拓扑页上的示例波形和这里的结果永远一致。</div></div>';
  }

  function calcView(kind, root) {
    var cfg = CALCS[kind];
    if (!cfg) return notFound();

    root.innerHTML = '<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">'
      + '<h1>' + cfg.title + '</h1><span class="muted">' + cfg.sub + '</span></div>'
      + '<div class="calc-wrap" style="margin-top:18px">'
      + '<div class="card calc-form" id="formCard"><div class="card-h"><h2>输入规格</h2><span class="grow"></span><span class="sub">改动即时重算</span></div>'
      + cfg.fields.map(function (f) {
        return '<div class="field"><label>' + f.l + '<span class="unit">' + f.u + '</span></label>'
          + '<input type="number" data-k="' + f.k + '" step="' + (f.step || 1) + '" value="' + f.d + '" />'
          + (f.hint ? '<div class="hint">' + f.hint + '</div>' : '') + '</div>';
      }).join('')
      + '<button class="btn ghost" id="resetBtn" style="width:100%;justify-content:center;margin-top:4px">恢复默认值</button>'
      + '</div>'
      + '<div>'
      + '  <div class="card"><div class="card-h"><h2>计算结果</h2><span class="grow"></span><span class="badge acc" id="modeBadge"></span></div><div class="res-grid" id="resGrid"></div></div>'
      + '  <div class="card" style="margin-top:14px"><div class="card-h"><h2>边界校验</h2></div><div id="checks" style="display:grid;gap:8px"></div></div>'
      + '  <div class="card" style="margin-top:14px"><div class="card-h"><h2>器件应力</h2></div><div class="tbl-wrap"><table><thead><tr><th>参数</th><th>计算值</th><th>说明</th></tr></thead><tbody id="stressBody"></tbody></table></div></div>'
      + '  <div class="card" style="margin-top:14px"><div class="card-h"><h2>波形</h2><span class="sub">两个开关周期</span></div><div id="chartHolder"></div></div>'
      + '</div></div>';

    var inputs = {};
    cfg.fields.forEach(function (f) { inputs[f.k] = f; });

    function read() {
      var p = {};
      Object.keys(inputs).forEach(function (k) {
        var el = document.querySelector('[data-k="' + k + '"]');
        var v = parseFloat(el.value);
        if (isNaN(v)) v = inputs[k].d;
        p[k] = v * (inputs[k].mul || 1);
      });
      return p;
    }

    function run() {
      var res = S.calc[kind](read());
      var grid = $('#resGrid'), checks = $('#checks'), tb = $('#stressBody'), badge = $('#modeBadge');
      if (!res.ok) {
        grid.innerHTML = res.errs.map(function (e) { return '<div class="note bad" style="grid-column:1/-1"><span class="ni">✕</span><div>' + e + '</div></div>'; }).join('');
        checks.innerHTML = ''; tb.innerHTML = ''; $('#chartHolder').innerHTML = '';
        badge.textContent = '参数无效'; badge.className = 'badge bad';
        return;
      }
      badge.textContent = (res.nums && res.nums.mode) || 'OK';
      badge.className = 'badge ' + ((res.nums && res.nums.mode === 'DCM') ? 'warn' : 'acc');

      grid.innerHTML = res.rows.map(function (r) {
        return '<div class="res' + (r.hi ? ' hi' : '') + '" title="' + (r.note || '') + '">'
          + '<div class="k">' + r.k + '</div><div class="v">' + r.v + '<small>' + (r.u || '') + '</small></div></div>';
      }).join('');

      checks.innerHTML = res.checks.map(function (c) {
        var cls = c.s === 'bad' ? 'bad' : c.s === 'warn' ? 'warn' : 'tip';
        var ico = c.s === 'bad' ? '✕' : c.s === 'warn' ? '!' : '✓';
        return '<div class="note ' + cls + '"><span class="ni">' + ico + '</span><div>' + c.t + '</div></div>';
      }).join('');

      tb.innerHTML = res.stress.map(function (r) {
        return '<tr><td>' + r.k + '</td><td class="mono">' + r.v + ' ' + r.u + '</td><td class="muted">' + (r.note || '') + '</td></tr>';
      }).join('');

      S.plot.render($('#chartHolder'), res.waves);
    }

    document.querySelectorAll('#formCard input').forEach(function (el) {
      el.addEventListener('input', run);
    });
    $('#resetBtn').onclick = function () {
      cfg.fields.forEach(function (f) {
        document.querySelector('[data-k="' + f.k + '"]').value = f.d;
      });
      run();
    };
    run();
  }

  /* ---------------- 公式速查 ---------------- */
  function cheatsheet(p, root) {
    root.innerHTML = '<h1>公式速查</h1>'
      + '<p class="lead" style="margin-top:8px">设计时最常翻的 ' + countFormulas() + ' 条公式。点分类跳转，或直接搜索关键词（如「气隙」「ESR」「右半平面」）。</p>'
      + '<div class="card" style="margin-top:16px"><input id="fq" type="search" placeholder="搜索公式 / 关键词…" style="width:100%;padding:10px 14px;border-radius:10px;background:var(--panel-2);border:1px solid var(--line);color:var(--tx);font-family:var(--sans);font-size:14px;outline:none" /></div>'
      + '<div class="cat-nav" style="margin-top:14px">' + S.formulas.map(function (g) {
        return '<a href="#/cheatsheet" data-jump="' + g.id + '">' + g.name + '</a>';
      }).join('') + '</div>'
      + '<div id="fbody">' + S.formulas.map(function (g) {
        return '<section class="block" id="g-' + g.id + '"><h2>' + g.name + '</h2><div class="card">'
          + g.items.map(function (it) {
            return '<div class="f-item" data-txt="' + (it.n + ' ' + it.note).replace(/"/g, '') + '"><div class="f-name">' + it.n + '</div>'
              + '<div class="formula">' + it.f + '</div>' + (it.note ? '<div class="f-note">' + it.note + '</div>' : '') + '</div>';
          }).join('')
          + '</div></section>';
      }).join('') + '</div>';

    var q = $('#fq');
    q.addEventListener('input', function () {
      var v = q.value.trim().toLowerCase();
      document.querySelectorAll('#fbody .f-item').forEach(function (el) {
        var txt = (el.dataset.txt || '').toLowerCase() + el.textContent.toLowerCase();
        el.style.display = (!v || txt.indexOf(v) >= 0) ? '' : 'none';
      });
      document.querySelectorAll('#fbody section').forEach(function (sec) {
        var any = Array.prototype.some.call(sec.querySelectorAll('.f-item'), function (el) { return el.style.display !== 'none'; });
        sec.style.display = any ? '' : 'none';
      });
    });
    document.querySelectorAll('[data-jump]').forEach(function (a) {
      a.onclick = function (e) {
        e.preventDefault();
        var el = $('#g-' + a.dataset.jump);
        if (el) window.scrollTo({ top: el.offsetTop - 80, behavior: 'smooth' });
      };
    });
  }

  /* ---------------- 搜索 ---------------- */
  function buildSearch() {
    var idx = [];
    S.topologies.forEach(function (t) {
      idx.push({ t: t.name, s: t.en + ' ' + t.tags.join(' '), h: '#/topology/' + t.id, k: '拓扑' });
    });
    Object.keys(CALCS).forEach(function (k) {
      idx.push({ t: CALCS[k].title, s: CALCS[k].sub, h: '#/calc/' + k, k: '计算器' });
    });
    S.formulas.forEach(function (g) {
      g.items.forEach(function (it) {
        idx.push({ t: it.n, s: it.note + ' ' + g.name, h: '#/cheatsheet', k: g.name });
      });
    });
    (S.lessons || []).forEach(function (l) {
      idx.push({ t: '课 · ' + l.title, s: l.goal + ' ' + l.en, h: '#/lesson/' + l.id, k: '学习' });
    });
    idx.push({ t: '错题复习', s: '把答错过的题重做一遍', h: '#/review', k: '学习' });

    var input = $('#q'), pop = $('#qpop');
    function close() { pop.classList.remove('on'); }
    input.addEventListener('input', function () {
      var v = input.value.trim().toLowerCase();
      if (!v) return close();
      var hits = idx.filter(function (x) {
        return (x.t + ' ' + x.s + ' ' + x.k).toLowerCase().indexOf(v) >= 0;
      }).slice(0, 8);
      if (!hits.length) { pop.innerHTML = '<a style="color:var(--tx-3)">没有匹配项</a>'; pop.classList.add('on'); return; }
      pop.innerHTML = hits.map(function (x) {
        return '<a href="' + x.h + '">' + x.t + '<span class="k">' + x.k + '</span></a>';
      }).join('');
      pop.classList.add('on');
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.search-box')) close();
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); input.blur(); } });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    // 支持 ?lv=pro / ?theme=light 深链（也方便截图与打印）
    try {
      var qs = new URLSearchParams(location.search);
      var lv = qs.get('lv'), th = qs.get('theme');
      if (lv === 'pro' || lv === 'basic') state.level = lv;
      if (th === 'light' || th === 'dark') state.theme = th;
    } catch (e) { }

    buildNav();
    applyChrome();
    buildSearch();

    document.querySelectorAll('.level-switch button').forEach(function (b) {
      b.onclick = function () {
        state.level = b.dataset.lv;
        store.set('level', state.level);
        applyChrome();
        updateLevelText();
      };
    });
    $('#themeBtn').onclick = function () {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      store.set('theme', state.theme);
      applyChrome();
    };

    window.addEventListener('hashchange', route);
    route();
  }

  // 给 sync.js 用：后台同步把远端进度合并进来以后，重绘当前页
  S.app = { refresh: route };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
