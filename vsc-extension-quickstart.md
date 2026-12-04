# MPE fork：开发快速入门

本分支提供正文宽度与字号控制、按标题层级生成的预览侧栏目录、图片缩放和平移，以及边缘居中查看。完整说明见 [中文使用指南](README.zh-CN.md) 和 [开发与打包指南](DEVELOPMENT.md)。

## 1. 获取功能分支

```powershell
git clone --branch feat/preview-reading-controls https://github.com/terenceyjh/vscode-markdown-preview-enhanced.git
cd vscode-markdown-preview-enhanced
```

已有仓库时，先确认当前分支和未提交内容。

## 2. 准备依赖并构建

扩展构建和单元测试使用 `.tool-versions` 中的 Node.js 18.17.1，项目使用 pnpm 10.28.0。

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm build
```

如果当前终端的 pnpm 版本不匹配，按 [开发指南中的 Corepack 步骤](DEVELOPMENT.md#安装依赖) 配置仓库内的命令入口。

## 3. 在 VS Code 中调试

1. 用 VS Code 打开仓库文件夹。
2. 在运行和调试面板选择 **Extension**，按 **F5**。
3. 在新开的开发宿主中打开 `test/markdown/test-lightbox.md`，再打开 MPE 预览。
4. 按该页依次验收宽度、字号、图片缩放、拖动、边角居中和退出。
5. 打开 `test/markdown/test-toc.md`，验收六级标题目录、章节折叠、跳转和实时更新。

修改 `src/` 后重新构建并重载开发宿主；修改 `media/` 后可运行 `Developer: Reload Webviews`。开发宿主不会自动替换日常安装的扩展。

## 4. 运行检查

在 Node 18 下：

```powershell
corepack pnpm check:all
corepack pnpm build
corepack pnpm test:unit
```

浏览器测试另用 Node 20 或更新版本，运行 `corepack pnpm test:reading-controls:browser`。浏览器准备和测试覆盖范围见 [开发指南](DEVELOPMENT.md#浏览器交互测试)。

## 5. 安装到日常 VS Code

按 [生成和安装 VSIX](DEVELOPMENT.md#生成和安装-vsix) 打包，使用「从 VSIX 安装…」或 `code --install-extension <VSIX路径> --force` 安装，再运行 `Developer: Reload Window`。

依赖目录、构建产物和 VSIX 不进入源码提交。
