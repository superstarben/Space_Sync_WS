# SMPS Lab · 开关电源工程工作台

一个**零依赖、可离线、双击即开**的开关电源学习与设计工作台。既能把「拓扑原理 → 参数计算 → 器件应力 → 常见坑」当手册查，也能当成训练场用：12 节课、50 道题，先猜后看、动手调参、答错进复习队列。

```
smps-lab/
├─ index.html              入口（双击即可打开）
├─ manifest.webmanifest    PWA 清单（「添加到桌面」用）
├─ sw.js                   Service Worker（离线缓存）
├─ assets/
│  ├─ css/app.css          深/亮双主题样式
│  ├─ img/
│  │  ├─ icon-192.png        桌面图标
│  │  ├─ icon-512.png        安装 / 启动画面用
│  │  ├─ icon-maskable-512.png  Android 自适应图标（安全区内缩）
│  │  ├─ icon-180.png        iOS「添加到主屏幕」图标
│  │  ├─ shot-phone.png      安装弹窗截图（窄屏）
│  │  └─ shot-wide.png       安装弹窗截图（宽屏）
│  └─ js/
│     ├─ calc.js           计算引擎（纯函数，无 DOM，可在 Node 里单测）
│     ├─ plot.js           SVG 波形绘图（手写，无图表库）
│     ├─ learn.js          学习模式：路径、判分、错题队列
│     ├─ sync.js           多设备同步：IndexedDB 队列 + 前台推送
│     └─ app.js            hash 路由 + 各视图
├─ data/
│  ├─ lessons.js           12 节课 + 50 道题（预测题 / 检查点 / 数值题）
│  ├─ topologies.js        拓扑内容：非隔离（Buck / Boost）
│  ├─ topologies-forward.js  正激族（正激 / 双管正激 / 推挽）
│  ├─ topologies-bridge.js   桥式族（半桥 / 全桥 / LLC / 移相全桥）
│  └─ formulas.js          公式速查（6 组 · 50 条）
├─ tools/
│  ├─ serve.mjs            可选的本地预览服务器
│  ├─ check-pwa.mjs        PWA 自检（起服务器 → 无头浏览器 → 断网验证）
│  ├─ sync-server.mjs      同步服务端（零依赖，自建用）
│  ├─ check-sync.mjs       同步自检（两个浏览器 profile ≈ 两台设备）
│  └─ build-standalone.mjs 打包成单个 HTML（手机离线用）
├─ dist/
│  └─ smps-lab-standalone.html   单文件离线版（构建产物，可随时重建）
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

**方式三（单文件离线版，给手机用）**：

```bash
node tools/build-standalone.mjs
# 输出 dist/smps-lab-standalone.html（约 313 KB，CSS/JS/数据全部内联）
```

一个文件就是全部：拷到任何设备、用任何浏览器打开即用，不需要服务器、不需要网络。

## 装到手机上（不需要开发者模式、不需要签名）

### 先说结论：为什么原生 HAP 在普通模式下跑不起来

用 DevEco「自动生成签名」得到的是**调试证书**，系统会拦截非开发者模式下的启动：

```
Debugging application cannot run in non developer mode.
```

换成**发布证书**也不行——HarmonyOS NEXT 起只允许安装「应用市场分发的包」或「调试证书签名的包」，发布证书签的 HAP 用 `hdc install` 会报 `9568322 应用来源不可信`。也就是说这条路上**代码改不了任何东西**，只有上架应用市场才能让原生应用脱离开发者模式。

如果只是想在自己手机上随时用，下面两条路都不需要开发者模式、不需要签名、不需要审核。

### 路线 A：单文件版 + 添加到桌面（推荐，零配置）

1. 在电脑上运行 `node tools/build-standalone.mjs`，得到 `dist/smps-lab-standalone.html`。
2. 把这个文件传到手机（微信「文件传输助手」发给自己 / 数据线拷到 `Download` / 云盘），任选其一。
3. 手机上点开它 → 右上角菜单 →「用浏览器打开」。
4. 浏览器菜单里选「添加到桌面 / 添加到主屏幕」，桌面就有了一个图标。

之后断网、飞行模式都能用，进度存在浏览器本地。代价是它由浏览器承载，顶部可能有一条地址栏，不是独立的全屏窗口。

### 路线 B：PWA（推荐，装完是独立窗口）

仓库本身就是完整的 PWA，不需要另装任何工具：

| 文件 | 作用 |
|---|---|
| `manifest.webmanifest` | 应用名、图标、启动方式（`standalone`）、快捷方式（学习 / 拓扑 / 计算器）、安装弹窗用的截图 |
| `sw.js` | Service Worker：首次打开把 18 个资源（HTML / CSS / JS / 数据 / 图标）全部预缓存，之后断网也能开；另含 `sync` / `periodicsync` 的后台同步处理 |
| `assets/img/icon-*.png` | 192 / 512 / maskable-512 / 180（iOS 桌面图标） |
| `index.html` 底部脚本 | 注册 SW（仅 http/https）、接管 `beforeinstallprompt` 显示「安装」提示条 |

**缓存策略**：页面导航 network-first（联网时永远最新，2.5 s 没响应就回退缓存）；CSS / JS / 数据 / 图标 cache-first（命中即返回）。

**部署**：把 `smps-lab/` 整个目录放到任意 **https** 静态托管——GitHub Pages、Gitee Pages、Cloudflare Pages、Netlify、华为云 OBS / 阿里云 OSS 都可以。放好后用手机打开那个地址，等两秒会出现底部「安装」提示条；或从浏览器菜单选「添加到主屏幕」。装完点桌面图标是**独立窗口**，没有地址栏。

本地验证（localhost 也算安全上下文，可以直接测）：

```bash
node tools/serve.mjs 8123
# 浏览器打开 http://127.0.0.1:8123/  → 地址栏右侧出现安装图标
```

**注意**：

- Service Worker 只在 **https** 或 **localhost / 127.0.0.1** 下工作。用 `http://192.168.x.x:8080` 这种局域网地址打开只能当普通网页，既不会离线缓存，也不会出现安装提示。
- 改过 CSS / JS / 数据后，要让已安装的旧版本更新，把 `sw.js` 里的 `VERSION` 改一个值（现在是 `smps-lab-v0.5.2` → 改成 `v0.5.3`），下次打开会自动拉新版本并删掉旧缓存。
- 用 `file://` 双击打开时不会注册 SW（浏览器禁止），这条路径仍然可用，只是没有离线缓存——它本来就不需要网络。

