# SMPS Lab · 开关电源工程工作台

一个**零依赖、可离线、双击即开**的开关电源学习与设计工作台。既能把「拓扑原理 → 参数计算 → 器件应力 → 常见坑」当手册查，也能当成训练场用：12 节课、50 道题，先猜后看、动手调参、答错进复习队列。

```
smps-lab/
├─ index.html              入口（双击即可打开）
├─ assets/
│  ├─ css/app.css          深/亮双主题样式
│  └─ js/
│     ├─ calc.js           计算引擎（纯函数，无 DOM，可在 Node 里单测）
│     ├─ plot.js           SVG 波形绘图（手写，无图表库）
│     ├─ learn.js          学习模式：路径、判分、错题队列
│     └─ app.js            hash 路由 + 各视图
├─ data/
│  ├─ lessons.js           12 节课 + 50 道题（预测题 / 检查点 / 数值题）
│  ├─ topologies.js        拓扑内容：非隔离（Buck / Boost）
│  ├─ topologies-forward.js  正激族（正激 / 双管正激 / 推挽）
│  ├─ topologies-bridge.js   桥式族（半桥 / 全桥 / LLC / 移相全桥）
│  └─ formulas.js          公式速查（6 组 · 50 条）
├─ tools/serve.mjs         可选的本地预览服务器
└─ README.md
```

## 预览

![首页](preview-home.png)

![学习路径](preview-learn.png)

![拓扑图鉴（按非隔离 / 隔离分组）](preview-topo.png)

![移相全桥计算器](preview-calc.png)

## 打开方式

**方式一（推荐，最简单）**：双击 `index.html`。`file://` 协议下全部功能可用，不联网、不上传任何数据。

**方式二（本地服务器）**：

```bash
node tools/serve.mjs        # 默认 http://127.0.0.1:8080
node tools/serve.mjs 5173   # 指定端口
```

## 已实现

| 模块 | 内容 |
|---|---|
| 学习路径 | **12 节课 · 50 道题 · 5 个模块**（建立直觉 / 非隔离三兄弟 / 隔离与变压器 / 桥式与大功率 / 设计闭环）。每节课固定四段：先猜（2~3 道预测题，答错比答对更有价值）→ 讲清楚（一页精讲 + 公式）→ 实验台（拖滑块实时看参数联动）→ 检查点（判分，容差 5 %，附解析）。答错的题自动进复习队列，重做答对才出队；进度存本地，首页显示掌握度 |
| 拓扑图鉴 | **10 个拓扑**：非隔离 Buck / Boost；隔离 反激 / 正激 / 双管正激 / 推挽 / 半桥 / 全桥 / LLC / 移相全桥。每个拓扑：原理直觉 → 一周期时序 → 实时波形 → 核心公式 → 器件应力表 → 优缺点 → 常见坑（按出错频率排序），并按「非隔离 / 隔离」分组 |
| 拓扑选型决策 | 三个下拉（是否隔离 / 功率量级 / 电压关系）→ 推荐拓扑 + 推荐理由 + 直达链接 |
| 参数计算器 | **10 个计算器**，输入即算：占空比、匝比、电感、电容、峰值电流、临界电感、RHP 零点、变压器 AP、RCD 钳位、LLC 谐振腔、PSFB 移相角与 ZVS 判据等，并给出**边界校验**（红/黄/绿）与器件应力表 |
| 公式速查 | 50 条常用公式，分「基础关系 / 器件参数 / 磁学 / 损耗与热 / 环路 / 单位换算」，支持关键词过滤 |
| 入门 / 进阶双层 | 顶栏切换。「入门」只讲原理与流程；「进阶」展开小信号模型、损耗分解、环路补偿、工艺细节。切换状态本地保存 |
| 全局搜索 | 顶栏搜索框直接搜拓扑、计算器、公式 |
| 主题 | 深色 / 亮色，状态保存；打印时自动隐藏侧栏与顶栏 |

深链参数：`index.html?lv=pro#/topology/flyback` 直接以进阶层打开某页，`?theme=light` 强制亮色。

## 学习模式怎么用

「查」和「会」是两件事。看懂一页拓扑图，合上页面就忘——因为阅读只是输入，没有输出与反馈。所以学习路径按下面的回路设计：

