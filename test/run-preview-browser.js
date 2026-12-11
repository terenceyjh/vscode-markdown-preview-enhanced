// Own the shared lease and enforce the wall-clock bound outside the browser
// test process, including synchronous Markdown parsing or a hung Chromium.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const script = process.argv[2];
if (
  ![
    'reading-controls.browser.js',
    'preview-benchmark.js',
    'preview-webview.js',
  ].includes(script)
) {
  throw new Error('Expected an explicitly supported preview test script');
}
const lockPath = path.resolve(__dirname, '../../.md-renderer-benchmark.lock');
let lease;
try {
  lease = fs.openSync(lockPath, 'wx');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error(
    'Preview test resource is occupied: ' +
      lockPath +
      '. Wait for its owner; do not remove a live lease.',
  );
  process.exit(1);
}
const identity = {
  task: 'md-reader ' + script,
  pid: process.pid,
  utc: new Date().toISOString(),
};
let child;
let timeout;
let stopped = false;
function stop() {
  if (stopped || !child || child.exitCode !== null) return;
  stopped = true;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } catch {
      /* Already exited. */
    }
  } else {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      /* Already exited. */
    }
  }
}
try {
  child = spawn(
    process.execPath,
    [path.join(__dirname, script), ...process.argv.slice(3)],
    {
      stdio: 'inherit',
      windowsHide: true,
      detached: process.platform !== 'win32',
      env: { ...process.env, MPE_PREVIEW_TEST_LEASE: lockPath },
    },
  );
  identity.childPid = child.pid;
  fs.writeFileSync(lease, JSON.stringify(identity));
  timeout = setTimeout(() => {
    console.error(
      'Preview test exceeded 60 seconds; stopping its own process tree',
    );
    stop();
  }, 60000);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  child.once('error', (error) => {
    console.error(error);
    process.exitCode = 1;
  });
  child.once('close', (code) => {
    clearTimeout(timeout);
    fs.closeSync(lease);
    fs.unlinkSync(lockPath);
    process.exitCode = code || (stopped ? 1 : 0);
  });
} catch (error) {
  stop();
  clearTimeout(timeout);
  fs.closeSync(lease);
  fs.unlinkSync(lockPath);
  throw error;
}
