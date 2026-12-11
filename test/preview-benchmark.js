// Bounded, single-browser comparison against the committed feature baseline.
// Node 20+; see DEVELOPMENT.md. Never runs a matrix implicitly.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync, spawn } = require('child_process');
const { createRequire } = require('module');
const { pathToFileURL } = require('url');
const { Notebook, utility } = require('crossnote');
const { chromium } = createRequire(
  require.resolve('@vscode/test-web/package.json'),
)('playwright');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf('--' + name);
  return index < 0 ? fallback : args[index + 1];
}
const fixture = option('fixture', 'short');
const variants = option('variants', 'baseline,current').split(',');
const duration = Number(option('duration', '3000'));
const steps = Number(option('steps', '0'));
assert(['short', 'medium', 'long', 'rich', 'table'].includes(fixture));
assert(duration >= 0 && duration <= 3000 && steps >= 0 && steps <= 91);
assert(variants.every((v) => ['baseline', 'updates', 'current'].includes(v)));
assert(variants.length <= 3);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(
  option(
    'output',
    path.join(root, '.git/preview-performance', stamp + '-' + fixture),
  ),
);
const corpus = require('./preview-performance-corpus');

async function main() {
  assert(
    process.env.MPE_PREVIEW_TEST_LEASE,
    'Use pnpm test:preview:performance so the supervisor owns the shared lock and timeout',
  );
  const identity = {
    task: 'md-reader bounded benchmark',
    pid: process.pid,
    utc: new Date().toISOString(),
  };
  fs.mkdirSync(output, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mpe-benchmark-'));
  let server;
  let browser;
  let sampler;
  let timer;
  const results = {
    ...identity,
    node: process.version,
    revision: execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
    }).trim(),
    baselineRef: '32237ac',
    updatesRef: '7b444bc',
    implementationHashes: Object.fromEntries(
      [
        'media/reading-controls.js',
        'media/reading-controls.css',
        'media/preview-layout.js',
        'scripts/patch-crossnote-preview.js',
      ].map((name) => [
        name,
        require('crypto')
          .createHash('sha256')
          .update(fs.readFileSync(path.join(root, name)))
          .digest('hex'),
      ]),
    ),
    fixture,
    duration,
    steps,
    viewport: { width: 1200, height: 820 },
    position: option('position', 'top'),
    toc: args.includes('--toc'),
    runs: [],
  };
  try {
    timer = setTimeout(() => {
      console.error('Benchmark exceeded 60 second total bound');
      server?.kill().catch(() => {});
      process.exitCode = 1;
    }, 60000);
    timer.unref();
    const markdown = corpus(fixture);
    results.characters = markdown.length;
    results.sha256 = require('crypto')
      .createHash('sha256')
      .update(markdown)
      .digest('hex');
    const sourcePath = path.join(temp, fixture + '.md');
    fs.writeFileSync(sourcePath, markdown);
    const notebook = await Notebook.init({
      notebookPath: temp,
      config: {
        previewTheme: 'github-light.css',
        mathRenderingOption: 'KaTeX',
        scrollSync: true,
      },
    });
    utility.setCrossnoteBuildDirectory(path.join(root, 'crossnote'));
    const engine = notebook.getNoteMarkdownEngine(sourcePath);
    const { tocHTML } = await engine.parseMD(markdown, { isForPreview: true });
    server = await chromium.launchServer({
      headless: true,
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    });
    identity.browserPid = server.process().pid;
    browser = await chromium.connect(server.wsEndpoint());
    results.browser = browser.version();
    const browserCdp = await browser.newBrowserCDPSession();
    results.gpu = (await browserCdp.send('SystemInfo.getInfo')).gpu;
    if (args.includes('--gpu')) {
      sampler = spawn(
        'nvidia-smi',
        [
          '--query-gpu=timestamp,index,utilization.gpu,memory.used',
          '--format=csv,noheader,nounits',
          '--loop-ms=200',
        ],
        { windowsHide: true },
      );
      const stream = fs.createWriteStream(path.join(output, 'gpu.csv'));
      sampler.stdout.pipe(stream);
      sampler.on('error', (e) => {
        results.gpuSamplingError = e.message;
      });
      sampler.stderr.on('data', () => {});
    }
    for (const variant of variants) {
      const variantDir = path.join(temp, variant);
      fs.mkdirSync(variantDir);
      const ref = variant === 'updates' ? '7b444bc' : '32237ac';
      const media = (name) => pathToFileURL(path.join(variantDir, name)).href;
      for (const name of ['reading-controls.js', 'reading-controls.css']) {
        fs.writeFileSync(
          path.join(variantDir, name),
          variant === 'current'
            ? fs.readFileSync(path.join(root, 'media', name))
            : execFileSync('git', ['show', ref + ':media/' + name], {
                cwd: root,
              }),
        );
      }
      const html = await engine.generateHTMLTemplateForPreview({
        inputString: markdown,
        config: {
          sourceUri: pathToFileURL(sourcePath).href,
          isVSCode: true,
          scrollSync: true,
        },
        vscodePreviewPanel: null,
        head: `<link rel="stylesheet" href="${media('reading-controls.css')}">
          ${variant === 'current' ? `<script defer src="${pathToFileURL(path.join(root, 'media/preview-layout.js')).href}"></script>` : ''}
          <script>
            window.recordedMessages = [];
            window.acquireVsCodeApi = () => ({postMessage: m => {
              window.recordedMessages.push(m);
              if (m.command === 'webviewFinishLoading') setTimeout(() => window.dispatchEvent(new MessageEvent('message', {data: {
                command: 'updateHtml', sourceUri: ${JSON.stringify(pathToFileURL(sourcePath).href)},
                html: document.querySelector('.crossnote[data-for="preview"]').innerHTML,
                totalLineCount: ${markdown.split('\n').length}, sourceScheme: 'file',
                markdown: ${JSON.stringify(markdown)}, tocHTML: ${JSON.stringify(tocHTML)}, yamlConfig: {}
              }})), 0);
              if (m.command === 'setPreviewReadingPreferences') setTimeout(() => window.dispatchEvent(new MessageEvent('message', {data: {command: 'updateReadingPreferences', preferences: m.args[0]}})), 5);
            }, getState: () => null, setState: () => {}});
          </script>
          <script id="mpe-reading-controls-script" defer src="${media('reading-controls.js')}" data-width="100" data-font-size="16" data-labels="{}"></script>`,
      });
      const htmlPath = path.join(variantDir, 'preview.html');
      fs.writeFileSync(
        htmlPath,
        html.replace(/<script[^>]+src="https:[^"]+"[^>]*><\/script>/g, ''),
      );
      const page = await browser.newPage({ viewport: results.viewport });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://**/*', (route) => route.abort());
      await page.goto(pathToFileURL(htmlPath).href, { timeout: 20000 });
      await page.waitForSelector('#mpe-reading-width-slider');
      await page.waitForTimeout(600);
      if (results.toc) {
        await page.locator('#mpe-reading-toc').click();
        await page.waitForTimeout(100);
      }
      if (results.position === 'middle') {
        await page.evaluate(() => {
          const nodes = document.querySelectorAll(
            '.crossnote[data-for="preview"] > p',
          );
          nodes[Math.floor(nodes.length / 2)]?.scrollIntoView();
        });
        await page.waitForTimeout(250);
      }
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Performance.enable');
      const before = await cdp.send('Performance.getMetrics');
      const processes = (await browserCdp.send('SystemInfo.getProcessInfo'))
        .processInfo;
      const startUtc = new Date().toISOString();
      let traceDone;
      if (args.includes('--trace')) {
        traceDone = new Promise((resolve) =>
          browserCdp.once('Tracing.tracingComplete', resolve),
        );
        await browserCdp.send('Tracing.start', {
          categories:
            'devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline',
          transferMode: 'ReturnAsStream',
        });
      }
      const measured = await page.evaluate(
        async ({ duration, steps }) => {
          const preview = document.querySelector(
            '.crossnote[data-for="preview"]',
          );
          const original = preview.firstChild;
          const slider = document.getElementById('mpe-reading-width-slider');
          const frames = [];
          const tasks = [];
          const observer = new PerformanceObserver((entries) =>
            entries.getEntries().forEach((e) => tasks.push(e.duration)),
          );
          observer.observe({ type: 'longtask', buffered: false });
          const start = performance.now();
          let previous;
          let inputs = 0;
          while (
            steps ? inputs < steps : performance.now() - start < duration
          ) {
            const now = await new Promise(requestAnimationFrame);
            if (previous !== undefined) frames.push(now - previous);
            previous = now;
            const phase = inputs % 24;
            slider.value = String(
              100 - Math.round((phase <= 12 ? phase : 24 - phase) * 5),
            );
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            inputs++;
          }
          slider.value = '100';
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          slider.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          frames.sort((a, b) => a - b);
          observer.disconnect();
          return {
            elapsed: performance.now() - start,
            inputs,
            p50: frames[Math.floor(frames.length * 0.5)],
            p95: frames[Math.floor(frames.length * 0.95)],
            max: Math.max(...frames),
            longTasks: tasks,
            elements: preview.querySelectorAll('*').length,
            firstChildRetained: original === preview.firstChild,
            finalWidth: preview.getBoundingClientRect().width,
            finalValue: document.getElementById('mpe-reading-width').value,
            chunks: preview.querySelectorAll('.mpe-layout-block').length,
          };
        },
        { duration, steps },
      );
      const endUtc = new Date().toISOString();
      const after = await cdp.send('Performance.getMetrics');
      const metrics = Object.fromEntries(
        after.metrics.map((m) => [
          m.name,
          m.value - (before.metrics.find((b) => b.name === m.name)?.value || 0),
        ]),
      );
      const cpu = (
        await browserCdp.send('SystemInfo.getProcessInfo')
      ).processInfo.map((p) => ({
        ...p,
        cpuDelta:
          p.cpuTime - (processes.find((b) => b.id === p.id)?.cpuTime || 0),
      }));
      if (traceDone) {
        await browserCdp.send('Tracing.end');
        const { stream } = await traceDone;
        let trace = '';
        for (;;) {
          const chunk = await browserCdp.send('IO.read', { handle: stream });
          trace += chunk.data;
          if (chunk.eof) break;
        }
        await browserCdp.send('IO.close', { handle: stream });
        fs.writeFileSync(path.join(output, variant + '.trace.json'), trace);
      }
      const followup = await page.evaluate(async () => {
        const tasks = [];
        const observer = new PerformanceObserver((entries) =>
          entries.getEntries().forEach((e) => tasks.push(e.duration)),
        );
        observer.observe({ type: 'longtask' });
        async function framesFor(ms) {
          const end = performance.now() + ms;
          const frames = [];
          let previous;
          do {
            const now = await new Promise(requestAnimationFrame);
            if (previous !== undefined) frames.push(now - previous);
            previous = now;
          } while (performance.now() < end);
          frames.sort((a, b) => a - b);
          return {
            p95: frames[Math.floor(frames.length * 0.95)],
            max: Math.max(...frames),
          };
        }
        const start = performance.now();
        const settleFrames = await framesFor(450);
        const settled = performance.now();
        const headings = document.querySelectorAll(
          '.crossnote[data-for="preview"] h2',
        );
        const heading = headings[Math.floor(headings.length * 0.8)];
        const layout = window.mpePreviewLayout;
        if (heading) layout?.prepareTarget(heading);
        heading?.scrollIntoView({ block: 'start' });
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const jumped = performance.now();
        const top = heading?.getBoundingClientRect().top;
        const preview = document.querySelector(
          '.crossnote[data-for="preview"]',
        );
        window.dispatchEvent(
          new MessageEvent('message', {
            data: {
              command: 'changeTextEditorSelection',
              line: 40,
              character: 2,
              topRatio: 0.4,
              forced: true,
            },
          }),
        );
        const syncFrames = await framesFor(250);
        observer.disconnect();
        return {
          settleMs: settled - start,
          jumpMs: jumped - settled,
          headingTop: top,
          syncMs: performance.now() - jumped,
          scrollY: window.scrollY,
          settleFrames,
          syncFrames,
          longTasks: tasks,
          target: Array.from(preview.querySelectorAll('[data-source-line]'))
            .filter((n) => Number(n.getAttribute('data-source-line')) <= 41)
            .at(-1)
            ?.getBoundingClientRect().top,
        };
      });
      const afterFollowup = await cdp.send('Performance.getMetrics');
      followup.metrics = Object.fromEntries(
        afterFollowup.metrics.map((m) => [
          m.name,
          m.value - (after.metrics.find((b) => b.name === m.name)?.value || 0),
        ]),
      );
      let workingSet;
      if (process.platform === 'win32') {
        workingSet = JSON.parse(
          execFileSync(
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              'Get-Process -Id ' +
                cpu.map((p) => p.id).join(',') +
                ' -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64,PeakWorkingSet64 | ConvertTo-Json -Compress',
            ],
            { encoding: 'utf8', windowsHide: true },
          ),
        );
      }
      const run = {
        workingSet,
        variant,
        startUtc,
        endUtc,
        ...measured,
        metrics,
        processes: cpu,
        heapBytes: after.metrics.find((m) => m.name === 'JSHeapUsedSize')
          ?.value,
        followup,
        errors,
      };
      results.runs.push(run);
      fs.writeFileSync(
        path.join(output, 'results.json'),
        JSON.stringify(results, null, 2),
      );
      console.log(
        JSON.stringify({
          variant,
          inputs: run.inputs,
          elapsed: run.elapsed,
          p50: run.p50,
          p95: run.p95,
          max: run.max,
          styleMs: metrics.RecalcStyleDuration * 1000,
          layoutMs: metrics.LayoutDuration * 1000,
          chunks: run.chunks,
          errors,
        }),
      );
      assert.equal(run.finalValue, '100');
      assert(run.firstChildRetained);
      assert.deepEqual(errors, []);
      if (['long', 'medium'].includes(fixture))
        assert(
          followup.target > 150 && followup.target < 450,
          'repeated source text must reach the requested viewport: ' +
            JSON.stringify(followup),
        );
      await page.close();
    }
  } finally {
    clearTimeout(timer);
    if (sampler) {
      const exited = new Promise((resolve) => sampler.once('exit', resolve));
      sampler.kill();
      if (sampler.exitCode === null) await exited;
    }
    await browser?.close();
    await server?.close();
    const pid = server?.process().pid;
    if (pid) {
      assert(
        server.process().exitCode !== null ||
          server.process().signalCode !== null,
        'browser server must exit before releasing shared lock',
      );
    }
    // temp is the absolute task-owned directory returned by mkdtempSync.
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
  console.log('Saved ' + path.join(output, 'results.json'));
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
