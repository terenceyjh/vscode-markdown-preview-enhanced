<h1 align="center"> Markdown Preview Enhanced </h1>

## Reading and image-viewer enhancements in this fork

This fork adds adjustable preview width and font size, a collapsible heading-based sidebar TOC, and an image viewer with 100–800% zoom, Ctrl+wheel zoom, drag-to-pan, and room to bring image edges and corners to the window center.

The changes are on [`feat/preview-reading-controls`](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/tree/feat/preview-reading-controls). Start with the [中文使用指南](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/blob/feat/preview-reading-controls/README.zh-CN.md), [development and packaging guide](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/blob/feat/preview-reading-controls/DEVELOPMENT.md), or [offline acceptance examples](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/blob/feat/preview-reading-controls/test/markdown/test-lightbox.md).

![intro](https://user-images.githubusercontent.com/1908863/28495106-30b3b15e-6f09-11e7-8eb6-ca4ca001ab15.png)

<div align="center">

[English](https://shd101wyy.github.io/markdown-preview-enhanced/#/) · [简体中文](https://shd101wyy.github.io/markdown-preview-enhanced/#/zh-cn/) · [繁體中文](https://shd101wyy.github.io/markdown-preview-enhanced/#/zh-tw/) · [日本語](https://shd101wyy.github.io/markdown-preview-enhanced/#/ja-jp/) · [한국어](https://shd101wyy.github.io/markdown-preview-enhanced/#/ko-kr/) · [Français](https://shd101wyy.github.io/markdown-preview-enhanced/#/fr-fr/) · [Español](https://shd101wyy.github.io/markdown-preview-enhanced/#/es-es/) · [Português](https://shd101wyy.github.io/markdown-preview-enhanced/#/pt-br/) · [Nederlands](https://shd101wyy.github.io/markdown-preview-enhanced/#/nl-nl/) · [Türkçe](https://shd101wyy.github.io/markdown-preview-enhanced/#/tr-tr/)

</div>

<div align="center">

[VS Code](https://marketplace.visualstudio.com/items?itemName=shd101wyy.markdown-preview-enhanced) · [VS Code for the Web](https://vscode.dev)

</div>

## Supporting this project

Markdown Preview Enhanced is an open source project released under the [University of Illinois/NCSA Open Source License](LICENSE.md). Its ongoing development is made possible thanks to the support by these awesome [backers](https://shd101wyy.github.io/markdown-preview-enhanced/#/backers). You can help make this project better by [supporting us on GitHub Sponsors](https://github.com/sponsors/shd101wyy), [PayPal](https://shd101wyy.github.io/markdown-preview-enhanced/#/paypal), or [微信支付 Wechat Pay](https://shd101wyy.github.io/markdown-preview-enhanced/#/wechat). Thank you!

## Sponsors

<a href="https://github.com/sponsors/shd101wyy">
  <img src="https://github.blog/wp-content/uploads/2019/05/mona-heart-featured.png?" width="200"></a><br>

These [GitHub Sponsors](https://github.com/sponsors/shd101wyy#sponsors) and [Backers](https://shd101wyy.github.io/markdown-preview-enhanced/#/backers) help push this project forward 🎉.

## Introduction

Markdown Preview Enhanced is an extension that provides you with many useful functionalities such as automatic scroll sync, [math typesetting](https://shd101wyy.github.io/markdown-preview-enhanced/#/math), [mermaid](https://shd101wyy.github.io/markdown-preview-enhanced/#/diagrams?id=mermaid), [PlantUML](https://shd101wyy.github.io/markdown-preview-enhanced/#/diagrams?id=plantuml), [WebSequenceDiagrams](https://www.websequencediagrams.com), [pandoc](https://shd101wyy.github.io/markdown-preview-enhanced/#/pandoc), PDF export, [code chunk](https://shd101wyy.github.io/markdown-preview-enhanced/#/code-chunk), [presentation writer](https://shd101wyy.github.io/markdown-preview-enhanced/#/presentation), etc. A lot of its ideas are inspired by [Markdown Preview Plus](https://github.com/atom-community/markdown-preview-plus) and [RStudio Markdown](http://rmarkdown.rstudio.com/).

Feel free to ask questions, post issues, submit pull request, and request new features.

For more information about this project and how to use this extension, please check out our documentation ⬇︎

## Getting Started

1. Open a project folder with **File → Open Folder…** (opening an entire drive as the workspace skips note indexing — wikilinks, backlinks, tags and the graph — with a warning).
2. Open a Markdown file (`.md`).
3. Open the preview — it does **not** start on its own. Use any of:
   - the **Open Preview to the Side** icon in the editor title bar (same place as VS Code / Cursor’s Preview control)
   - right-click → **Markdown Preview Enhanced: Open Preview to the Side**
   - <kbd>ctrl-k v</kbd> (<kbd>cmd-k v</kbd> on macOS)
   - Command Palette → **Markdown Preview Enhanced: Open Preview**

The title-bar button and shortcuts also match by **file extension** (`.md`, `.markdown`, …), so they still appear when the editor language id is not `markdown` (for example some Cursor Markdown editor modes).

See the [Keybindings](#keybindings) table below for more shortcuts.

### Reading controls

The toolbar at the top of a preview lets you center the document at **20–100%** of the available width. Drag the slider or enter a percentage and press **Enter** (or leave the field). Use **− / +**, or enter a value, to change the font size from **8–48 px**. The **↺** button restores **100% / 16 px**.

Changes take effect immediately and are remembered for other previews and future VS Code sessions. With the table of contents open, the percentage applies to the space beside it. Presentations, printing, and exported documents keep their original layout.

### Image viewer

Click a preview image to open it at its fitted size. Drag the zoom slider from **100–800%**, or use **Ctrl + mouse wheel** to zoom around the pointer. Hold and drag the image to pan; every edge and corner can reach the center of the window, with empty space around it for inspecting border details. The **↺** button fits it to the window again; **×** at the top right or **Escape** closes the viewer. Image zoom does not change the preview's text size or page zoom.

### Developing this fork

Use the Node version in `.tool-versions` for extension compatibility checks and the pnpm version pinned in `package.json`. Corepack selects that pnpm version:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
```

Open this folder in VS Code and press **F5** to launch the **Extension Development Host**, then open a Markdown preview there to try the controls. The existing launch task watches for source changes; reload the development window after rebuilding. The installed Marketplace extension is separate from this development host.

Validation: `corepack pnpm check:all` and `corepack pnpm test:unit`. The reading toolbar also has an offline browser test using a real Crossnote preview: `corepack pnpm test:reading-controls:browser`. It uses the Chromium supplied by `@vscode/test-web`; set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` if you already have a compatible Chromium executable elsewhere.

See the [development guide](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/blob/feat/preview-reading-controls/DEVELOPMENT.md) for the separate Node requirements of extension compatibility tests and Playwright, browser installation, Windows Corepack setup, and VSIX installation.

## Privacy

**This extension does not collect, transmit, or share your data with any external service.** The core preview, scroll sync, math typesetting, diagram rendering, and all editor features run entirely on your local machine. No telemetry, no tracking, no phone-home.

- **Markdown content** — rendered locally; never leaves your machine.
- **Math (KaTeX/MathJax)** — typeset locally or via a CDN JavaScript library you configure (default: jsdelivr).
- **Diagrams (Mermaid, Graphviz, Vega, WaveDrom, D2, TikZ)** — rendered locally using bundled or system-installed tools.
- **PlantUML** — rendered via your own PlantUML server (`plantumlServer` config) or a local `.jar` file. Unless explicitly configured to use `kroki.io`, no diagram data is sent to any remote service.
- **Image upload (imgur, sm.ms, qiniu)** — opt-in only. Requires you to manually trigger the upload and configure API credentials.
- **Pandoc / ebook / PDF export** — uses locally installed tools; no data is uploaded.

If you have any questions about data handling, please [open an issue](https://github.com/shd101wyy/vscode-markdown-preview-enhanced/issues).

## Documentation

To check out the documentation, visit

- [English](https://shd101wyy.github.io/markdown-preview-enhanced/#/)
- [简体中文](https://shd101wyy.github.io/markdown-preview-enhanced/#/zh-cn/)
- [繁體中文](https://shd101wyy.github.io/markdown-preview-enhanced/#/zh-tw/)
- [日本語](https://shd101wyy.github.io/markdown-preview-enhanced/#/ja-jp/)
- [한국어](https://shd101wyy.github.io/markdown-preview-enhanced/#/ko-kr/)
- [Français](https://shd101wyy.github.io/markdown-preview-enhanced/#/fr-fr/)
- [Español](https://shd101wyy.github.io/markdown-preview-enhanced/#/es-es/)
- [Português](https://shd101wyy.github.io/markdown-preview-enhanced/#/pt-br/)
- [Nederlands](https://shd101wyy.github.io/markdown-preview-enhanced/#/nl-nl/)
- [Türkçe](https://shd101wyy.github.io/markdown-preview-enhanced/#/tr-tr/)

Contact me if you are willing to help translate the documentation :)

## Keybindings

> The <kbd>cmd</kbd> key for _Windows_ is <kbd>ctrl</kbd>.

| Shortcuts                                                      | Functionality                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------- |
| <kbd>cmd-k v</kbd> or <kbd>ctrl-k v</kbd>                      | Open preview to the Side                                   |
| <kbd>cmd-shift-v</kbd> or <kbd>ctrl-shift-v</kbd>              | Open preview                                               |
| <kbd>cmd-k shift-l</kbd> or <kbd>ctrl-k shift-l</kbd>          | Open locked preview to the Side                            |
| <kbd>cmd-k cmd-shift-l</kbd> or <kbd>ctrl-k ctrl-shift-l</kbd> | Toggle preview lock                                        |
| <kbd>ctrl-shift-s</kbd>                                        | Sync preview / Sync source                                 |
| <kbd>shift-enter</kbd>                                         | Run Code Chunk                                             |
| <kbd>ctrl-shift-enter</kbd>                                    | Run all Code Chunks                                        |
| <kbd>cmd-=</kbd> or <kbd>cmd-shift-=</kbd>                     | Preview zoom in                                            |
| <kbd>cmd--</kbd> or <kbd>cmd-shift-\_</kbd>                    | Preview zoom out                                           |
| <kbd>cmd-0</kbd>                                               | Preview reset zoom                                         |
| <kbd>esc</kbd>                                                 | Close image viewer when open; otherwise toggle sidebar TOC |

## Changelog

Changes in this fork are documented under **Unreleased** in [CHANGELOG.md](https://github.com/terenceyjh/vscode-markdown-preview-enhanced/blob/feat/preview-reading-controls/CHANGELOG.md). Upstream releases remain available on the [original project's Releases page](https://github.com/shd101wyy/vscode-markdown-preview-enhanced/releases).

## License

[University of Illinois/NCSA Open Source License](LICENSE.md)
