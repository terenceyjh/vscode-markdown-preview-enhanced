# Markdown Preview Enhanced：阅读与看图增强版

这是 [terenceyjh 的个人 fork](https://github.com/terenceyjh/vscode-markdown-preview-enhanced)，基于 [Markdown Preview Enhanced](https://github.com/shd101wyy/vscode-markdown-preview-enhanced) 增加了正文阅读控制和图片查看功能。

完整功能目前位于 [`feat/preview-reading-controls` 分支](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/tree/feat/preview-reading-controls)。首次克隆时请指定这个分支；仓库默认的 `develop` 分支尚未包含这些改动。

## 功能一览

| 功能           | 操作与范围                                     |
| -------------- | ---------------------------------------------- |
| 正文宽度       | 顶部滑条或数字框，20%–100%，正文居中           |
| 正文字号       | 顶部 − / + 或数字框，8–48 px                   |
| 阅读设置记忆   | 在多个预览间同步，重启 VS Code 后保留          |
| 预览侧栏目录   | 按标题层级缩进，点击跳转，可折叠章节和收起侧栏 |
| 图片查看       | 单击正文中的图片进入看图模式                   |
| 图片缩放       | 底部滑条，100%–800%；也支持 Ctrl＋滚轮         |
| 图片平移       | 按住鼠标左键拖动，边缘和四个角都能移到窗口中央 |
| 图片复位与退出 | ↺ 恢复适配窗口，右上角 × 或 Esc 退出           |

## 安装和升级

### 已经有 VSIX 安装包

安装包名称为 `markdown-preview-enhanced-reading-controls.vsix`，其中包含阅读控制和图片查看功能。

1. 在 VS Code 的扩展面板打开右上角「…」菜单。
2. 选择「从 VSIX 安装…」，打开上述文件。
3. 安装完成后运行命令面板中的 `Developer: Reload Window`（开发人员：重新加载窗口）。
4. 打开一个 Markdown 文件，运行 **Markdown Preview Enhanced: Open Preview**，或使用 **Ctrl＋Shift＋V**。

也可以在安装包所在目录执行：

```powershell
code --install-extension .\markdown-preview-enhanced-reading-controls.vsix --force
```

此 fork 沿用上游的扩展 ID `shd101wyy.markdown-preview-enhanced`，安装后会更新同一个扩展。若要持续使用此定制版，可在该扩展的管理菜单中关闭自动更新，避免后续商店版本覆盖定制功能。

### 还没有安装包

VSIX 是本地构建产物，不作为 Git 源码文件提交。请按 [开发与打包指南](DEVELOPMENT.md) 构建，再按上面的步骤安装。

## 阅读控制

预览顶部工具条包含正文宽度、字号和复位按钮。

- **宽度**：拖动滑条，或输入 20–100 的数字。数字输入后按 Enter，或移开焦点，即可生效。
- **字号**：点击 − / +，或在数字框中输入 8–48。单位为 px。
- **复位**：点击顶部 ↺，恢复 **100% 宽度、16 px 字号**。
- **目录侧栏**：打开目录时，宽度百分比按目录旁边的可用正文区域计算。

参数即时生效，不需要重新渲染整份 Markdown。阅读参数会保存，其他预览和下次打开 VS Code 时会继续使用。

顶部阅读工具条在幻灯片模式和打印时隐藏；这些阅读参数不改变导出文档的排版。

## 预览侧栏目录

点击顶部阅读工具条的 **目录** 按钮，右侧会显示当前文档的目录。再次点击可收起；按钮高亮表示目录已展开。

- 按 Markdown 标题层级排列：`#` 是一级，`##` 是二级，依此类推直到 `######`。
- 支持在标题下一行使用 `===` 或 `---` 的一级、二级标题写法。代码块里的 `#` 和普通加粗文字不作为标题。
- 点击目录文字跳到对应标题；点击有子章节的条目前方箭头，可折叠或展开该章节。
- 拖动目录左侧边界可调整侧栏宽度。正文宽度百分比按剩余区域计算。
- 正文修改后目录自动更新；同名标题分别跳到各自的位置。没有标题时显示提示。

目录只在预览里生成，不会在 Markdown 源文件中插入文字。原有的右上角目录图标仍然可用，与顶部按钮共用展开状态。

## 图片查看

### 打开和缩放

单击预览正文中的图片，进入深色背景的看图模式。

进入时的 **100%** 是适配窗口后的初始大小，图片最长不超过窗口相应尺寸的 95%；小图保持原始大小，不会在打开时自动拉伸。

- 拖动底部的「图片缩放」滑条，在 **100%–800%** 间调整。
- 将鼠标放在图片区域，按住 **Ctrl** 并滚动滚轮，以鼠标所在位置为中心放大或缩小。
- 滑条获得焦点后，也可以用方向键微调，Home 回到 100%，End 到达 800%。

看图模式中的 Ctrl＋滚轮只作用于图片。退出后，原有的预览缩放操作继续生效。

### 拖动和查看边缘

在图片区域按住鼠标左键拖动。鼠标会显示抓手，拖动时变为抓取状态。

图片四周允许露出空白，因此可以把任意边缘或四个角拖到窗口中央，方便查看边缘标注。拖动范围仍有限制，整张图不会被拖到完全不可见的位置。

### 复位和退出

| 操作             | 结果                                       |
| ---------------- | ------------------------------------------ |
| 底部 ↺           | 清除平移和缩放，恢复居中适配窗口           |
| 右上角 ×         | 关闭看图模式                               |
| Esc              | 关闭看图模式                               |
| Tab / Shift＋Tab | 在缩放滑条、复位按钮和关闭按钮之间切换焦点 |

图片上的单击和拖动不会关闭看图模式。每次重新打开图片，都会从居中适配的初始状态开始。

### 开关

图片查看功能默认开启。对应的 VS Code 设置为：

```json
{
  "markdown-preview-enhanced.enableImageLightbox": true
}
```

## 常见问题

### 安装后没有新工具条

先运行 `Developer: Reload Window`，再重新打开 **Markdown Preview Enhanced** 的预览。确认使用的是此 fork 构建的 VSIX，以及 MPE 的预览命令。

正文宽度和字号使用顶部工具条；图片缩放滑条需要先单击正文中的图片，才会出现在看图模式底部。

### 更新后仍然表现得像旧版

重新安装新的 VSIX，并重载 VS Code 窗口。开发时如果只修改了 `media/` 下的脚本或样式，也可以运行 `Developer: Reload Webviews` 刷新已经打开的预览。

### 图片没有打开

确认图片在正文中能正常显示，并检查 `enableImageLightbox` 是否开启。先修正失效的图片路径，再尝试打开。

## 文档和验收

- [开发、调试、测试和打包](DEVELOPMENT.md)
- [离线图片与阅读功能验收页](test/markdown/test-lightbox.md)
- [标题层级与目录验收页](test/markdown/test-toc.md)
- [更新记录](CHANGELOG.md)
- [上游完整文档](https://shd101wyy.github.io/markdown-preview-enhanced/#/zh-cn/)

本项目保留上游的 [University of Illinois/NCSA 开源许可证](LICENSE.md)。
