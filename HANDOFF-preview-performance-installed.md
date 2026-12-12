# 交接：现有预览性能优化已完成，VSIX 已安装，等待试用反馈

更新日期：2026-12-12（Asia/Shanghai）。供新 agent 在 `E:\Code Base\md-reader` 直接续接。

**最新状态：两个优化方向已有实现、回归和测量；优化后的 VSIX 已按用户明确要求安装到日常 VS Code。用户准备自己试用，尚未反馈实际体验，也未确认是否已重载窗口。** 接手后应先核实当前仓库和用户反馈，不要从头重复实施或擅自回滚。

## 1. 用户目标与最新指令

原任务是在现有 MPE / Crossnote 技术栈同时优化：

1. 降低每次阅读宽度/字号更新的样式、排版成本。
2. 优先可见区域及邻近内容，延后屏外排版。

必须保留拖动时实时变宽和真实换行、数字输入、字号、居中、复位、保存重开、多预览同步、目录、图片查看、打印/导出原排版。不要改成松手后才换行，也不要用整页缩放替代正文宽度调整。

2026-12-12 用户明确要求「把优化后的扩展打包成 VSIX，安装到我当前的 VS Code，我试一下效果」。已经完成打包、安装和安装文件核验。随后用户要求本交接文档，以便新开 agent 继续工作；**没有提出新的功能修改、重新测量或发布需求**。

## 2. 仓库、Git 与文档优先级

| 项目               | 状态                                         |
| ------------------ | -------------------------------------------- |
| 仓库               | `E:\Code Base\md-reader`                     |
| 当前分支           | `codex/preview-performance`                  |
| 优化及回归交付提交 | `98d0386`                                    |
| 扩展 ID / 版本     | `shd101wyy.markdown-preview-enhanced@0.8.41` |
| Crossnote          | 精确依赖 `0.9.44`，不是本地路径依赖          |
| 原始定制功能基线   | `9e9c913`                                    |
| 优化前文档基线     | `32237ac`                                    |
| 创建本交接前工作区 | 仅 `?? HANDOFF-preview-width-performance.md` |

本交接提交后 HEAD 会前进，以接手时 `git status --short`、`git log` 为准。原有未跟踪文件 `HANDOFF-preview-width-performance.md` 属于用户文件，不删除、不顺手暂存。此前没有推送、发布、修改版本号或打 tag。

按顺序查看：

1. 本文件：最新安装状态、续接重点。
2. [AGENTS.md](AGENTS.md)：仓库约束。
3. [DEVELOPMENT.md](DEVELOPMENT.md)：现有构建、回归、性能工具、构建适配维护方式。
4. [PREVIEW-PERFORMANCE.md](PREVIEW-PERFORMANCE.md)：2026-12-11 的实现与性能证据。
5. [HANDOFF-track1-existing-preview-optimization.md](HANDOFF-track1-existing-preview-optimization.md)：原任务书、历史诊断、资源约束。

**旧文件的时点不可混淆：** 原任务书里的「尚未实施产品优化」，以及性能记录开头的「没有替换已安装扩展」，都是其编写时点的历史描述。前者已被代码交付取代；后者已被 2026-12-12 用户授权并完成的日常安装取代。性能记录中的测量方法与局限仍有效。

## 3. 已完成的提交

| 提交      | 内容                                                      |
| --------- | --------------------------------------------------------- |
| `7b444bc` | 缩小阅读样式更新范围，合并同帧宽度输入                    |
| `f01fda7` | 延后屏外段落排版，适配源码位置与导航路径                  |
| `2720397` | 修复占位高度与滚动动画相互干扰导致的源码定位偏离          |
| `98d0386` | 有界测试入口、真实 webview 验收、性能证据、用户及开发说明 |

### 阅读更新路径

`media/reading-controls.js` 将宽度、居中、字号写入只匹配正文的 `media=screen` CSS 声明。它使用具体值，不再逐次改变向全文继承的根 CSS 自定义属性。

滑条更新合并到 rAF，只应用同帧最新值；最终 change、数字提交、复位和 pagehide 同步应用最终值。相同声明/控件值不重复赋值，保留数字草稿及 `pendingChanges` 语义。阅读参数更新不重新解析或替换正文。

### 屏外排版

`media/preview-layout.js` 在至少 80 个参与块时启用。参与对象是原始 DOM 的直属独立 `p` / `pre`；显式样式节点不作为新参与对象，不创建包装容器。表格、嵌套列表、标题和任意 HTML 容器不拆分。

