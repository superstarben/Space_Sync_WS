# SMPS Lab · 鸿蒙版（ArkWeb 外壳）

把已经做好的**零依赖静态站点**（`D:\DSH_WorkSpace\smps-lab`）原样装进鸿蒙工程，用系统 Web 内核显示。

- 计算引擎、50 条公式、10 个拓扑、12 节课 / 50 道题、学习进度，**全部原样复用**，一行都没重写；
- 站点本身不联网，所以应用也不需要 `ohos.permission.INTERNET`；
- 页面资源全部打进 `rawfile`，装到手机上完全离线可用。

**当前状态**：已在本机 `DevEco Studio 26.0.0.865` + `HarmonyOS SDK 26.0.0 (API 26)` 上**编译通过**，产物 `dist/smps-lab-unsigned.hap`（418 KB，未签名）。

---

## 先说踩过的坑（第一次 Sync 就失败的那个）

```
ERR_PNPM_FETCH_404  GET https://registry.npmjs.org/@ohos%2Fhvigor-ohos-plugin: Not Found - 404
```

**原因**：`hvigor/hvigor-config.json5` 里写了 `hvigorVersion` 和 `dependencies: { "@ohos/hvigor-ohos-plugin": "7.0.0" }`。hvigor 会把它抄成 `C:\Users\<你>\.hvigor\project_caches\<hash>\workspace\package.json`，然后用 pnpm 去 **npmjs** 拉包——而这个包只随 DevEco 分发，npm 上根本没有，于是 404。

**修法**：`dependencies` 留空，只保留 `modelVersion`，hvigor 就会用 IDE 自带的 `tools\hvigor\hvigor-ohos-plugin`（本机是 6.26.9），全程不联网。

同一次还改掉两个会紧接着报错的问题：

| 问题 | 错法 | 正确写法 |
|---|---|---|
| `hvigorfile.ts` 导出方式 | `export { appTasks } from '@ohos/hvigor-ohos-plugin';` | `export default { system: appTasks, plugins: [] }`（entry 模块用 `hapTasks`） |
| API 版本写法 | `"compatibleSdkVersion": "26.0.0(26)"` → `api version parameter is illegal` | `"compatibleSdkVersion": "26.0.0"` |

---

## 坑二：勾了「自动生成签名」，还是报「未检测到签名配置」

现象：

```
Install Failed: error: failed to install bundle.
code:9568320  error: no signature file.
```

Project Structure 里已经勾了 **Automatically generate signature**，证书也真的生成了（`C:\Users\你\.ohos\config\*.cer / *.p7b / *.p12`），`build-profile.json5` 里的 `signingConfigs` 数组也填好了——但产物依旧是 `entry-default-unsigned.hap`，装的时候自然「没有签名文件」。

**原因**：自动签名只负责「生成证书 + 填 `signingConfigs` 数组」，**它不会替你把这个配置挂到 product 上**。这个工程是我手写的极简 `build-profile.json5`，`products[0]` 里没有 `signingConfig` 字段，于是签名配置虽然躺在文件里，却没有任何 product 引用它，构建就走了无签名分支。

**修法**（一行）：

```json5
"products": [
  {
    "name": "default",
    "signingConfig": "default",   // ← 加这行，值 = signingConfigs[0].name
    "compatibleSdkVersion": "26.0.0",
    ...
```

重新 Build，产物变成 `entry-default-signed.hap`（472 KB；比 unsigned 多出的 44 KB 就是签名块）。

**怎么确认签名真的生效**：构建日志里必须出现

```
Finished :entry:default@SignHap
```

没有这一行，就是没签上，别往下走。

> 另外一个只在命令行构建时才会遇到的坑：`ENOENT: ...\.hvigor\project_caches\<hash>\workspace\node_modules\@ohos\hvigor\bin\hvigor.js`。hvigor 是通过 junction 去读 DevEco 自带的 hvigor 包，被文件访问限制挡住就会报这个。删掉 `workspace` 目录重新 `--sync` 即可；在 IDE 里点 Sync 不会遇到。

---

## 装到真机（本机实测通过）

1. **手机**：设置 → 关于手机 → 连点「软件版本」7 次 → 开发者模式；开发者选项里打开 **USB 调试**；插线选「传输文件」，手机上点**允许**（勾「始终允许」）。
2. **签名**：File → Project Structure → Signing Configs → 勾 Automatically generate signature → 登录华为账号。**做这一步时手机要连着电脑**，因为调试证书里要写入这台手机的 UDID。
3. **运行**：顶部设备下拉选你的手机 → Run 'entry'。或者只想要安装包：Build → Build Hap(s)，产物在 `entry/build/default/outputs/default/entry-default-signed.hap`。
4. **命令行装**（可选，hdc 在 `DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe`）：