1. **先猜**：每节课开头 2~3 道预测题，不给任何提示，凭直觉选。答错立刻显示正确项 + 解析，并**记录这次错误**。
2. **再看**：带着刚才的分歧读讲解，注意力会落在你真正缺的那块。
3. **动手**：实验台拖动滑块（频率、纹波系数、匝比、占空比……），结果芯片实时联动——公式里的量怎么互相牵制，是拖出来的，不是背出来的。
4. **收口**：检查点题目判分。选择题点选项即判；数值题输入数值，容差 5 %，答案由同一套 `calc.js` 算出，所以和计算器页永远一致。
5. **复习**：答错的题进队列（`#/review`），重做答对才消失。队列只收错题——做对的题重复做只是自我安慰。

进度存在浏览器 `localStorage`（键 `smps.learn`），不需要账号、不联网。清空浏览器数据会重置进度。

## 设计取舍

- **不用框架、不用打包**：三个 JS 文件用普通 `<script>` 顺序加载，`file://` 下也能跑。代价是没有模块系统，靠 `window.SMPS` 命名空间约定，但省掉了 Node 工具链、`node_modules` 和构建步骤——这个项目的内容量不值得引入这些。
- **计算与内容分离**：`calc.js` 是纯函数，页面只负责渲染。所以拓扑页上的示例波形和计算器里算出来的数字**永远一致**，不会出现「文档写一套、计算器算一套」。
- **计算器给校验，不只给数字**：每个结果都附红/黄/绿提示（占空比越界、进 DCM、MOS 耐压不足、RHP 零点过低……）。数值本身没有意义，边界才有。
- **公式用 HTML + CSS 分式手写**：不引 MathJax/KaTeX（几百 KB，还要处理离线字体）。`.frac` 类用两层 span 做出分式，够用且零成本。
- **题目答案与计算器同源**：数值题的标准答案都取自 `calc.js` 在同样规格下的输出（如反激例题 n=13.1、Vds=564 V、Ipk=0.67 A、Lp=3.43 mH），写进 `data/lessons.js` 时逐条核对过。下一步会改成「题目只声明规格、运行时现算」，这样改计算模型时题目答案自动跟着变。

## 计算模型与假设

一阶工程模型，用于定方向与初值：

- **Buck**：CCM 设计，`D=(Vout+Vf)/(Vin+Vf)`，`L=(Vin−Vout)D/(ΔIL·f)`，输出纹波拆成容性 `ΔIL/(8fC)` 与 ESR `ΔIL·ESR` 两部分。
- **Boost**：`D=1−(Vin−Iout·Rds)/(Vout+Vf)`，`L=Vin·D/(ΔIL·f)`，`C=Iout·D/(f·ΔV)`，并估算右半平面零点 `fRHP=(1−D)²(Vout/Iout)/(2πL)`。
- **反激**：匝比由目标 `Dmax` 反算，`VOR=n(Vout+Vf)`；`Ipk=Pin/(Vin,min·Dmax(1−Krp/2))`；`Lp=(Vin,min·Dmax)²(1−Krp/2)/(Krp·Pin·f)`；AP 法粗选磁芯（`Kw=0.3, J=4 A/mm², Bm=0.25 T`）；RCD 钳位取 `1.5×VOR`。
- **正激族**：`Vout=D·Vin/n`，`n=Vin,min·Dmax/(Vout+Vf)`，`L=(Vout+Vf)(1−Dmin)/(r·Iout·f)`；单管正激 `Vds=Vin,max/Dmax` 并给出复位绕组 `Nr/Np=Dmax/(1−Dmax)`；双管正激 `Vds=Vin`；推挽 `Vout=2D·Vin/n`、`Vds=2·Vin`。
- **桥式族**：半桥 `n=Dmax·Vin,min/(Vout+Vf)`、`Vds=Vin`，并估算隔直电容 `Cb=Ipri·Dmax/(f·ΔV)`；全桥 `Vout=2D·Vin/n`；移相全桥按 `Deff=1−φ/180°` 给出移相角、ZVS 能量判据 `½Lr·Ipri² ≥ Coss·Vin²`、死区 `tdead=2Coss·Vin/Ipri` 与占空比丢失 `ΔD=2Lr·Ipri·f/Vin`。
  推挽 / 半桥 / 全桥 / 移相全桥的输出电感电流纹波频率是 `2·fsw`，所以 `L=(Vout+Vf)(1−2Dmin)/(2·r·Iout·f)`、`C=ΔIL/(16·f·ΔV)`——这两处比 Buck 多一个 2，少算会让电感和电容都偏大一倍。
- **LLC**：FHA 近似，`n=Vin,nom/(2(Vout+Vf))`、`Rac=(8/π²)n²·Rout`、`Z0=Q·Rac`、`Lr=Z0/(2πfr)`、`Cr=1/(2πfr·Z0)`、`Lm=k·Lr`，增益 `M(fn)` 按 Q 曲线求解工作频率，并给出 ZVS 所需的励磁电流峰值。