**已实测**（Edge 无头 + CDP，`http://127.0.0.1:8123`）：

```
PASS  manifest 可解析                      errors=[]
PASS  可安装（Page.getInstallabilityErrors）  errors=[]
PASS  Service Worker 已激活                state=activated
PASS  预缓存已填充                          entries=20
PASS  关掉服务器后重新打开页面              app 完整渲染、导航 8 项、calc.js 仍返回 200
```

**自己跑一遍**（会把上面的检查全部重做，并自动起服务器、断网、清理临时文件）：

```bash
node tools/check-pwa.mjs        # 默认端口 8124
node tools/check-pwa.mjs 9000   # 指定端口
```

需要本机装有 Edge 或 Chrome；脚本用 `BROWSER` 环境变量可以指定浏览器路径。

#### 装是装了，但有地址栏 / 每次都弹安装条？

这两种现象都不是"网站坏了"，而是**装错了通道**或**提示逻辑没记住状态**。对症下药：

| 现象 | 真正的原因 | 怎么办 |
| --- | --- | --- |
| 点了「安装」毫无反应 | 浏览器没有走 PWA 安装通道（`beforeinstallprompt` 没触发，或被吞掉） | 再点一次提示条会切换成**手动指路**；仍不行就按下面按平台的步骤装 |
| 装完打开还有地址栏 | 装成了**书签快捷方式**，不是 PWA（WebAPK）。国产浏览器、部分华为/小米自带浏览器、"添加到书签"都属于这种 | 用 **Chrome（Android）** 或 **Safari（iOS）** 重新装；装对了打开是独立窗口、无地址栏 |
| 华为浏览器装不出独立窗口 | 华为浏览器不实现 PWA 安装，只建书签快捷方式 | 点顶栏 **⛶ 全屏** 去掉地址栏；或用 Edge 打开后再安装 |
| 每次打开都弹安装提示条 | 提示条之前没有记忆状态 | v0.5.1 起（v0.5.2 补了华为的说明）：点 ×、或系统弹窗里选「取消」都会记进 `localStorage['smps.ih']`，不再反复打扰；已装成独立窗口也会自动静默 |