```powershell
$hdc = 'D:\Program Files\Huawei\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
& $hdc list targets                                     # 看到手机序列号才算连上
& $hdc install -r "...\entry-default-signed.hap"
& $hdc shell aa start -a EntryAbility -b com.smpslab.workbench
```

**不插线安装**：把 `entry-default-signed.hap` 用微信/网盘/数据线传到手机，在「文件管理」里点开安装（首次需允许「此来源安装应用」）。前提仍是签名有效、手机 UDID 在证书白名单里。

| 报错 | 原因 | 处理 |
|---|---|---|
| `code:9568320` + `no signature file` | 装的是 unsigned 包 / product 没引用 signingConfig | 见上面「坑二」 |
| `code:9568289` / signature verify failed | 证书里没有这台手机的 UDID | 手机连着电脑，重做一次自动签名再 Build |
| `code:9568320` / device unauthorized | 手机上没点「允许调试」 | 拔插线重来 |
| `hdc list targets` 空 | USB 调试没开 / 纯充电线 / 缺驱动 | 换线；装 HiSuite 驱动；`hdc kill` 重试 |
| 换证书后装不上 | 旧包残留 | `hdc uninstall com.smpslab.workbench`（会清掉学习进度） |

---

## 已验证的配置（本机实测）

| 位置 | 字段 | 值 |
|---|---|---|
| `build-profile.json5` | `compatibleSdkVersion` | `"26.0.0"`（= SDK 的 `platformVersion`，**不要**带 `(26)`） |
| `build-profile.json5` | `runtimeOS` | `"HarmonyOS"` |
| `oh-package.json5` | `modelVersion` | `"26.0.0"` |
| `hvigor/hvigor-config.json5` | `modelVersion` | `"26.0.0"` |
| `hvigor/hvigor-config.json5` | `dependencies` | `{}` ← 空，别填插件版本 |
| —— | hvigor / hvigor-ohos-plugin | IDE 自带 6.26.9，不显式声明 |

`modelVersion` 取 SDK 的 `platformVersion`：打开 `D:\Program Files\Huawei\DevEco Studio\sdk\default\sdk-pkg.json`，里面 `data.platformVersion` 就是它。

---

## 命令行编一次（不打开 IDE 也能验）

```powershell
$d = 'D:\Program Files\Huawei\DevEco Studio'
$env:DEVECO_SDK_HOME = "$d\sdk"
$env:NODE_HOME       = "$d\tools\node"
$env:PATH            = "$d\jbr\bin;" + $env:PATH   # PackageHap 会 spawn java，缺了报 "spawn java ENOENT"
Set-Location 'D:\DSH_WorkSpace\smps-harmony'

# 1) 同步（校验工程配置、依赖）
& "$d\tools\node\node.exe" "$d\tools\hvigor\bin\hvigorw.js" --sync -p product=default --no-daemon

# 2) 打包
& "$d\tools\node\node.exe" "$d\tools\hvigor\bin\hvigorw.js" assembleHap --mode module -p product=default --no-daemon
```

产物：`entry/build/default/outputs/default/entry-default-unsigned.hap`。

结束时只会有一句 `WARN: No signingConfig found for product default` —— 未签名是预期的，真机安装要在 IDE 里配签名。

---

## 在 DevEco 里跑起来

1. **File → Open** → 选 `D:\DSH_WorkSpace\smps-harmony`（要选到含 `build-profile.json5` 这一层）。
2. 建议先删掉工程根的 `.hvigor` 目录再 Sync（残留旧缓存会导致仍然报 404）。
3. **File → Project Structure → Signing Configs** → 勾 **Automatically generate signature**（登录华为账号，实名认证免费）。不签名装不了真机。
4. 手机开**开发者模式 + USB 调试**，插上 → 选设备 → **Run 'entry'**（Shift+F10）。
   没有真机就 **Device Manager** 建一个 Phone 模拟器。

---

## 目录

```
smps-harmony/
├── AppScope/
│   ├── app.json5                      # bundleName / 版本 / 应用名
│   └── resources/base/
│       ├── element/string.json        # app_name
│       └── media/app_icon.png         # 桌面图标
├── build-profile.json5                # 编译产品、API 版本、签名位
├── oh-package.json5                   # modelVersion 在这里
├── hvigorfile.ts                      # export default { system: appTasks }
├── hvigor/hvigor-config.json5         # modelVersion + 空的 dependencies
├── dist/smps-lab-unsigned.hap         # 本机编出来的未签名包（418 KB）
└── entry/
    ├── build-profile.json5
    ├── hvigorfile.ts                  # export default { system: hapTasks }
    ├── oh-package.json5
    └── src/main/
        ├── module.json5               # 页面入口、Ability 声明
        ├── ets/
        │   ├── entryability/EntryAbility.ets
        │   └── pages/Index.ets        # ← 外壳本体
        └── resources/
            ├── base/
            │   ├── element/{string,color}.json
            │   ├── profile/main_pages.json
            │   └── media/{icon,startIcon}.png
            └── rawfile/smps-lab/      # ← 整个网页原样在这里
```