**变压器 AP 估算**：`AP=2·Vp·D·T·Irms/(Bm·Kw·J)`（单极性，Bm=0.2 T）；桥式/推挽双向磁化时系数减半，再按 `coreHint()` 映射到 EE 磁芯型号。

**未建模**：开关损耗、驱动损耗、磁芯损耗曲线、温升、二极管反向恢复、漏感尖峰的时域波形、闭环稳定性（只给 fRHP 与带宽上限提示）。

> ⚠️ 所有结果为一阶估算，**不能替代**器件手册、仿真与实测。量产设计必须按厂商数据手册复核损耗、降额、安规（IEC 62368-1）与热设计。

## 怎么扩展

**加一个拓扑**（比如有源钳位正激）：

1. 在 `assets/js/calc.js` 里加 `forward(p)`，返回结构照抄现有函数：
   ```js
   { ok, rows:[{k,v,u,note,hi}], stress:[...], checks:[{s:'ok'|'warn'|'bad',t}],
     waves:[{title,unit,lines:[{name,color,pts:[[t,y],...]}]}], nums:{...} }
   ```
2. 在 `data/topologies.js`（或新建一个 `data/topologies-xxx.js`，末尾用 `SMPS.topologies.push(...)`）里加一条（字段：`id,name,en,family,tags,lead,specs,chartParams,principle,steps,formulas,stress,pros,cons,pitfalls,pro`）。新增文件记得在 `index.html` 里按序加 `<script>`。
3. 在 `assets/js/app.js` 的 `CALCS` 字典里加字段定义，路由与导航会自动接上（`id` 必须与 calc 函数名一致，`chartParams` 的键名必须与函数读的参数名一致）。

**加一条公式**：直接在 `data/formulas.js` 对应分组里加 `{ n, f, note }`，`f` 里用 `SMPS.frac(a, b)` 写分式、`<sub>` 写下标。

**加一节课**：在 `data/lessons.js` 的 `L.push({...})` 里加一条。字段：

```js
{ id:'l13', m:'m5', title:'…', en:'…', goal:'…', min:10, topo:'flyback', level:'pro',
  body:[ {p:'HTML 段落'}, {f:['公式HTML','注释']},
         {demo:{calc:'flyback', base:{...}, ctrl:[{k,label,min,max,step,unit}], show:['匝比','初级电感']}},
         {note:{s:'tip', t:'…'}} ],
  sum:'一句话总结', ref:{t:'延伸阅读标题', h:'#/topology/flyback'},
  qs:[ {id:'q1301', pre:1, type:'choice', q:'…', opts:['A','B','C'], a:1, why:'解析'} ] }
```

题型：`choice`（单击判分）、`multi`（多选后点提交）、`judge`（对/错）、`num`（数值 + 相对容差 `tol`）。
实验台的 `show` 写结果行名的**子串**即可（如 `'初级电感'`），会先在 `rows` 里找，找不到再去 `stress` 里找。

## 路线图

- [x] 学习路径（12 节课 / 50 题 / 错题队列，v0.3 完成）
- [ ] 题目「声明规格、运行时现算」：数值题答案不再写死，改由 `calc.js` 现算
- [ ] 间隔重复：错题按答错次数与时间排优先级，而不是简单 FIFO
- [ ] 器件选型库（MOSFET / 二极管 / 电容 / 磁芯，按应力筛选）
- [ ] 设计向导（需求 → 拓扑 → 参数 → 选型 → 变压器 → 环路 → 布局 → 测试，可勾选并导出）
- [ ] 文档索引（标准、书单、应用笔记；本地 PDF 索引，不上传）
- [x] 正激 / 双管正激 / 推挽 / 半桥 / 全桥 / LLC / 移相全桥（v0.2 完成，含各自的参数计算与波形）
- [ ] 损耗与温升计算、环路补偿（Type II/III）设计器
- [ ] 有源钳位正激、三电平、交错并联、SEPIC / Ćuk

## 环境

纯静态资源，需要支持 ES2020 与 CSS `color-mix()` 的浏览器（Edge / Chrome 111+、Firefox 113+、Safari 16.2+）。
`tools/serve.mjs` 需要 Node 18+，不安装任何依赖。

手机与平板：`assets/css/app.css` 末尾有 `@media (max-width: 620px)` 断点——顶栏与导航压成可横滑的一行、卡片单列、波形与公式可横向滑动。已在 430 px 视口下逐页验证无横向溢出，因此也能直接被 WebView 外壳加载（见 `../smps-harmony`）。