**按平台装（只有这两条路是真 PWA）：**

- **Android**：用 Chrome 打开 → 右上角 `⋮` → 「安装应用」/「添加到主屏幕」。如果菜单里只有「添加书签」，这个浏览器就不支持安装。
- **iOS**：必须用 **Safari** 打开 → 底部「分享」→「添加到主屏幕」。Chrome/微信里加出来的只是书签，会有地址栏。
- **鸿蒙 / 华为浏览器**：**不支持**把网页装成应用，菜单里只有「添加到书签」，装出来一定是带地址栏的快捷方式——这是浏览器的限制，代码层面绕不过去。三个替代：
  1. 点顶栏的 **⛶ 全屏** 按钮（v0.5.2 新增），地址栏立刻消失，体验接近独立窗口；
  2. 装 **Microsoft Edge**（华为应用市场里有），用 Edge 打开本站 → 菜单「安装应用」，能装成真正的独立窗口；
  3. 走「路线 A 单文件版」，至少可以离线。

想确认到底装没装成：从桌面图标打开后，**地址栏消失、顶部没有浏览器标签栏** = 成功了。


### 部署到 GitHub Pages

仓库里已经带了 `.github/workflows/pages.yml`，**推一次代码 + 在设置里点一下**即可，之后每次 push 自动发布。

> **前提：仓库必须是 public。** GitHub 免费账号不支持从私有仓库发布 Pages（Pro / Team 才支持）。私有仓库想发布，用 Cloudflare Pages 或 Netlify。

**1. 打开仓库设置** → `Settings` → `Pages` → **Source 选 `GitHub Actions`**（不是 `Deploy from a branch`）。

**2. 推送代码**（只有改到 `smps-lab/` 才会触发构建）

```bash
git add smps-lab .github
git commit -m "更新站点"
git push origin main
```

**3. 等一次 Actions 跑完**（`Actions` 标签页，约 1~2 分钟），地址是：

```
https://<你的用户名>.github.io/<仓库名>/
```

本仓库对应：`https://superstarben.github.io/Space_Sync_WS/`

**关于这个 workflow 的三件事**

- **只发布 `smps-lab/`**。工作区里的 `smps-harmony/`、`.smps-sync/` 等不会被公开——`cp -R smps-lab/. _site/` 之后再删掉 `tools/` 与 `dist/`，产物里只有站点本身。
- **顺带发布单文件离线版**：CI 里会跑一次 `tools/build-standalone.mjs`，把它放到 `…/download/smps-lab-standalone.html`，手机上可以直接下这个文件离线看。
- **没有用 Jekyll**。用 Actions 上传 artifact 的方式发布，文件原样输出，所以不需要 `.nojekyll`，也不会因为下划线开头的文件名被吞掉。

**子路径已验证，线上也验过**。GitHub Pages 的项目站点挂在 `/<仓库名>/` 下，而 PWA 对 `start_url`、`scope`、SW 注册路径、预缓存清单都很敏感。仓库里的路径全是相对写法，本地可以这样复现：

```bash
# 把服务器根目录上移一层，站点位于 /smps-lab/ 子路径下
node tools/check-pwa.mjs 8140 /smps-lab/
```

也可以直接对线上站点跑一遍安装性检查（会跳过断网那一组）：

```bash
SMPS_PWA_URL=https://superstarben.github.io/Space_Sync_WS/ node tools/check-pwa.mjs
```

本仓库线上的实测结果：

```
PASS  页面可打开                  brand=SMPS Lab
PASS  manifest 可解析             errors=[]
PASS  满足安装条件                errors=[]
PASS  Service Worker 已激活       state=activated
PASS  预缓存已填充                entries=18
```

**常见问题**

| 现象 | 原因 |
|---|---|
| 打开是 404 | `Settings → Pages` 的 Source 还是 `Deploy from a branch`；改成 `GitHub Actions` 后重跑一次 workflow |
| Actions 里看不到 workflow | 只改了子目录但 `paths` 没匹配上；用 `workflow_dispatch` 手动触发一次 |
| 装不了 / 没有「安装」提示条 | 必须 https（Pages 默认有）；另外 `manifest` 需要可访问，检查 `…/manifest.webmanifest` 是否返回 `application/manifest+json` |
| 改了内容但页面还是旧的 | 已安装的 PWA 由 SW 缓存兜底，把 `sw.js` 里的 `VERSION` 改个值再推 |

