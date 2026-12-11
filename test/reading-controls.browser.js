// Run with `corepack pnpm test:reading-controls:browser` after building.
// Uses the Playwright already provided by @vscode/test-web.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRequire } = require('module');
const { pathToFileURL } = require('url');
const { Notebook, utility } = require('crossnote');
const webRequire = createRequire(
  require.resolve('@vscode/test-web/package.json'),
);
const { chromium } = webRequire('playwright');

async function main() {
  const root = path.join(__dirname, '..');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpe-reading-'));
  // tempDir is the verified task-owned directory returned by mkdtemp.
  let browser;
  try {
    const notebook = await Notebook.init({
      notebookPath: tempDir,
      config: { previewTheme: 'github-light.css', mathRenderingOption: 'None' },
    });
    utility.setCrossnoteBuildDirectory(path.join(root, 'crossnote'));
    const imageData =
      'data:image/svg+xml;base64,' +
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="#d5e9ff"/><path d="M0 500H1600M800 0V1000" stroke="#1474bd" stroke-width="8"/><text x="110" y="180" font-size="80">Image zoom and pan</text><circle cx="1100" cy="650" r="180" fill="#ffb45c"/></svg>',
      ).toString('base64');
    const smallImageData =
      'data:image/svg+xml;base64,' +
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#0099dd"/></svg>',
      ).toString('base64');
    const markdown = [
      '# Comfortable Markdown reading',
      '',
      'Preview width and font size can be adjusted while you read.',
      '',
      '## 阅读体验',
      '',
      '拖动宽度滑条，或输入百分比。正文居中，两侧留白；点击加减按钮调整字号。',
      '',
      '| Control | Value |',
      '| --- | --- |',
      '| Width | 75% |',
      '| Font size | 18 px |',
      '',
      '```js',
      'const reading = { width: 75, fontSize: 18 };',
      '```',
      '',
      '<img src="' + imageData + '" alt="Zoom test" width="300">',
      '<img src="' + smallImageData + '" alt="Small test">',
      '',
      ...Array.from({ length: 25 }, () => 'A paragraph to verify scrolling.\n'),
    ].join('\n');
    const sourcePath = path.join(tempDir, 'reading.md');
    fs.writeFileSync(sourcePath, markdown);
    const media = (name) => pathToFileURL(path.join(root, 'media', name)).href;
    const labels = JSON.stringify({
      toolbar: '阅读设置',
      width: '宽度',
      fontSize: '字号',
      decrease: '减小字号',
      increase: '增大字号',
      reset: '重置阅读设置',
      toc: '目录',
      showToc: '显示目录',
      hideToc: '收起目录',
      emptyToc: '本文没有标题。',
    }).replace(/"/g, '&quot;');
    const engine = notebook.getNoteMarkdownEngine(sourcePath);
    const { tocHTML: initialToc } = await engine.parseMD(markdown, {
      isForPreview: true,
    });
    let html = await engine.generateHTMLTemplateForPreview({
      inputString: markdown,
      config: { sourceUri: pathToFileURL(sourcePath).href, isVSCode: true },
      vscodePreviewPanel: null,
      head: `<link rel="stylesheet" href="${media('reading-controls.css')}">
        <script defer src="${media('preview-layout.js')}"></script>
        <link rel="stylesheet" href="${media('lightbox.css')}">
        <script id="mpe-lightbox-script" defer src="${media('lightbox.js')}"></script>
        <script>
          // Delay React's first concurrent commit so the reading script runs
          // first, matching VS Code webview resource-loading order.
          var NativeMessageChannel = window.MessageChannel;
          window.MessageChannel = function () {
            var channel = new NativeMessageChannel();
            var post = channel.port2.postMessage.bind(channel.port2);
            channel.port2.postMessage = function (message) {
              setTimeout(function () { post(message); }, 40);
            };
            return channel;
          };
          window.recordedMessages = [];
          window.acquireVsCodeApi = () => ({
            postMessage: message => {
              window.recordedMessages.push(message);
              if (message.command === 'webviewFinishLoading') {
                setTimeout(() => window.dispatchEvent(new MessageEvent('message', {
                  data: {
                    command: 'updateHtml',
                    sourceUri: JSON.parse(document.getElementById('crossnote-data').dataset.config).sourceUri,
                    html: document.querySelector('.crossnote[data-for="preview"]').innerHTML,
                    totalLineCount: ${markdown.split('\n').length},
                    sourceScheme: 'file',
                    markdown: ${JSON.stringify(markdown)},
                    tocHTML: ${JSON.stringify(initialToc)},
                    yamlConfig: {}
                  }
                })), 0);
              }
            },
            getState: () => null,
            setState: () => {}
          });
        </script>
        <script src="${media('task-checkbox.js')}"></script>
        <script id="mpe-reading-controls-script" defer
          src="${media('reading-controls.js')}" data-width="75" data-font-size="18"
          data-labels="${labels}"></script>`,
    });
    // Keep this test offline; only local packaged resources are required.
    html = html.replace(/<script[^>]+src="https:[^"]+"[^>]*><\/script>/g, '');
    const fixturePath = path.join(tempDir, 'reading.html');
    fs.writeFileSync(fixturePath, html);
    browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    });
    const page = await browser.newPage({
      viewport: { width: 1200, height: 820 },
    });
    page.setDefaultTimeout(10000);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('https://**/*', (route) => route.abort());
    await page.goto(pathToFileURL(fixturePath).href);
    const preview = page.locator('.crossnote[data-for="preview"]');
    await preview.waitFor();
    await page
      .getByRole('heading', { name: 'Comfortable Markdown reading' })
      .waitFor()
      .catch(async (error) => {
        console.error(
          await page.evaluate(() => ({
            messages: window.recordedMessages,
            initialHtml: document.body.dataset.html?.slice(0, 300),
            body: document.body.innerText.slice(0, 500),
          })),
          pageErrors,
        );
        throw error;
      });
    const width = page.locator('#mpe-reading-width');
    const font = page.locator('#mpe-reading-font-size');
    assert.strictEqual(await width.inputValue(), '75');
    assert.strictEqual(await font.inputValue(), '18');
    let box = await preview.boundingBox();
    assert.ok(Math.abs(box.width - 900) < 2, JSON.stringify(box));
    assert.ok(Math.abs(box.x - 150) < 2, JSON.stringify(box));

    await width.fill('6');
    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            command: 'updateReadingPreferences',
            preferences: { width: 80, fontSize: 18 },
          },
        }),
      ),
    );
    assert.strictEqual(
      await width.inputValue(),
      '6',
      'host updates preserve an unfinished numeric entry',
    );
    await width.fill('60');
    await width.press('Enter');
    box = await preview.boundingBox();
    assert.ok(Math.abs(box.width - 720) < 2, JSON.stringify(box));
    assert.ok(Math.abs(box.x - 240) < 2, JSON.stringify(box));
    const slider = page.locator('#mpe-reading-width-slider');
    await slider.focus();
    await slider.press('ArrowRight');
    assert.strictEqual(await width.inputValue(), '61');
    await slider.press('End');
    assert.strictEqual(await width.inputValue(), '100');
    const sliderBox = await slider.boundingBox();
    await page.mouse.move(
      sliderBox.x + sliderBox.width - 8,
      sliderBox.y + sliderBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      sliderBox.x + sliderBox.width / 2,
      sliderBox.y + sliderBox.height / 2,
      { steps: 5 },
    );
    await page.mouse.up();
    assert.ok(
      Number(await width.inputValue()) > 50 &&
        Number(await width.inputValue()) < 70,
    );
    await width.fill('5');
    await width.press('Enter');
    assert.strictEqual(await width.inputValue(), '20');
    await width.fill('');
    await width.blur();
    assert.strictEqual(await width.inputValue(), '20');

    await page.getByRole('button', { name: '增大字号' }).click();
    assert.strictEqual(await font.inputValue(), '19');
    assert.strictEqual(
      await preview.evaluate((el) => getComputedStyle(el).fontSize),
      '19px',
    );
    await page.getByRole('button', { name: '减小字号' }).click();
    assert.strictEqual(await font.inputValue(), '18');
    await font.fill('48');
    await font.press('Enter');
    assert.strictEqual(
      await page.getByRole('button', { name: '增大字号' }).isDisabled(),
      true,
    );

    // Simulate a host update from another preview and a Markdown live update.
    await page.evaluate(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            command: 'updateReadingPreferences',
            preferences: { width: 75, fontSize: 18 },
          },
        }),
      );
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            command: 'updateHtml',
            sourceUri: 'file:///reading.md',
            html: '<h1>Updated Markdown</h1><p>Reading settings survive.</p>',
            markdown: '# Updated Markdown',
            tocHTML: '',
            yamlConfig: {},
          },
        }),
      );
    });
    await page.getByText('Reading settings survive.').waitFor();
    assert.strictEqual(await width.inputValue(), '75');
    assert.strictEqual(await font.inputValue(), '18');

    await page.evaluate(() => {
      document.body.classList.add('show-sidebar-toc');
      document.body.style.setProperty('--sidebar-toc-width', '280px');
    });
    box = await preview.boundingBox();
    assert.ok(Math.abs(box.width - 690) < 2, JSON.stringify(box));
    assert.ok(Math.abs(box.x - 115) < 2, JSON.stringify(box));
    await page.evaluate(() =>
      document.body.classList.remove('show-sidebar-toc'),
    );

    await page.emulateMedia({ media: 'print' });
    assert.strictEqual(
      await page.locator('.mpe-reading-controls').isVisible(),
      false,
    );
    assert.notStrictEqual(
      await preview.evaluate((el) => getComputedStyle(el).fontSize),
      '18px',
    );
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 320, height: 700 });
    assert.strictEqual(
      await page.evaluate(() => document.documentElement.scrollWidth <= 320),
      true,
    );
    await page.getByRole('button', { name: '重置阅读设置' }).click();
    assert.strictEqual(await width.inputValue(), '100');
    assert.strictEqual(await font.inputValue(), '16');
    const messages = await page.evaluate(() => window.recordedMessages);
    assert.ok(
      messages.some((m) => m.command === 'setPreviewReadingPreferences'),
    );

    // Reload from stored preferences, then capture a real rendered preview.
    await page.setViewportSize({ width: 1200, height: 820 });
    await page.reload();
    await preview.waitFor();
    await page
      .getByRole('heading', { name: 'Comfortable Markdown reading' })
      .waitFor();
    assert.strictEqual(await width.inputValue(), '75');
    assert.strictEqual(await font.inputValue(), '18');
    if (process.env.MPE_READING_SCREENSHOT) {
      await page.screenshot({ path: process.env.MPE_READING_SCREENSHOT });
    }
    await testTableOfContents(page, engine, sourcePath);
    await testImageViewer(page, preview);
    await testDeferredLayout(page, engine, sourcePath);
    // Presentation documents skip the toolbar entirely.
    await page.setContent(
      '<!doctype html><body data-presentation-mode><script id="mpe-reading-controls-script"></script></body>',
    );
    await page.addScriptTag({
      path: path.join(root, 'media/reading-controls.js'),
    });
    assert.strictEqual(await page.locator('.mpe-reading-controls').count(), 0);
    assert.deepStrictEqual(pageErrors, [], 'unexpected webview script errors');
    console.log(
      'Passed real Crossnote preview: reading controls, heading-based sidebar TOC, image zoom/pan, Ctrl+wheel isolation, close/reset, narrow layout, print, reload and presentation.',
    );
  } finally {
    if (browser) {
      await browser.close();
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function testDeferredLayout(page, engine, sourcePath) {
  const markdown =
    Array.from(
      { length: 100 },
      (_, i) =>
        `## Chapter ${i}\n\nBlock ${i}. ${'换行与阅读锚点 testing text with **bold** and \\`code\\`. '.repeat(14)}\n\n` +
        `Another independent paragraph ${i}. ${'More text. '.repeat(30)}\n\n`,
    ).join('') +
    '\n| A | B |\n| --- | --- |\n| one | two |\n\n1. first\n2. second\n\n> quote\n';
  const { html, tocHTML } = await engine.parseMD(markdown, {
    isForPreview: true,
  });
  await page.evaluate(
    (data) => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { command: 'resetZoom' } }),
      );
      window.dispatchEvent(new MessageEvent('message', { data }));
    },
    {
      command: 'updateHtml',
      sourceUri: pathToFileURL(sourcePath).href,
      sourceScheme: 'file',
      markdown,
      html,
      tocHTML,
      totalLineCount: markdown.split('\n').length,
      yamlConfig: {},
    },
  );
  await page.waitForFunction(
    () => document.querySelectorAll('.mpe-layout-block').length >= 200,
  );
  await page.waitForTimeout(100);
  const initial = await page.evaluate(() => {
    const preview = document.querySelector('.crossnote[data-for="preview"]');
    window.layoutOriginalNodes = Array.from(preview.childNodes);
    return {
      deferred: Array.from(preview.querySelectorAll('p')).filter((p) =>
        window.mpePreviewLayout.isDeferred(p),
      ).length,
      count: preview.querySelectorAll('p').length,
    };
  });
  assert(initial.deferred > initial.count / 2, JSON.stringify(initial));
  assert.equal(
    await page.locator('.crossnote[data-for="preview"] > table').count(),
    1,
  );
  assert.equal(
    await page.locator('.crossnote[data-for="preview"] > ol > li').count(),
    2,
  );

  const batched = await page.evaluate(async () => {
    const original = CSSStyleDeclaration.prototype.setProperty;
    let writes = 0;
    CSSStyleDeclaration.prototype.setProperty = function (
      key,
      value,
      priority,
    ) {
      if (key === 'width') writes++;
      return original.call(this, key, value, priority);
    };
    const slider = document.getElementById('mpe-reading-width-slider');
    for (const width of [60, 40, 65]) {
      slider.value = String(width);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const beforeEcho = writes;
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          command: 'updateReadingPreferences',
          preferences: { width: 65 },
        },
      }),
    );
    const echoWrites = writes - beforeEcho;
    CSSStyleDeclaration.prototype.setProperty = original;
    return {
      writes: beforeEcho,
      echoWrites,
      width: document.getElementById('mpe-reading-width').value,
    };
  });
  assert.deepEqual(batched, { writes: 1, echoWrites: 0, width: '65' });
  const finalCommit = await page.evaluate(() => {
    const slider = document.getElementById('mpe-reading-width-slider');
    slider.value = '66';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    window.dispatchEvent(new Event('pagehide'));
    return window.recordedMessages
      .filter((m) => m.command === 'setPreviewReadingPreferences')
      .at(-1).args[0].width;
  });
  assert.equal(finalCommit, 66, 'pagehide flushes the latest pending frame');
  assert(
    await page.evaluate(() =>
      window.layoutOriginalNodes.every(
        (n, i) =>
          document.querySelector('.crossnote[data-for="preview"]').childNodes[
            i
          ] === n,
      ),
    ),
    'reading updates preserve every original node',
  );

  await page
    .locator('.crossnote[data-for="preview"] > p')
    .nth(100)
    .evaluate((p) => p.scrollIntoView());
  await page.waitForTimeout(100);
  const anchorDelta = await page.evaluate(async () => {
    const preview = document.querySelector('.crossnote[data-for="preview"]');
    const box = preview.getBoundingClientRect();
    const y =
      document.querySelector('.mpe-reading-controls').getBoundingClientRect()
        .bottom + 32;
    const range = document.caretRangeFromPoint(box.left + box.width / 2, y);
    const before = range.getBoundingClientRect().top;
    const slider = document.getElementById('mpe-reading-width-slider');
    slider.value = '45';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return range.getBoundingClientRect().top - before;
  });
  assert(
    Math.abs(anchorDelta) < 3,
    'middle text anchor drifted ' + anchorDelta + 'px',
  );

  const toggle = page.locator('#mpe-reading-toc');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    await toggle.click();
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Chapter 80', exact: true })
    .click();
  await page.waitForTimeout(100);
  const headingTop = await page
    .getByRole('heading', { name: 'Chapter 80', exact: true })
    .evaluate((h) => h.getBoundingClientRect().top);
  assert(
    headingTop >= 43 && headingTop < 120,
    'deferred TOC target top=' + headingTop,
  );
  const sourceTarget = await page
    .locator('.crossnote[data-for="preview"] > p')
    .nth(60)
    .getAttribute('data-source-line');
  await page.evaluate(
    (line) =>
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            command: 'changeTextEditorSelection',
            line: Number(line) - 1,
            character: 2,
            topRatio: 0.4,
            forced: true,
          },
        }),
      ),
    sourceTarget,
  );
  await page.waitForTimeout(280);
  const sourceTop = await page
    .locator('.crossnote[data-for="preview"] > p')
    .nth(60)
    .evaluate((p) => p.getBoundingClientRect().top);
  assert(sourceTop > 150 && sourceTop < 450, 'source target top=' + sourceTop);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(100);
  assert(
    await page.evaluate(() => {
      const preview = document.querySelector('.crossnote[data-for="preview"]');
      const box = preview.getBoundingClientRect();
      const target = document.elementFromPoint(box.left + box.width / 2, 400);
      return (
        !!target && preview.contains(target) && !!target.textContent.trim()
      );
    }),
    'fast scrolling must reveal text in the destination viewport',
  );
  await page.emulateMedia({ media: 'print' });
  assert.equal(
    await page
      .locator('.mpe-layout-block')
      .last()
      .evaluate((p) => getComputedStyle(p).contentVisibility),
    'visible',
  );
  await page.emulateMedia({ media: 'screen' });
}

