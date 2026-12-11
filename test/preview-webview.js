const assert = require('assert');
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { createRequire } = require('module');
const { chromium } = createRequire(
  require.resolve('@vscode/test-web/package.json'),
)('playwright');

async function main() {
  assert(process.env.MPE_PREVIEW_TEST_LEASE, 'Use pnpm test:preview:webview');
  const root = path.resolve(__dirname, '..');
  const directory = path.join(
    root,
    '.git/preview-performance/native-' +
      new Date().toISOString().replace(/[:.]/g, '-'),
  );
  fs.mkdirSync(path.join(directory, 'corpus'), { recursive: true });
  fs.writeFileSync(
    path.join(directory, 'corpus/long.md'),
    require('./preview-performance-corpus')('long'),
  );
  const settingsDir = path.join(directory, 'profile/User');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.writeFileSync(
    path.join(settingsDir, 'settings.json'),
    JSON.stringify({
      'workbench.startupEditor': 'none',
      'extensions.autoUpdate': false,
      'update.mode': 'none',
      'telemetry.telemetryLevel': 'off',
      'markdown-preview-enhanced.configPath': path.join(
        directory,
        'crossnote-config',
      ),
    }),
  );
  const port = await new Promise((resolve) => {
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1', () => {
      const value = listener.address().port;
      listener.close(() => resolve(value));
    });
  });
  const executable =
    process.env.VSCODE_EXECUTABLE_PATH ||
    path.join(process.env.LOCALAPPDATA, 'Programs/Microsoft VS Code/Code.exe');
  const log = fs.openSync(path.join(directory, 'code.log'), 'w');
  const host = spawn(
    executable,
    [
      '--new-window',
      '--skip-welcome',
      '--skip-release-notes',
      '--user-data-dir=' + path.join(directory, 'profile'),
      '--extensions-dir=' + path.join(directory, 'extensions'),
      '--extensionDevelopmentPath=' + root,
      '--extensionTestsPath=' + path.join(root, 'test/preview-webview-host.js'),
      '--remote-debugging-port=' + port,
    ],
    {
      env: { ...process.env, MPE_WEBVIEW_TEST_DIRECTORY: directory },
      stdio: ['ignore', log, log],
      windowsHide: false,
    },
  );
  const exited = new Promise((resolve) =>
    host.once('exit', (code) => resolve(code)),
  );
  let browser;
  try {
    const deadline = Date.now() + 20000;
    while (!browser && Date.now() < deadline) {
      try {
        browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, {
          timeout: 1000,
        });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }
    assert(browser, 'Development Host must expose its own CDP endpoint');
    const page = browser.contexts()[0].pages()[0];
    assert(page, 'Expected VS Code workbench page');
    async function frames(minimum) {
      const end = Date.now() + 12000;
      while (Date.now() < end) {
        const matches = [];
        for (const candidate of browser.contexts()[0].pages()) {
          for (const frame of candidate.frames()) {
            if (
              await frame
                .locator('#mpe-reading-width-slider')
                .count()
                .catch(() => 0)
            )
              matches.push(frame);
          }
        }
        if (matches.length >= minimum) return matches;
        const statusPath = path.join(directory, 'host-status.json');
        if (fs.existsSync(statusPath))
          assert(
            !JSON.parse(fs.readFileSync(statusPath, 'utf8')).error,
            fs.readFileSync(statusPath, 'utf8'),
          );
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      throw new Error('Expected at least ' + minimum + ' real MPE webviews');
    }
    let previews = await frames(1);
    const frame = previews[0];
    await frame.waitForFunction(
      () => document.querySelectorAll('.mpe-layout-block').length === 1000,
    );
    // The real host sends its first updateHtml after the initial template.
    // Wait for that startup render before measuring reading-only changes.
    await frame.evaluate(() => {
      window.nativeUpdateLog = [];
      window.addEventListener('message', (event) =>
        window.nativeUpdateLog.push(event.data?.command),
      );
    });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const measured = await frame.evaluate(async () => {
      window.nativeUpdateLog = [];
      const preview = document.querySelector('.crossnote[data-for="preview"]');
      const original = preview.firstChild;
      let replacements = 0;
      const observer = new MutationObserver((events) => {
        replacements += events.length;
      });
      observer.observe(preview, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      const slider = document.getElementById('mpe-reading-width-slider');
      const times = [];
      const start = performance.now();
      let previous;
      for (let i = 0; i < 24; i++) {
        const now = await new Promise(requestAnimationFrame);
        if (previous !== undefined) times.push(now - previous);
        previous = now;
        slider.value = String(100 - (i <= 12 ? i : 24 - i) * 5);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      }
      slider.value = '63';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(requestAnimationFrame);
      observer.disconnect();
      times.sort((a, b) => a - b);
      return {
        inputs: 24,
        elapsed: performance.now() - start,
        p50: times[Math.floor(times.length * 0.5)],
        p95: times[Math.floor(times.length * 0.95)],
        max: Math.max(...times),
        replacements,
        retained: original === preview.firstChild,
        width: document.getElementById('mpe-reading-width').value,
        chunks: preview.querySelectorAll('.mpe-layout-block').length,
        viewport: { width: innerWidth, height: innerHeight },
        messages: window.nativeUpdateLog,
      };
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert(
      measured.retained &&
        measured.replacements === 0 &&
        measured.width === '63',
      JSON.stringify(measured),
    );
    const statusPath = path.join(directory, 'host-status.json');
    async function action(id, name) {
      fs.writeFileSync(
        path.join(directory, 'request.json'),
        JSON.stringify({ id, action: name }),
      );
      if (name === 'done') return;
      const end = Date.now() + 10000;
      while (Date.now() < end) {
        const status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
        assert(!status.error, status.error);
        if (status.completed === id) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error('Host did not complete ' + name);
    }
    await action(1, 'custom');
    previews = await frames(2);
    for (const preview of previews)
      assert.equal(
        await preview.locator('#mpe-reading-width').inputValue(),
        '63',
      );
    await action(2, 'side-panel');
    previews = await frames(2);
    await new Promise((resolve) => setTimeout(resolve, 500));
    previews = await frames(2);
    await previews[previews.length - 1]
      .locator('#mpe-reading-width')
      .fill('71');
    await previews[previews.length - 1]
      .locator('#mpe-reading-width')
      .press('Enter');
    await new Promise((resolve) => setTimeout(resolve, 350));
    for (const preview of previews)
      assert.equal(
        await preview.locator('#mpe-reading-width').inputValue(),
        '71',
      );
    const multiViewMeasured = await previews[previews.length - 1].evaluate(
      async () => {
        const slider = document.getElementById('mpe-reading-width-slider');
        const frames = [];
        let previous;
        const start = performance.now();
        for (let i = 0; i < 24; i++) {
          const now = await new Promise(requestAnimationFrame);
          if (previous !== undefined) frames.push(now - previous);
          previous = now;
          slider.value = String(70 - i);
          slider.dispatchEvent(new Event('input', { bubbles: true }));
        }
        slider.value = '71';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        slider.dispatchEvent(new Event('change', { bubbles: true }));
        frames.sort((a, b) => a - b);
        return {
          elapsed: performance.now() - start,
          p95: frames[Math.floor(frames.length * 0.95)],
          max: Math.max(...frames),
          inputs: 24,
        };
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    await page.screenshot({ path: path.join(directory, 'webview.png') });
    const result = {
      ...JSON.parse(fs.readFileSync(statusPath, 'utf8')),
      measured,
      multiViewMeasured,
      previewCount: previews.length,
      syncedWidth: 71,
      directory,
    };
    fs.writeFileSync(
      path.join(directory, 'results.json'),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
    await action(3, 'done');
    const exitCode = await exited;
    assert.equal(exitCode, 0, 'Development Host test exit');
  } finally {
    await browser?.close().catch(() => {});
    if (host.exitCode === null) {
      if (process.platform === 'win32') {
        try {
          require('child_process').execFileSync(
            'taskkill',
            ['/PID', String(host.pid), '/T', '/F'],
            { windowsHide: true, stdio: 'ignore' },
          );
        } catch {
          /* Already exited. */
        }
      } else {
        host.kill();
      }
      await exited;
    }
    fs.closeSync(log);
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
