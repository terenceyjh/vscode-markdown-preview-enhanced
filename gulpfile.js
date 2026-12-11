/**
 * Delete ./crossnote directory
 * Then copy files from
 * - ./node_modules/crossnote/out/dependencies/. to ./crossnote/dependencies/
 * - ./node_modules/crossnote/out/styles/.       to ./crossnote/styles/
 * - ./node_modules/crossnote/out/webview/.      to ./crossnote/webview/
 * - ./node_modules/crossnote/out/server-app/.   to ./crossnote/server-app/
 */
const gulp = require('gulp');
const fs = require('fs');
const patchCrossnotePreview = require('./scripts/patch-crossnote-preview');

gulp.task('clean-out', (cb) => {
  // Delete ./out folder
  if (fs.existsSync('./out')) {
    fs.rmSync('./out', { recursive: true });
  }
  cb();
});

gulp.task('copy-files', async () => {
  // Delete ./crossnote directory
  if (fs.existsSync('./crossnote')) {
    fs.rmSync('./crossnote', { recursive: true });
  }

  // server-app is the browser app of `crossnote serve` and (from crossnote
  // 0.9.37 on) the shell of the standalone wiki that buildStandaloneWiki
  // embeds. Without it the server app opens as a blank page: the shell HTML
  // loads but its script 404s.
  // Await every copy before applying the checked adapter or bundling. This
  // also prevents a later copy completion from overwriting the adaptation.
  await Promise.all(
    ['dependencies', 'styles', 'webview', 'server-app'].map(
      (directory) =>
        new Promise((resolve, reject) => {
          gulp
            .src(`./node_modules/crossnote/out/${directory}/**/*`, {
              encoding: false,
            })
            .on('error', reject)
            .pipe(gulp.dest(`./crossnote/${directory}/`))
            .on('error', reject)
            .on('end', resolve);
        }),
    ),
  );
  const previewPath = './crossnote/webview/preview.js';
  fs.writeFileSync(
    previewPath,
    patchCrossnotePreview(
      fs.readFileSync(previewPath, 'utf8'),
      JSON.parse(
        fs.readFileSync('./node_modules/crossnote/package.json', 'utf8'),
      ).version,
    ),
  );

  console.log('Copy files done.');
});