### 那原来的鸿蒙工程呢

`..\smps-harmony\` 里的 ArkWeb 外壳仍然可用：开发者模式下能装、能跑，`hdc install` 与命令行构建的完整流程记在它的 `README.md` 里。只是它受调试签名限制，换机、证书到期、关掉开发者模式都会失效。日常使用建议走上面两条路。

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

进度存在浏览器 `localStorage`（键 `smps.learn`），不需要账号、不联网。清空浏览器数据会重置进度。同时每个答题动作会往 IndexedDB 写一条待同步记录——原因见下一节。

## 多设备同步（可选，自带服务端）

默认不开启，进度只在本机。想「手机答完，电脑上看得到」，需要三件东西：**一个服务端**、**一条离线可排队的队列**、**一个能在页面关掉后继续跑的推送者**。

### 为什么不能只用 localStorage

Service Worker 读不到 `localStorage`。而后台同步恰恰发生在「页面已经关掉」的时候——那时只有 SW 在跑。所以待发送的操作必须写在 **IndexedDB** 里，页面和 SW 都能读。当前设计是：`localStorage` 保存进度快照（页面同步读，逻辑不用改成异步），IndexedDB 保存**操作日志**（`outbox` 待发 / `inbox` 待收）。

### 同步的单位是「一次答题」，不是「整份进度」

每条操作长这样：

```js
{ id: 'dev-a-1767xxxx-3', qid: 'q101', v: 1, t: 1767012345678, dev: 'dev-a' }
```

追加式、带时间戳。合并规则只有一条：**同一个 qid 取时间最新的那次**。好处是两台设备同时答同一题也不会互相覆盖，不需要什么 CRDT，也不存在「谁把谁冲掉了」。服务端只做去重（按 `id`）和按 `since` 增量返回。

### 跑起来

```bash
# 1. 起同步服务端（零依赖，默认 8787）
node tools/sync-server.mjs
#    → 打印：地址 http://127.0.0.1:8787  令牌 8f3c1a...
#    → 数据落在 ../.smps-sync/sync-data.json（刻意放在站点目录之外，
#       否则静态服务器会把它当普通文件吐出去）

# 2. 打开站点 → 学习路径 → 页面底部「同步到多台设备」
#    填地址与令牌 → 保存并同步

# 3. 端到端自检（起两个浏览器 profile，等于两台设备）
node tools/check-sync.mjs
```

令牌也可用环境变量固定：`SMPS_SYNC_TOKEN=mysecret node tools/sync-server.mjs`。

### 「后台」到底靠什么

| 机制 | 触发时机 | 限制 |
|---|---|---|
| `sync`（Background Sync） | 页面在写队列时注册 `smps-sync`；浏览器认为网络可用时唤醒 SW 发送，**页面关掉也生效** | Chromium 系（Chrome / Edge / 三星浏览器）。Safari 与 Firefox 不支持 |
| `periodicsync`（Periodic Background Sync） | 已安装的 PWA 定期唤醒，拉一次别人的进度 | 同样只有 Chromium；实际间隔由浏览器按「站点互动频率」决定，12 小时只是下限，别指望准时 |
| 前台即时同步 | 答题后立刻 `fetch`，失败才进队列 | 全平台可用（Safari 只能靠这条） |

一个容易踩死的细节：**`sync` 事件里如果 promise 正常 resolve，Chrome 会认为「同步完成」，直接把这个 tag 删掉** —— 哪怕你根本没发出去。失败时必须 `throw`，浏览器才会保留 tag 并按退避策略重试。`sw.js` 里 `flush()` 因此返回 `'retry'` 而不是 `false`，由事件处理里转成 reject；这一条是自检脚本抓出来的（最初版本就是静默丢队列）。

### 边界

- 没有账号体系。`Bearer` 令牌 + 随机 `dev` id，适合「自己的几台设备」，不适合开放给外部用户。
- 服务端只存操作日志，没有压缩与清理；每台设备每天几十条量级，一年也就几万条，够用。
- 同步开启**之前**的旧进度没有时间戳（`t=0`），首次与服务器合并时会被服务器上更新的一条覆盖。要避免就先在一台设备上答一遍再开同步。
- iOS Safari 没有 Background Sync：能同步，但只在页面打开时进行。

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