- 采用 `content-visibility: auto`、记忆/估计高度，Chromium 负责可见区域及缓冲区的优先级。
- 宽度变化以文字 Range 保持阅读锚点，取消旧空闲任务。
- 停止后每个空闲片段最多准备一个自然块，总共只预排两个邻近块。
- 导航前最多准备目标前后各 24 个参与块。
- 源码位置表只读取顶层盒子及已准备内容，避免逐个读取屏外内部 `offsetTop` 强制展开全文。
- 长文源码同步采用准备目标后的直接跳转，避免原来的滚动动画经过大量中间区域。
- 打印时屏幕规则失效，全部内容正常排版；导出不使用这些阅读样式。

以上仍是浏览器主线程上的延后/分批工作，没有 Worker 接管 DOM，也没有多核 HTML/CSS 排版。

### Crossnote 构建适配：重要维护点

`scripts/patch-crossnote-preview.js` 对固定 `crossnote@0.9.44` 发布包作五个边界适配：源码滚动、源码行位置表、目标准备、文字候选几何读取、选区端点准备。

`gulpfile.js` 等待所有资源复制完成后再适配，并校验原 bundle SHA-256：

```text
6822f2e7c08be6b9235865c4f9ccdcbf806862faeef144be86737920bbcb8ce4
```

每处替换必须唯一匹配；依赖漂移会使构建失败。不要通过删除校验来消除报错，须审查对应 Crossnote 逻辑并更新适配及回归。不要只改 `node_modules` 或会被构建覆盖的 `crossnote/webview/preview.js`。生成 bundle 的标记为 `window.mpePreviewLayoutAdapter = true;`。

缺少适配标记、CSS 或可见性事件支持时，屏外策略回退。当前 Web 扩展从 CDN 加载原始 Crossnote，因此只有直接宽度优化，不能套用桌面版的全部性能收益。

## 4. 已安装的 VSIX：2026-12-12 最新核验

| 项目         | 值                                                                                 |
| ------------ | ---------------------------------------------------------------------------------- |
| 安装包       | `E:\Code Base\md-reader\markdown-preview-enhanced-0.8.41-preview-performance.vsix` |
| 大小         | 23,700,372 字节，约 22.6 MiB                                                       |
| VSIX SHA-256 | `75d342f9d97f496425242333336b9e8f651e43c7f78efd14730fde06effacb7b`                 |
| VS Code CLI  | `C:\Users\11989\AppData\Local\Programs\Microsoft VS Code\bin\code.cmd`             |
| 本机 VS Code | `1.150.0`，x64                                                                     |
| 安装目录     | `C:\Users\11989\.vscode\extensions\shd101wyy.markdown-preview-enhanced-0.8.41`     |
| 扩展注册来源 | `vsix`                                                                             |

实际执行成功：

```powershell
corepack pnpm dlx @vscode/vsce@3.9.2 package --no-dependencies --out markdown-preview-enhanced-0.8.41-preview-performance.vsix
code --install-extension 'E:\Code Base\md-reader\markdown-preview-enhanced-0.8.41-preview-performance.vsix' --force
```

预打包执行了冻结锁文件安装和构建。没有手改版本号。以下六个安装文件的哈希已与工作区产物逐个核验一致；编写本交接时又核验了一次：

```text
media/reading-controls.js
media/reading-controls.css
media/preview-layout.js
crossnote/webview/preview.js
out/native/extension.js
out/web/extension.js
```

**仅看版本号无法区分旧版与这次优化版**，两者都为 0.8.41；需要看文件内容/哈希或适配标记。VSIX 由 Git 忽略，本地存在但不在提交中。

已告知用户：在 VS Code 按 Ctrl+Shift+P，执行 `Developer: Reload Window`（重新加载窗口），再打开 MPE 预览。**尚未确认重载或用户试用结果，不得声称日常运行时已经验证。** 之前的真实宿主自动验收是在独立开发宿主中完成。

## 5. 已有验证：不要当成刚刚重跑

2026-12-11 优化交付时：

- Node **18.17.1**、pnpm **10.28.0**：`check:all`、`build`、单元测试 **270 项**通过；静态检查有既有告警，无错误。
- Node 24：浏览器阅读/目录/图片回归通过，包括合帧、最终提交、草稿、宿主回声、DOM 保留、中段锚点、目录和源码定位、快速滚动、窄窗口、打印及幻灯片。
- 独立真实 VS Code 1.150.0 开发宿主：普通预览、自定义编辑器和 Side Panel 共三个 MPE webview；参数同步及交互短测通过。
- 没有使用 `.git/windows-test-hooks.cjs` 延时 workaround。