async function testTableOfContents(page, engine, sourcePath) {
  const toggle = page.getByRole('button', { name: '目录', exact: true });
  const sidebar = page.getByRole('navigation', { name: '目录', exact: true });
  await toggle.click();
  await sidebar.waitFor({ state: 'visible' });
  await sidebar.getByRole('link', { name: '阅读体验', exact: true }).waitFor();
  assert.strictEqual(await toggle.getAttribute('aria-expanded'), 'true');

  async function update(markdown) {
    const { html, tocHTML } = await engine.parseMD(markdown, {
      isForPreview: true,
    });
    await page.evaluate(
      (data) => {
        window.dispatchEvent(new MessageEvent('message', { data }));
      },
      {
        command: 'updateHtml',
        sourceUri: pathToFileURL(sourcePath).href,
        sourceScheme: 'file',
        totalLineCount: markdown.split('\n').length,
        html,
        tocHTML,
        markdown,
        yamlConfig: {},
      },
    );
  }

  await update(
    [
      '# 一级标题',
      '## 二级标题',
      '### 三级标题',
      '#### 四级标题',
      '##### 五级标题',
      '###### 六级标题',
      '## 新的二级',
      '#### 跨级标题',
      'Setext 一级\n===========',
      'Setext 二级\n-----------',
      '```markdown\n# 代码中的假标题\n```',
      '## 重复标题',
      '正文。',
      '## 重复标题',
      ...Array.from({ length: 40 }, () => '为跳转测试留出足够的正文。'),
    ].join('\n\n'),
  );
  await sidebar.getByRole('link', { name: '六级标题', exact: true }).waitFor();
  for (const [name, level] of [
    ['一级标题', 0],
    ['二级标题', 1],
    ['三级标题', 2],
    ['四级标题', 3],
    ['五级标题', 4],
    ['六级标题', 5],
    ['跨级标题', 3],
    ['Setext 一级', 0],
    ['Setext 二级', 1],
  ]) {
    const link = sidebar.getByRole('link', { name, exact: true });
    assert.strictEqual(
      await link.evaluate((el) => el.parentElement.dataset.level),
      String(level),
      name + ' preserves its Markdown heading level',
    );
  }
  assert.strictEqual(
    await sidebar.getByRole('link', { name: '代码中的假标题' }).count(),
    0,
  );
  const repeated = sidebar.getByRole('link', {
    name: '重复标题',
    exact: true,
  });
  assert.strictEqual(await repeated.count(), 2);
  assert.notStrictEqual(
    await repeated.nth(0).getAttribute('href'),
    await repeated.nth(1).getAttribute('href'),
    'duplicate headings keep distinct renderer-generated anchors',
  );
  if (process.env.MPE_TOC_SCREENSHOT) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.MPE_TOC_SCREENSHOT });
  }
  await repeated.nth(1).click();
  await page.waitForFunction(() => {
    const heading = document.querySelectorAll(
      '.crossnote[data-for="preview"] h2',
    );
    const target = Array.from(heading).filter(
      (el) => el.textContent.trim() === '重复标题',
    )[1];
    const toolbar = document.querySelector('.mpe-reading-controls');
    const top = target.getBoundingClientRect().top;
    return top >= toolbar.getBoundingClientRect().bottom && top < 200;
  });

  // The parser supplies native details/summary branches, including skipped levels.
  const branch = sidebar.locator('details').first();
  const summary = branch.locator(':scope > summary');
  await summary.scrollIntoViewIfNeeded();
  const summaryBox = await summary.boundingBox();
  await page.mouse.click(
    summaryBox.x - 12,
    summaryBox.y + summaryBox.height / 2,
  );
  assert.strictEqual(await branch.getAttribute('open'), null);
  await summary.focus();
  await summary.press('Space');
  assert.notStrictEqual(await branch.getAttribute('open'), null);

  await update('没有标题的正文。');
  await page.waitForFunction(
    () => document.querySelectorAll('.md-sidebar-toc a').length === 0,
  );
  await sidebar.getByText('本文没有标题。', { exact: true }).waitFor();
  await update('# 修改后的标题');
  await sidebar
    .getByRole('link', { name: '修改后的标题', exact: true })
    .waitFor();
  assert.strictEqual(await toggle.getAttribute('aria-expanded'), 'true');

  // Native controls and the new entry point share one persisted visibility state.
  await page
    .locator('.topbar > div > div[title]:last-child')
    .evaluate((el) => el.click());
  await sidebar.waitFor({ state: 'hidden' });
  assert.strictEqual(await toggle.getAttribute('aria-expanded'), 'false');
  await toggle.click();
  await page.reload();
  await sidebar.getByRole('link', { name: '阅读体验', exact: true }).waitFor();
  assert.strictEqual(await toggle.getAttribute('aria-expanded'), 'true');

  await page.emulateMedia({ media: 'print' });
  assert.strictEqual(await sidebar.isVisible(), false);
  await page.emulateMedia({ media: 'screen' });

  await page.setViewportSize({ width: 320, height: 700 });
  const toolbarBox = await page.locator('.mpe-reading-controls').boundingBox();
  const sidebarBox = await sidebar.boundingBox();
  assert.ok(sidebarBox.y >= toolbarBox.height - 1);
  assert.strictEqual(
    await page.evaluate(() => document.documentElement.scrollWidth <= 320),
    true,
  );
  await toggle.click();
  await sidebar.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 1200, height: 820 });
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function testImageViewer(page, preview) {
  const source = preview.getByAltText('Zoom test');
  const dialog = page.getByRole('dialog', {
    name: 'Image viewer',
    exact: true,
  });
  const image = dialog.locator('.mpe-lightbox-image');
  const slider = dialog.getByRole('slider', { name: 'Image zoom' });
  const close = dialog.getByRole('button', { name: 'Close image viewer' });
  const reset = dialog.getByRole('button', { name: 'Fit image to window' });
  await source.click();
  await image.waitFor({ state: 'visible' });
  await page.waitForFunction(
    () => document.querySelector('.mpe-lightbox-image').naturalWidth > 0,
  );
  const fitted = await image.boundingBox();
  assert.ok(
    fitted.width <= 1141 && fitted.height <= 780,
    JSON.stringify(fitted),
  );
  assert.strictEqual(await slider.inputValue(), '100');
  assert.strictEqual(
    await close.evaluate((el) => document.activeElement === el),
    true,
  );

  // Use a real pointer drag on the zoom slider, then a precise DOM input for
  // geometry assertions at 200% (the slider also supports keyboard arrows).
  const track = await slider.boundingBox();
  await page.mouse.move(track.x + 8, track.y + track.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width / 2, track.y + track.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  assert.ok(Number(await slider.inputValue()) > 300);
  await slider.evaluate((el) => {
    el.value = '200';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  let box = await image.boundingBox();
  assert.ok(Math.abs(box.width - fitted.width * 2) < 2);
  await page.mouse.move(600, 400);
  await page.mouse.down();
  assert.strictEqual(
    await dialog
      .locator('.mpe-lightbox-viewport')
      .evaluate((el) => getComputedStyle(el).cursor),
    'grabbing',
  );
  await page.mouse.move(700, 440, { steps: 4 });
  await page.mouse.up();
  const moved = await image.boundingBox();
  assert.ok(
    Math.abs(moved.x - box.x - 100) < 2,
    JSON.stringify({ box, moved }),
  );
  assert.ok(Math.abs(moved.y - box.y - 40) < 2);
  assert.strictEqual(
    await dialog.isVisible(),
    true,
    'dragging must not close the viewer',
  );
  assert.strictEqual(
    await dialog
      .locator('.mpe-lightbox-viewport')
      .evaluate((el) => getComputedStyle(el).cursor),
    'grab',
  );

  const beforeScroll = await page.evaluate(() => window.scrollY);
  await assertImageEdgesReachCenter(page, image);
  await reset.click();
  await slider.evaluate((el) => {
    el.value = '200';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const previewStyle = await preview.evaluate((el) => el.getAttribute('style'));
  const previewZoom = await page.evaluate(() => document.body.style.zoom);
  await page.mouse.move(800, 450);
  await page.mouse.wheel(0, 120);
  assert.strictEqual(await slider.inputValue(), '200');
  box = await image.boundingBox();
  const imagePoint = (800 - box.x) / box.width;
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await page.waitForFunction(
    () => Number(document.getElementById('mpe-lightbox-zoom').value) > 200,
  );
  const enlarged = await image.boundingBox();
  assert.ok(
    Math.abs((800 - enlarged.x) / enlarged.width - imagePoint) < 0.002,
    'zoom should stay anchored under the pointer',
  );
  assert.strictEqual(await page.evaluate(() => window.scrollY), beforeScroll);
  assert.strictEqual(
    await page.evaluate(() => document.body.style.zoom),
    previewZoom,
    'image wheel zoom must not reach Crossnote preview zoom',
  );
  assert.strictEqual(
    await preview.evaluate((el) => el.getAttribute('style')),
    previewStyle,
  );
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 120);
  await page.keyboard.up('Control');
  await page.waitForFunction(
    () => Number(document.getElementById('mpe-lightbox-zoom').value) < 230,
  );

  await reset.click();
  assert.strictEqual(await slider.inputValue(), '100');
  box = await image.boundingBox();
  assert.ok(Math.abs(box.x - fitted.x) < 2 && Math.abs(box.y - fitted.y) < 2);
  await slider.focus();
  await slider.press('End');
  assert.strictEqual(await slider.inputValue(), '800');
  await page.setViewportSize({ width: 360, height: 640 });
  await close.waitFor({ state: 'visible' });
  assert.ok((await close.boundingBox()).x < 360);
  assert.strictEqual(await slider.inputValue(), '800');
  await page.emulateMedia({ media: 'print' });
  assert.strictEqual(await dialog.isVisible(), false);
  await page.emulateMedia({ media: 'screen' });
  await close.click();
  await dialog.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 1200, height: 820 });

  await source.click();
  await image.waitFor({ state: 'visible' });
  assert.strictEqual(
    await slider.inputValue(),
    '100',
    'reopening resets the view',
  );
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await preview.getByAltText('Small test').click();
  await image.waitFor({ state: 'visible' });
  assert.ok(
    Math.abs((await image.boundingBox()).width - 64) < 1,
    'small images keep their natural size at 100%',
  );
  await slider.focus();
  await slider.press('End');
  assert.ok(Math.abs((await image.boundingBox()).width - 512) < 1);
  await assertImageEdgesReachCenter(page, image);
  await slider.focus();
  await page.keyboard.press('Tab');
  assert.strictEqual(
    await reset.evaluate((el) => document.activeElement === el),
    true,
  );
  await page.keyboard.press('Tab');
  assert.strictEqual(
    await close.evaluate((el) => document.activeElement === el),
    true,
  );
  await close.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.strictEqual(
    await page.locator('.mpe-lightbox-overlay').count(),
    1,
    'reuse the same dialog on repeated opens',
  );
  await page.mouse.move(600, 400);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await page.waitForFunction(
    (previous) => document.body.style.zoom !== previous,
    previewZoom,
  );
  await source.click();
  await image.waitFor({ state: 'visible' });
  const viewerBox = await dialog.boundingBox();
  assert.ok(
    Math.abs(viewerBox.width - 1200) < 2 &&
      Math.abs(viewerBox.height - 820) < 2,
    'viewer should fill the window even when the preview is zoomed: ' +
      JSON.stringify(viewerBox),
  );
  await close.click();
  await dialog.waitFor({ state: 'hidden' });
}

async function assertImageEdgesReachCenter(page, image) {
  const viewport = await page.locator('.mpe-lightbox-viewport').boundingBox();
  const centerX = viewport.x + viewport.width / 2;
  const centerY = viewport.y + viewport.height / 2;
  for (const direction of [1, -1]) {
    await page.mouse.move(centerX, centerY);
    await page.mouse.down();
    await page.mouse.move(
      centerX + direction * 10000,
      centerY + direction * 10000,
    );
    await page.mouse.up();
    const box = await image.boundingBox();
    const edgeX = direction > 0 ? box.x : box.x + box.width;
    const edgeY = direction > 0 ? box.y : box.y + box.height;
    assert.ok(
      Math.abs(edgeX - centerX) < 2 && Math.abs(edgeY - centerY) < 2,
      'image edges should reach the viewport center without letting the image disappear: ' +
        JSON.stringify(box),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
