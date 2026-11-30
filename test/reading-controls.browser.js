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
    }).replace(/"/g, '&quot;');
    const engine = notebook.getNoteMarkdownEngine(sourcePath);
    let html = await engine.generateHTMLTemplateForPreview({
      inputString: markdown,
      config: { sourceUri: pathToFileURL(sourcePath).href, isVSCode: true },
      vscodePreviewPanel: null,
      head: `<link rel="stylesheet" href="${media('reading-controls.css')}">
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
                    tocHTML: '',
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
      'Passed real Crossnote preview: width, font size, bounds, reset, live updates, TOC, narrow layout, print, reload and presentation.',
    );
  } finally {
    if (browser) {
      await browser.close();
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