2026-12-12 安装任务只重新构建、打包、安装、核验六个文件；没有重跑整套性能矩阵。编写本交接也没有重新跑测试。

### 性能要点

独立 Chromium，1200 × 820，同语料、同驱动，单次样本：

| 场景                          | 原实现 → 当前实现                          |
| ----------------------------- | ------------------------------------------ |
| 长文 1,000 段，固定 24 次输入 | 总完成 2,904 → 406 ms；p95 150.0 → 16.8 ms |
| 同长文固定三秒                | rAF 输入 26 → 182；p95 149.9 → 16.8 ms     |
| 短文固定三秒                  | 两者均 182 次输入，p95 均约 16.8 ms        |
| 120 组公式/图片/表格，24 次   | 总完成 1,798 → 485 ms；p95 83.5 → 33.5 ms  |
| 600 行单表，24 次             | 总完成 547 → 404 ms；总布局仍约 122 ms     |
| 长文中段、目录打开，24 次     | 总完成 2,953 → 413 ms；p95 149.9 → 16.7 ms |

真实开发宿主的当前实现：426 × 703 预览视口，24 次输入约 390 ms、p95 16.8 ms；三预览同时打开再测约 392 ms、p95 16.7 ms。**没有在同一真实宿主测旧版**，不能把独立 Chromium 前后对比冒充真实 VS Code 前后对比。

### 未解决的开销与风险边界

- 首次远距离跳转仍会建立 Crossnote 全文文字索引，约 58–64 ms 长任务；这项宽度无关成本没有消除。
- 富内容未普遍达到 60 FPS；表格、列表、自定义 HTML、超长单段/代码块仍有完整内部布局成本。
- 首次 Markdown 解析、公式/图表生成未改造成增量算法；未访问高度是估计值，不是精确缓存。
- 保留全文文字索引会用内存；中段目录样本当前 JS heap 约 61 MiB，不能声称所有内存指标下降。
- 采用样本的 NVIDIA 整卡峰值最高 37%，未复现历史 100%；整卡数据含其他应用，不能归因到测试进程或证明 GPU 根因已排除。
- 每项只有一个样本，不作普遍性能保证。固定事件数与固定动作时长不要混算。

## 6. 证据与代码入口

| 文件/目录                                             | 用途                                                      |
| ----------------------------------------------------- | --------------------------------------------------------- |
| `media/reading-controls.js` / `.css`                  | 工具条、直接阅读样式、目录交互、合帧更新                  |
| `media/preview-layout.js`                             | 屏外策略、锚点、位置表、目标准备、源码直接定位            |
| `src/preview-reading-controls.ts`                     | 参数校验、保存键、脚本/样式注入                           |
| `scripts/patch-crossnote-preview.js` / `gulpfile.js`  | 固定依赖构建适配及完成顺序                                |
| `test/reading-controls.browser.js`                    | 浏览器功能回归                                            |
| `test/build-artifacts.test.js`                        | 适配结果可复现、拒绝依赖漂移等检查                        |
| `test/preview-performance-corpus.js`                  | 可复现语料生成，不依赖同级项目                            |
| `test/preview-benchmark.js`                           | 独立浏览器性能对比与定位观察                              |
| `test/preview-webview.js` / `preview-webview-host.js` | 独立真实 VS Code 开发宿主验收                             |
| `test/run-preview-browser.js`                         | 共享独占锁、外部 60 秒上限、测试树清理                    |
| `test/preview-performance-results.json`               | 已提交的紧凑性能证据                                      |
| `.git/preview-performance/`                           | 原始 JSON、trace、GPU CSV、日志和真实宿主截图，未纳入 Git |

最后一轮静态、构建、单测日志分别为 `.git/preview-performance/final-static.log`、`final-build.log`、`final-unit.log`。真实宿主证据在 `.git/preview-performance/native-2026-12-11T10-53-39-558Z/`。

采用的长文固定时长样本为 `final-long-duration-serial/`；`final-long-duration/` 与单测同时运行过，已作废。`source-diagnostic*` 为定位故障的诊断运行，不作为性能样本。更早 `.git/preview-width-perf/` 下旧 probe 默认会跑多个场景，**不要裸跑**。

## 7. 本机命令与资源约束

