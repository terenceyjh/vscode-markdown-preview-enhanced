// Loaded by an isolated VS Code Extension Development Host, not by Mocha.
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

exports.run = async function () {
  const directory = process.env.MPE_WEBVIEW_TEST_DIRECTORY;
  if (!directory) throw new Error('Use test:preview:webview');
  const statusPath = path.join(directory, 'host-status.json');
  try {
    const extension = vscode.extensions.getExtension(
      'shd101wyy.markdown-preview-enhanced',
    );
    await extension.activate();
    const uri = vscode.Uri.file(path.join(directory, 'corpus/long.md'));
    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document);
    await vscode.commands.executeCommand(
      'markdown-preview-enhanced.openPreviewToTheSide',
      uri,
    );
    fs.writeFileSync(
      statusPath,
      JSON.stringify({
        ready: true,
        version: vscode.version,
        node: process.version,
      }),
    );
    let completed = 0;
    const start = Date.now();
    while (Date.now() - start < 45000) {
      const requestPath = path.join(directory, 'request.json');
      if (fs.existsSync(requestPath)) {
        const request = JSON.parse(fs.readFileSync(requestPath, 'utf8'));
        if (request.id > completed) {
          if (request.action === 'done') return;
          if (request.action === 'custom') {
            await vscode.commands.executeCommand(
              'vscode.openWith',
              uri,
              'markdown-preview-enhanced',
              vscode.ViewColumn.One,
            );
          } else if (request.action === 'side-panel') {
            await vscode.commands.executeCommand(
              'markdown-preview-enhanced.openPreviewInSidePanel',
              uri,
            );
          }
          completed = request.id;
          fs.writeFileSync(
            statusPath,
            JSON.stringify({
              ready: true,
              completed,
              version: vscode.version,
              node: process.version,
            }),
          );
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('VS Code webview test did not finish in 45 seconds');
  } catch (error) {
    fs.writeFileSync(
      statusPath,
      JSON.stringify({ error: error.stack || String(error) }),
    );
    throw error;
  }
};
