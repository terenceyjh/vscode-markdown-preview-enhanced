# 本地开发、测试与打包

本文面向此 fork 的阅读控制和图片查看功能。使用方法见 [中文指南](README.zh-CN.md)，代码规范和上游发布流程见 [AGENTS.md](AGENTS.md)。

## 分支与远程仓库

- `origin`：`https://github.com/terenceyjh/vscode-markdown-preview-enhanced.git`
- `upstream`：`https://github.com/shd101wyy/vscode-markdown-preview-enhanced.git`
- 功能分支：`feat/preview-reading-controls`

首次克隆：

```powershell
git clone --branch feat/preview-reading-controls https://github.com/terenceyjh/vscode-markdown-preview-enhanced.git
cd vscode-markdown-preview-enhanced
git remote add upstream https://github.com/shd101wyy/vscode-markdown-preview-enhanced.git
```

已有本地仓库时，先用 `git status` 和 `git remote -v` 检查当前状态；不用重复添加已存在的远程仓库。

## 环境

| 用途                         | 版本或要求                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| 扩展构建、静态检查、单元测试 | Node.js **18.17.1**，以 `.tool-versions` 为准                                                 |
| 项目依赖管理                 | **pnpm 10.28.0**，以 `package.json` 的 `packageManager` 为准                                  |
| VS Code 扩展运行环境下限     | VS Code **1.82.0**                                                                            |
| 浏览器交互测试               | 当前锁文件中的 Playwright **1.62.1** 要求 Node.js **20 或更新版本**；本地使用 Node.js 24 执行 |
| VSIX 打包工具                | 使用 Node.js 20 或更新版本；现有 CI 为 VSCE 固定使用 Node.js 20                               |

切换 Node 版本后，用 `node --version` 确认。扩展的兼容性检查和单元测试仍需在 Node 18 下运行；浏览器测试和打包工具使用较新的 Node。

项目也保留了上游的 Nix 开发环境。使用该环境时，参照 `AGENTS.md` 和 `flake.nix`；以下示例采用 Windows PowerShell。

## 安装依赖

使用支持项目所固定 pnpm 版本的 Corepack：

```powershell
corepack pnpm --version
corepack pnpm install --frozen-lockfile
```

如果终端中另一个 pnpm 版本抢占了命令，可以在当前仓库生成 Corepack 入口，并仅为当前终端调整 PATH：

```powershell
New-Item -ItemType Directory -Force .git/dev-tools | Out-Null
corepack enable pnpm --install-directory .git/dev-tools
$taskTools = (Resolve-Path .git/dev-tools).Path
$env:Path = $taskTools + ';' + $env:Path
pnpm --version
```

后续 `pnpm` 命令应显示 **10.28.0**。`.git/dev-tools` 不进入 Git 提交，也不需要修改系统 PATH。

pnpm 10 提示部分依赖构建脚本被忽略，是仓库目前采用的安装方式。浏览器若未安装，按下面的浏览器测试步骤单独准备 Chromium。

## 构建和调试

在 Node 18 下构建：

```powershell
pnpm build
```

构建会把 Crossnote 的样式、前端脚本和资源复制到 `crossnote/`，并生成 `out/native/`、`out/web/` 等产物。

1. 在 VS Code 中打开仓库目录。
2. 在「运行和调试」中选择 **Extension**，按 **F5**。
3. 在新开的 **Extension Development Host** 中打开 Markdown，再打开 MPE 预览。
4. 使用 `test/markdown/test-lightbox.md` 验收阅读和图片查看功能。

现有启动配置的预启动任务名为 `npm: watch`，实际运行的是项目的 `watch` 脚本。依赖仍使用 pnpm 安装。另一个 **Extension Tests** 启动配置属于上游的旧测试入口，日常单元测试使用下面的 `pnpm test:unit`。

### 修改后如何生效

| 修改内容                         | 操作                                                      |
| -------------------------------- | --------------------------------------------------------- |
| `src/` 中的扩展代码              | 重新构建，然后在开发宿主中运行 `Developer: Reload Window` |
| `media/` 中的脚本和样式          | 在开发宿主中运行 `Developer: Reload Webviews`             |
| `package.json`、配置项或翻译声明 | 重载开发宿主窗口                                          |
| 当前日常使用的已安装版本         | 重新打包、安装 VSIX，再重载普通 VS Code 窗口              |