先读 `AGENTS.md` 和 `DEVELOPMENT.md`。不换包管理器，不因命令入口冲突改锁文件。Node 18 用于扩展兼容性；Playwright 与 VSCE 使用 Node 20+，当前普通终端 Node 24.19.0。

本机可用的 Node 18 和固定 pnpm 入口在 `.git/dev-tools/`。在一个临时 PowerShell 终端中：

```powershell
Set-Location 'E:\Code Base\md-reader'
$taskNode18 = (Resolve-Path '.git/dev-tools/node-v18.17.1-win-x64').Path
$taskTools = (Resolve-Path '.git/dev-tools').Path
$env:Path = $taskNode18 + ';' + $taskTools + ';' + $env:Path
node --version  # 应为 v18.17.1
pnpm --version # 应为 10.28.0
pnpm check:all
pnpm build
pnpm test:unit
```

浏览器测试另开使用 Node 20+ 的终端，先确认版本：

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = 'C:\Users\11989\AppData\Local\ms-playwright\chromium-1248\chrome-win64\chrome.exe'
corepack pnpm test:reading-controls:browser
# 以下仅在确有需要且当前可短测时，逐条执行
corepack pnpm test:preview:performance --fixture short --steps 24
corepack pnpm test:preview:performance --fixture long --steps 24 --variants baseline,updates,current --trace --gpu
corepack pnpm test:preview:performance --fixture long --duration 3000
corepack pnpm test:preview:performance --fixture long --steps 24 --position middle --toc
corepack pnpm test:preview:webview
```

关键约束：

- **旧的短测空闲授权不代表现在仍空闲。** 开始有明显桌面影响的测试前确认当前使用情况；本次文档任务不授权重跑压力测试。
- 与同级 `E:\Code Base\md-renderer-next` 共享锁 `E:\Code Base\.md-renderer-benchmark.lock`；CPU/GPU 性能测试必须串行，也不要同时跑构建、单测等重负载污染数据。
- 测试入口会原子获取锁，记录监督/子进程 PID，最多 60 秒。占用时等持有者结束；只有核验持有者及测试进程都退出才能处理陈旧锁。编写本文核验时锁不存在，接手时仍须重新检查。
- 不启动无界限矩阵；从短样例、少量输入/三秒动作开始。若桌面变卡，停止自己启动的测试树，核验残留，不杀用户或其他任务进程。
- 不改系统 GPU、全局硬件加速、工作区信任、输入法配置；无界面浏览器也会消耗物理 GPU。
- 用户可选 MCP 默认禁用；本任务用一次性本地命令足够，不需要额外服务。若要启用可选 MCP，遵循用户的本次授权规则。
- 同级独立渲染器项目只读参考，不修改其实现或 Git，不把任务替换为 Rust 重写。

## 8. 建议新 agent 的下一步

1. 核对当前 Git 和安装状态；先使用本文与现有性能证据，不重复从「是否每次重新解析 Markdown」开始猜测。
2. 接收用户试用反馈；若用户反馈无变化，先确认 `Developer: Reload Window` 已执行、打开的是 MPE 而非内置预览、使用的是本机这个扩展/profile，并检查当前安装内容。不能只用 0.8.41 版本号判断。
3. 若有卡顿、跳动、空白、定位或布局问题，先明确实际样例、触发动作及预览类型，用短时、有界方法复现；保留当前功能与用户改动，作针对性修复。
4. 若用户要求进一步优化，可从首次全文文字索引成本、富内容/长表格、缓存内存或 Web 扩展适配中选与反馈相关的一项；这些是后续候选，不是本轮已承诺或已完成的功能。
5. 修改后运行相关兼容性/功能检查，只有性能行为改变时再做同口径对比；按范围提交自己的文件。后续打包/安装依用户的新任务范围执行，不发布或推送。

## 9. 可直接复制给新 agent 的开场

> 请先读取 `E:\Code Base\md-reader\HANDOFF-preview-performance-installed.md`，然后在当前分支续接。现有技术栈的预览性能优化已有四个提交和回归/性能证据，2026-12-12 的优化 VSIX 已安装到我的日常 VS Code；不要再按旧文档当作尚未实现或尚未安装。先核对状态，并结合我接下来提供的试用反馈继续处理。保留实时宽度换行、目录、图片、源码同步及打印/导出行为，遵守共享性能锁、短测边界和 MCP 默认禁用规则；不要修改同级独立渲染器项目。
