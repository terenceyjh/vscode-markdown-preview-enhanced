/* global require, module */
/* eslint-disable @typescript-eslint/no-require-imports -- Gulp's Node 18 CommonJS build helper. */
const { createHash } = require('crypto');

// Reproducible adapter for the exact published dependency. Do not edit the
// generated crossnote/ directory. A dependency update must review these five
// integration points and the source-map/navigation browser regressions.
module.exports = function patchCrossnotePreview(source, version) {
  const expected =
    '6822f2e7c08be6b9235865c4f9ccdcbf806862faeef144be86737920bbcb8ce4';
  if (
    version !== '0.9.44' ||
    createHash('sha256').update(source).digest('hex') !== expected
  ) {
    throw new Error(
      'Crossnote preview changed: review scripts/patch-crossnote-preview.js before building',
    );
  }
  const changes = [
    [
      'de=(0,q1.useCallback)(f1=>{',
      'de=(0,q1.useCallback)(f1=>{if(window.mpePreviewLayout?.scrollTo(A.current,f1)){r.current=Date.now()+500,H.current=!0,requestAnimationFrame(()=>{H.current=!1});return}',
    ],
    [
      'Wn=(0,q1.useCallback)(()=>{',
      'Wn=(0,q1.useCallback)(()=>{if(window.mpePreviewLayout){let map=window.mpePreviewLayout.lineMap(A.current,i.current);if(map)return map}',
    ],
    [
      'ir=(0,q1.useCallback)((f1,w1=.372,Z1)=>{',
      'ir=(0,q1.useCallback)((f1,w1=.372,Z1)=>{window.mpePreviewLayout?.prepareLine(A.current,f1);',
    ],
    [
      'function kk(n,e){let t=n.nodes[n.nodeIndices[e]];if(!t||!t.isConnected)return null;',
      'function kk(n,e){let t=n.nodes[n.nodeIndices[e]];if(!t||!t.isConnected||window.mpePreviewLayout?.isDeferred(t))return null;',
    ],
    [
      'u.current=Z1&&vC1(Z1.start)&&vC1(Z1.end)?Z1:null,',
      'u.current=Z1&&vC1(Z1.start)&&vC1(Z1.end)?Z1:null,u.current&&(window.mpePreviewLayout?.prepareLine(A.current,u.current.start.line),window.mpePreviewLayout?.prepareLine(A.current,u.current.end.line,true)),',
    ],
  ];
  for (const [before, after] of changes) {
    if (source.split(before).length !== 2) {
      throw new Error('Crossnote adapter must match exactly once: ' + before);
    }
    source = source.replace(before, after);
  }
  return 'window.mpePreviewLayoutAdapter = true;\n' + source;
};