开发宿主中的改动不会自动替换日常安装的扩展。

## 验证

### 静态检查和单元测试

在 Node 18 下执行，先构建再测试：

```powershell
pnpm check:all
pnpm build
pnpm test:unit
```

`check:all` 包括 ESLint、Prettier 和 TypeScript。单元测试会读取构建产物，检查原生 bundle 是否能在 Node 18 环境加载，并验证必须随包分发的文件。

### 浏览器交互测试

切换到 Node.js 20 或更新版本后执行：

```powershell
pnpm test:reading-controls:browser
```

该脚本通过 `@vscode/test-web` 已有的 Playwright 依赖启动 Chromium，使用真实 Crossnote 预览，测试内容和图片均由本地生成。测试会阻止外部 HTTPS 请求，不依赖远程示例图片。

若缺少对应 Chromium，可定位当前依赖中的 CLI 并安装：

```powershell
$playwrightCli = node -p "require('path').join(require('path').dirname(require.resolve('playwright/package.json', {paths:[require('path').dirname(require.resolve('@vscode/test-web/package.json'))]})), 'cli.js')"
node $playwrightCli install chromium
```

若已有兼容的 Chromium，也可以显式指定其可执行文件：

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = 'C:\path\to\chrome.exe'
pnpm test:reading-controls:browser
```

测试覆盖：

- 正文宽度和字号、数值边界、复位、宿主参数更新、实时 Markdown 更新。
- 目录侧栏、窄窗口、打印、重新打开和幻灯片模式。
- 延迟 React 首次渲染时，阅读工具条仍能正常显示。
- 目录的 1–6 级标题、Setext 标题、跨级缩进、同名标题跳转、章节折叠、实时更新，以及与原有目录按钮同步。
- 图片初始适配、缩放滑条、Ctrl＋滚轮的鼠标位置锚定，以及与整页缩放隔离。
- 拖动平移、四边和四角到达窗口中心、大图与小图、窗口缩放、复位、关闭和键盘焦点。

如需保留阅读工具条或目录截图，可分别设置 `MPE_READING_SCREENSHOT`、`MPE_TOC_SCREENSHOT` 为可写的 PNG 绝对路径；测试结束时浏览器和临时文件会被清理。

### 手动验收

[离线验收页](test/markdown/test-lightbox.md) 使用仓库内的 SVG 示例，可以直接在开发宿主或已安装扩展中打开。安装 VSIX 后至少检查一次实际 VS Code 界面。

Windows 下若在测试的清理阶段遇到临时 bundle 文件的 `EPERM` 或 `EBUSY`，先确认没有其他测试进程同时运行，待文件占用解除后重跑失败的测试。持续失败时保留具体路径和错误；清理阶段失败仍应作为失败处理。

### 有限性能测量与真实 webview 验收

本次优化分支为 `codex/preview-performance`。测量结果、范围和剩余开销见 [性能记录](PREVIEW-PERFORMANCE.md)。浏览器测试和下列命令均通过 `test/run-preview-browser.js` 获取仓库父目录下的 `.md-renderer-benchmark.lock`；与同级渲染器任务串行使用 CPU/GPU。锁中记录监督进程及测试进程 PID。锁已占用时直接退出，不自动删除。先核验原持有者及其测试进程都已退出，再人工处理陈旧锁。

使用 Node 20+，先构建，再显式选择一个场景：

```powershell
# 固定输入数，比较完成时间；默认短文档，默认原实现与当前实现各一次
pnpm test:preview:performance --fixture short --steps 24
pnpm test:preview:performance --fixture long --steps 24 --variants baseline,updates,current --trace --gpu
# 固定三秒动作，比较吞吐量，不与固定输入数的总耗时混算
pnpm test:preview:performance --fixture long --duration 3000
# 目录打开、从正文中段开始
pnpm test:preview:performance --fixture long --steps 24 --position middle --toc
# 本机独立 VS Code 开发宿主：普通预览、自定义编辑器、Side Panel、参数同步
pnpm test:preview:webview
```

可选语料为 `short`（25 段）、`medium`（250 段）、`long`（1,000 段）、`rich`（120 组公式/图片/表格）和 `table`（600 行单表）。语料由 `test/preview-performance-corpus.js` 生成，长文档 SHA-256 与交接冻结副本一致；不依赖同级项目。`baseline` 读取提交 `32237ac` 的阅读脚本和样式，`updates` 读取第一阶段 `7b444bc`，`current` 读取工作区实现。没有阅读布局脚本时 Crossnote 适配器使用原有路径。

`--trace` 保存输入阶段 Chromium trace；`--gpu` 用本机 `nvidia-smi` 每 200 ms 采样整卡利用率，不能据此归因到测试进程。结果还记录帧分布、长任务、CDP 样式/布局耗时、进程 CPU、JS heap 和 Windows 工作集，以及松手后、跳转和源码定位的观测。`--output` 可指定独立输出目录，默认在 `.git/preview-performance/<时间>-<语料>`，每次测量应使用新目录。

监督进程在 60 秒上限或中断时终止自己启动的测试树；正常退出时关闭浏览器，并验证 browser server 已退出。真实宿主使用独立 profile、extensions 目录和 Crossnote 配置，不安装 VSIX、不改日常设置或工作区信任。Windows 自动定位本机 Code.exe，也可用 `VSCODE_EXECUTABLE_PATH` 指定。宿主结果、日志和截图保留在 `.git/preview-performance/native-<时间>`。这些测试仍可能影响桌面，使用前确认电脑当前可供短测；不要循环运行压力矩阵。

## 文件与实现要点

| 文件                                 | 职责                                 |
| ------------------------------------ | ------------------------------------ |
| `src/preview-provider.ts`            | 注入阅读与看图资源，并与预览交换消息 |
| `src/preview-reading-controls.ts`    | 阅读参数默认值、范围校验和 HTML 头部 |
| `src/extension-common.ts`            | 保存阅读参数，并同步到其他预览       |
| `media/reading-controls.js` / `.css` | 正文宽度与字号工具条、标题侧栏目录   |
| `media/lightbox.js` / `.css`         | 图片适配、缩放、平移、复位与退出     |
| `l10n/bundle.l10n*.json`             | 工具条和看图控件的界面翻译           |
| `test/reading-controls.browser.js`   | 阅读与图片查看的浏览器回归测试       |

### 阅读工具条

参数保存在扩展的 `globalState` 中，键名为 `previewReadingPreferences`。默认值为 `{ width: 100, fontSize: 16 }`；这些参数没有额外注册为 VS Code 设置项。

Crossnote 会在 `document.body` 上挂载并发 React root。阅读工具条须等预览节点出现后再挂载，并处理根节点替换；提前插入 body 会在首次渲染时被清除。`media/task-checkbox.js` 已负责缓存并共享 `acquireVsCodeApi`，其他脚本应复用这一入口。

宽度、居中和字号写入只匹配正文的 `media=screen` CSS 声明，不再改变向整个 DOM 继承的根变量。滑条合并同帧输入；数字提交、复位、最终 change 和 pagehide 同步应用最终值。相同声明和控件值不重复赋值，数字草稿及尚未保存的本地修改保留。

`media/preview-layout.js` 在至少 80 个可参与的直属段落/代码块时启用 `content-visibility: auto` 和记忆高度。它不增删包装容器，不拆分表格、列表、公式或任意 HTML；未访问高度只是估计值。宽度变化时取消旧空闲任务，以文字 Range 为阅读锚点；停止后每个空闲片段最多准备一个自然块，总共只预排两个邻近块。滚动由 Chromium 提高可见区域优先级，导航前额外准备目标两侧各至多 24 个参与块。打印时屏幕规则失效，全部内容正常排版。这些工作仍在浏览器主线程执行。

Crossnote 原有的逐源码节点 `offsetTop` 扫描会强制展开屏外内容。`scripts/patch-crossnote-preview.js` 对固定 `crossnote@0.9.44` 发布包的五个边界作可复现适配：源码行位置表、目标准备、文字候选几何读取、选区端点准备、长文档源码直接定位。Gulp 等待所有资源复制结束，再检查原 bundle 的 SHA-256 和每处唯一匹配并应用适配；依赖变更会使构建失败，须先审查并更新适配及回归。不可编辑生成的 `crossnote/webview/preview.js` 或 node_modules 来维护功能。

源码位置表只读取顶层盒子及已准备内容，屏外内部行位置使用插值；精确跳转先准备目标。源码/DOM 文字索引与宽度无关，继续由 Crossnote 缓存。没有适配标记、缺少 CSS/可见性事件支持时，屏外策略自动回退；包括当前从 CDN 加载原始 Crossnote 的 Web 扩展。直接宽度优化仍生效，未声称 Web 扩展也有相同屏外收益。

### 标题侧栏目录

顶部目录按钮委托 Crossnote 原有的目录开关，共享其侧栏宽度、展开状态和本地记忆。按钮定位依赖当前固定 Crossnote 版本的 `.topbar` 控件顺序；升级依赖后应运行浏览器回归验证。

目录内容读取预览中已经解析的 `h1`–`h6`，不使用正则扫描 Markdown。这样代码块里的伪标题不会进入目录，也能补齐上游目录遗漏的 Setext 标题。已有标题 ID 保留；没有 ID 的标题只在预览 DOM 中分配不冲突的临时锚点，不改写源文件。正文和原有目录容器更新时，局部 MutationObserver 会刷新目录；目录关闭时停止观察。

章节使用原生 `details` / `summary` 折叠。跳转根据工具条实际高度预留空间，窄窗口换行时仍能看到目标标题。手动验收示例为 `test/markdown/test-toc.md`。

### 图片查看

初始适配保留图片比例，限制在窗口宽高的 95% 内，且不主动放大小图。显示缩放范围为初始适配尺寸的 100%–800%。

平移限制按当前显示尺寸计算：

```text
displayWidth  = fittedWidth  × zoom / 100
displayHeight = fittedHeight × zoom / 100
panX ∈ [−displayWidth / 2,  +displayWidth / 2]
panY ∈ [−displayHeight / 2, +displayHeight / 2]
```

这样图片边缘和角可以到达视口中心，中心仍落在图片范围之内，图片不会完全离开视野。空白来自查看器的平移范围，不写入原图。

看图模式在 window 捕获阶段接管滚轮，早于 Crossnote 在 document 上的整页缩放监听；关闭看图后立即恢复事件流。图片查看每次打开都会清除上一次的缩放和平移。

增加界面文案时，需要同步所有 `l10n` bundle；`package.json` 的 `l10n` 指向 **目录** `./l10n`。

## 生成和安装 VSIX

使用较新的 Node，并保持当前终端中的 pnpm 版本正确。以下 VSCE 版本与仓库现有测试工作流保持一致：

```powershell
pnpm dlx @vscode/vsce@3.9.2 package --no-dependencies --out markdown-preview-enhanced-reading-controls.vsix
```

预打包脚本会执行冻结锁文件安装和构建。`--no-dependencies` 适用于本项目已经由 esbuild 打包运行时依赖的方式，避免 VSCE 使用 `npm list` 检查 pnpm 布局。

安装：

```powershell
code --install-extension .\markdown-preview-enhanced-reading-controls.vsix --force
```

随后在普通 VS Code 中运行 `Developer: Reload Window`。如果只是替换了前端资源，可以使用 `Developer: Reload Webviews`。

VSIX 保留现有扩展 ID、发布者和版本号，`*.vsix` 由 Git 忽略。本地打包不要传入额外版本参数或手工改版本号；正式版本流程按 `AGENTS.md` 和 `.github/workflows/release.yml` 执行。

## 提交与推送

```powershell
git diff --check
git status --short
git add <本次修改的文件>
git commit -m "Describe the change"
git push origin feat/preview-reading-controls
```

推送目标为个人 fork 的 `origin`。现有 `.github/workflows/test.yml` 只在推送 `develop` 或向 `develop` 发起 PR 时运行；单独推送此功能分支不会自动触发该工作流。
