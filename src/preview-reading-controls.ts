import * as vscode from 'vscode';

// Keep reading preferences in extension storage so dragging never reloads the
// Markdown renderer or changes the document's exported/printed appearance.
export const READING_PREFERENCES_KEY = 'previewReadingPreferences';

export interface ReadingPreferences {
  width: number;
  fontSize: number;
}

export function normalizeReadingPreferences(
  value: unknown,
): ReadingPreferences {
  const preferences = value as Partial<ReadingPreferences> | null;
  const clamp = (value: unknown, fallback: number, min: number, max: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(min, Math.round(value)))
      : fallback;
  return {
    width: clamp(preferences?.width, 100, 20, 100),
    fontSize: clamp(preferences?.fontSize, 16, 8, 48),
  };
}

export function mergeReadingPreferences(
  current: ReadingPreferences,
  update: unknown,
): ReadingPreferences {
  if (!update || typeof update !== 'object') {
    return current;
  }
  const patch = update as Partial<ReadingPreferences>;
  return normalizeReadingPreferences({
    width:
      typeof patch.width === 'number' && Number.isFinite(patch.width)
        ? patch.width
        : current.width,
    fontSize:
      typeof patch.fontSize === 'number' && Number.isFinite(patch.fontSize)
        ? patch.fontSize
        : current.fontSize,
  });
}

export function getReadingControlsHead(
  context: vscode.ExtensionContext,
  webview: vscode.Webview,
): string {
  const preferences = normalizeReadingPreferences(
    context.globalState.get(READING_PREFERENCES_KEY),
  );
  const resource = (name: string) =>
    webview.asWebviewUri(
      vscode.Uri.joinPath(context.extensionUri, 'media', name),
    );
  const labels = {
    toolbar: vscode.l10n.t('Reading controls'),
    width: vscode.l10n.t('Width'),
    fontSize: vscode.l10n.t('Font size'),
    decrease: vscode.l10n.t('Decrease font size'),
    increase: vscode.l10n.t('Increase font size'),
    reset: vscode.l10n.t('Reset reading settings'),
    toc: vscode.l10n.t('Table of contents'),
    showToc: vscode.l10n.t('Show table of contents'),
    hideToc: vscode.l10n.t('Hide table of contents'),
    emptyToc: vscode.l10n.t('No headings in this document.'),
  };
  const escapeAttribute = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<link rel="stylesheet" href="${resource('reading-controls.css')}">
    <script defer src="${resource('preview-layout.js')}"></script>
    <script id="mpe-reading-controls-script" defer src="${resource('reading-controls.js')}"
      data-width="${preferences.width}" data-font-size="${preferences.fontSize}"
      data-labels="${escapeAttribute(JSON.stringify(labels))}"></script>`;
}