**只有 `rawfile/smps-lab/` 需要跟着网页更新**，其余是脚手架。

---

## 改了网页之后怎么同步

```powershell
$raw = 'D:\DSH_WorkSpace\smps-harmony\entry\src\main\resources\rawfile\smps-lab'
Copy-Item 'D:\DSH_WorkSpace\smps-lab\index.html' $raw -Force
Copy-Item 'D:\DSH_WorkSpace\smps-lab\assets'     $raw -Recurse -Force
Copy-Item 'D:\DSH_WorkSpace\smps-lab\data'       $raw -Recurse -Force
```

`preview-*.png` 只是网页端截图，不用拷。拷完重新 Run 即可。

---

## 外壳做了什么（`Index.ets`）

| 处理 | 为什么 |
|---|---|
| `Web({ src: $rawfile('smps-lab/index.html') })` | 本地加载，不发网络请求 |
| `.domStorageAccess(true)` | 打开 localStorage，否则学习进度、主题、难度层级都不会保存 |
| `.javaScriptAccess(true)` | 站点全靠 JS 渲染 |
| `.zoomAccess(false)` | 关双指缩放，避免和页面滚动、滑块冲突 |
| 隐藏横竖滚动条 | 手机上更干净 |
| `onPageEnd` → 收起 LoadingProgress | 首次启动不白屏 |
| `onErrorReceive` → 显示失败原因 | 真机出问题时能看到具体错误 |
| `onBackPress()`：`accessBackward()` → `backward()`，包在 try/catch 里 | 网页内跳转能一层层退，退到底才退出应用；这两个接口可能抛异常 |

`EntryAbility` 只做 `windowStage.loadContent('pages/Index')`。启动瞬间的深色底由 `module.json5` 的 `startWindowBackground: $color:start_window_background`（#0a0e15）负责——原先还调了 `win.setWindowBackgroundColor()`，编译器提示 **该 API 对 phone / tablet / 2in1 不可用**，已删掉。

---

## 移动端适配

网页原来是桌面优先的，这次为手机补了一个 `@media (max-width: 620px)` 断点（在 `smps-lab/assets/css/app.css` 末尾）：

- 顶栏与导航压成一行可横滑（顶部 chrome 从 230 px 降到 95 px）；
- 面包屑隐藏，卡片一律单列，计算结果的网格保持 **2 列**；
- 学习页环形进度竖排、卡片单列；
- 公式块与波形图允许横向滑动（波形最小 520 px 宽，避免坐标轴文字缩成蚂蚁）。

已用 430×2600 视口逐页实测：首页、学习路径、课程页、计算器、拓扑详情、公式速查、错题复习，**均无横向溢出**。

> 顺手修了个真 bug：`grid-template-columns: 1fr` 的**最小宽度是内容的 min-content**，反激计算器页里的器件应力表把整页撑到 552 px（430 视口下溢出 122 px）。改成 `minmax(0, 1fr)` 并给卡片加 `min-width: 0`，表格改为在卡片内部横滚。

---

## 已知限制

1. **不是原生控件**：滚动惯性、下拉手感由 WebView 决定，和 ArkUI 原生列表有差距——对文档 + 计算器这类场景够用。
2. **没有联网能力**：不需要，也就没有权限弹窗与隐私声明里的网络项。
3. **字体**：系统默认中文字体（HarmonyOS Sans），字重随设备。
4. **包体**：网页资源约 325 KB，未签名 HAP 428 KB。
5. **上架**：华为应用市场要求软件著作权 / 备案，属于资质流程；自用直接侧载即可。

---

## 我这边验过什么

- `hvigorw --sync` 通过；`hvigorw assembleHap` **BUILD SUCCESSFUL**（33 个任务，ArkTS 编译 5.9 s）；
- HAP 内 `resources/rawfile/smps-lab/` 12 个文件齐全，与 `smps-lab/` 源文件 SHA256 一致；
- 430 px 视口下七个页面渲染无溢出。

**没验的**：装到真机后的实际手感、返回键在深链（`#/topology/llc` 直达）下的表现——这需要真机 + 签名，你那边跑起来看一眼最快。有问题把 hilog 或报错贴给我。
