/* global suite, test, suiteSetup, suiteTeardown */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const { stubPlugin } = require('./vscode-stub');

let controls;
const tmpFile = path.join(__dirname, '.preview-reading-controls.bundle.cjs');

suite('preview reading preferences', function () {
  suiteSetup(async function () {
    const result = await esbuild.build({
      entryPoints: [path.join(__dirname, '../src/preview-reading-controls.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node18',
      write: false,
      plugins: [stubPlugin()],
    });
    fs.writeFileSync(tmpFile, result.outputFiles[0].text);
    controls = require(tmpFile);
  });

  suiteTeardown(function () {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  });

  test('missing or corrupt stored preferences recover to usable values', function () {
    for (const value of [
      undefined,
      null,
      '',
      { width: NaN, fontSize: Infinity },
    ]) {
      assert.deepStrictEqual(controls.normalizeReadingPreferences(value), {
        width: 100,
        fontSize: 16,
      });
    }
    assert.deepStrictEqual(
      controls.normalizeReadingPreferences({ width: -1, fontSize: 900 }),
      { width: 20, fontSize: 48 },
    );
  });

  test('partial updates from separate previews preserve the other preference', function () {
    let value = { width: 75, fontSize: 18 };
    value = controls.mergeReadingPreferences(value, { width: 60 });
    value = controls.mergeReadingPreferences(value, { fontSize: 20 });
    value = controls.mergeReadingPreferences(value, {
      width: 'broken',
      fontSize: Infinity,
      otherSetting: true,
    });
    assert.deepStrictEqual(value, { width: 60, fontSize: 20 });
    assert.deepStrictEqual(
      controls.mergeReadingPreferences(value, null),
      value,
    );
  });

  test('new preview HTML contains the saved preferences and packaged resources', function () {
    const head = controls.getReadingControlsHead(
      {
        globalState: {
          get: (key) => {
            assert.strictEqual(key, 'previewReadingPreferences');
            return { width: 75, fontSize: 18 };
          },
        },
        extensionUri: { scheme: 'file', authority: '', path: '/extension' },
      },
      { asWebviewUri: (uri) => uri },
    );
    assert.ok(head.includes('data-width="75"'));
    assert.ok(head.includes('data-font-size="18"'));
    assert.ok(head.includes('/media/reading-controls.css'));
    assert.ok(head.includes('/media/reading-controls.js'));
    assert.ok(head.includes('/media/preview-layout.js'));
    assert.ok(head.includes('&quot;toolbar&quot;'));
  });
});
