(function () {
  'use strict';

  var script = document.getElementById('mpe-reading-controls-script');
  if (!script || document.body.hasAttribute('data-presentation-mode')) {
    return;
  }
  var api =
    typeof window.acquireVsCodeApi === 'function'
      ? window.acquireVsCodeApi()
      : null;
  var labels = JSON.parse(script.dataset.labels || '{}');
  var preferences = {
    width: Number(script.dataset.width) || 100,
    fontSize: Number(script.dataset.fontSize) || 16,
  };
  var saveTimer;
  var pendingChanges = {};
  var draftInputs = new WeakSet();
  var applyFrame;
  var previewTarget;
  // Screen-only declarations leave print/export on Crossnote's own styles.
  var readingStyle = document.createElement('style');
  readingStyle.media = 'screen';
  document.head.appendChild(readingStyle);
  readingStyle.sheet.insertRule(
    'body.mpe-has-reading-controls:not([data-presentation-mode]) ' +
      '.crossnote[data-for="preview"] {}',
  );
  var previewRule = readingStyle.sheet.cssRules[0];
  var styleValues = {};
  var appliedGeometry;

  function styleIfChanged(node, key, value) {
    if (styleValues[key] !== value) {
      node.style.setProperty(key, value, 'important');
      styleValues[key] = value;
    }
  }

  function valueIfChanged(input, value) {
    value = String(value);
    if (input.value !== value) {
      input.value = value;
    }
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className;
    if (text) {
      node.textContent = text;
    }
    return node;
  }

  var toolbar = element('div', 'mpe-reading-controls');
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', labels.toolbar);
  // Keep clicks and range-keyboard actions out of preview-to-editor sync.
  ['click', 'dblclick', 'pointerdown', 'keydown', 'keyup'].forEach(
    function (name) {
      toolbar.addEventListener(name, function (event) {
        event.stopPropagation();
      });
    },
  );

  function numberInput(name, min, max) {
    var input = element('input', 'mpe-reading-number');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.setAttribute('aria-label', name);
    return input;
  }

  function button(label, text) {
    var result = element('button', 'mpe-reading-button', text);
    result.type = 'button';
    result.title = label;
    result.setAttribute('aria-label', label);
    return result;
  }

  var widthGroup = element('div', 'mpe-reading-group');
  var widthLabel = element('label', '', labels.width);
  var slider = element('input', 'mpe-reading-slider');
  slider.id = 'mpe-reading-width-slider';
  slider.type = 'range';
  slider.min = '20';
  slider.max = '100';
  slider.step = '1';
  widthLabel.htmlFor = slider.id;
  slider.setAttribute('aria-label', labels.width);
  var widthInput = numberInput(labels.width + ' (%)', 20, 100);
  widthInput.id = 'mpe-reading-width';
  widthGroup.append(widthLabel, slider, widthInput, element('span', '', '%'));

  var fontGroup = element('div', 'mpe-reading-group');
  var fontLabel = element('label', '', labels.fontSize);
  var decrease = button(labels.decrease, '−');
  var fontInput = numberInput(labels.fontSize + ' (px)', 8, 48);
  fontInput.id = 'mpe-reading-font-size';
  fontLabel.htmlFor = fontInput.id;
  var increase = button(labels.increase, '+');
  fontGroup.append(
    fontLabel,
    decrease,
    fontInput,
    element('span', '', 'px'),
    increase,
  );
  var reset = button(labels.reset, '↺');
  var toc = button(labels.toc, labels.toc);
  toc.id = 'mpe-reading-toc';
  toc.classList.add('mpe-reading-toc-button');
  toc.setAttribute('aria-controls', 'mpe-preview-toc');
  toc.setAttribute('aria-expanded', 'false');
  toolbar.append(toc, widthGroup, fontGroup, reset);

  function nativeTocButton() {
    // Crossnote's pinned preview renders back-to-top, refresh, then TOC.
    // Delegate visibility to its control so the original button and sidebar
    // keep the same React-owned state and persistence.
    return document.querySelector('.topbar > div > div[title]:last-child');
  }

  var connectedSidebars = new WeakSet();
  var observedPreview;
  var observedContent;
  var tocFrame;
  var tocSignature;
  var tocRoot;
  var generatedHeadingId = 0;
  var branchStates = new Map();
  var tocObserver = new MutationObserver(scheduleToc);

  function scheduleToc() {
    cancelAnimationFrame(tocFrame);
    tocFrame = requestAnimationFrame(renderToc);
  }

  function connectToc() {
    var preview = document.querySelector('.crossnote[data-for="preview"]');
    var content = document.querySelector('.md-sidebar-toc-content');
    if (preview !== observedPreview || content !== observedContent) {
      tocObserver.disconnect();
      observedPreview = preview;
      observedContent = content;
      if (preview) {
        tocObserver.observe(preview, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }
      if (content) {
        tocObserver.observe(content, { childList: true });
      }
    }
    scheduleToc();
  }

  function rememberBranches() {
    if (tocRoot) {
      tocRoot.querySelectorAll('details').forEach(function (branch) {
        var link = branch.querySelector('summary > a');
        branchStates.set(link.hash, branch.open);
      });
    }
  }

  function renderToc() {
    if (!observedPreview || !observedContent) {
      return;
    }
    // Read the renderer's heading elements rather than scanning Markdown text.
    // Crossnote's own TOC currently omits Setext headings (=== / ---), which
    // render correctly but have no anchor. Keep existing ATX/custom IDs intact.
    var headings = Array.from(
      observedPreview.querySelectorAll('h1, h2, h3, h4, h5, h6'),
    ).map(function (heading) {
      if (!heading.id) {
        var id;
        do {
          generatedHeadingId++;
          id = 'mpe-toc-heading-' + generatedHeadingId;
        } while (document.getElementById(id));
        heading.id = id;
      }
      return {
        id: heading.id,
        level: Number(heading.tagName.slice(1)) - 1,
        text: heading.textContent.replace(/\s+/g, ' ').trim(),
      };
    });
    var signature = JSON.stringify(headings);
    if (signature === tocSignature && observedContent.firstChild === tocRoot) {
      return;
    }
    rememberBranches();
    tocSignature = signature;
    tocRoot = element('div', 'md-toc');
    var parents = [{ level: -1, node: tocRoot }];
    headings.forEach(function (heading, index) {
      while (parents[parents.length - 1].level >= heading.level) {
        parents.pop();
      }
      var parent = parents[parents.length - 1].node;
      var hasChildren =
        index + 1 < headings.length &&
        headings[index + 1].level > heading.level;
      var wrapper = element(
        hasChildren ? 'summary' : 'div',
        'md-toc-link-wrapper',
      );
      wrapper.dataset.level = String(heading.level);
      var link = element('a', 'md-toc-link', heading.text || '…');
      link.setAttribute('href', '#' + encodeURIComponent(heading.id));
      wrapper.appendChild(link);
      if (hasChildren) {
        var branch = element('details', 'md-toc-details');
        branch.open = branchStates.get(link.hash) !== false;
        branch.appendChild(wrapper);
        parent.appendChild(branch);
        parents.push({ level: heading.level, node: branch });
      } else {
        parent.appendChild(wrapper);
      }
    });
    if (!headings.length) {
      tocRoot.appendChild(element('p', 'mpe-toc-empty', labels.emptyToc));
    }
    observedContent.replaceChildren(tocRoot);
  }

  function syncToc() {
    var expanded = document.body.classList.contains('show-sidebar-toc');
    toc.disabled = !nativeTocButton();
    toc.setAttribute('aria-expanded', String(expanded));
    toc.title = expanded ? labels.hideToc : labels.showToc;
    apply();
    var sidebar = document.querySelector('.md-sidebar-toc');
    if (sidebar) {
      sidebar.id = 'mpe-preview-toc';
      sidebar.setAttribute('role', 'navigation');
      sidebar.setAttribute('aria-label', labels.toc);
      if (!connectedSidebars.has(sidebar)) {
        connectedSidebars.add(sidebar);
        sidebar.addEventListener('click', jumpToHeading, true);
      }
    }
    if (expanded) {
      connectToc();
    } else {
      rememberBranches();
      tocObserver.disconnect();
      observedPreview = null;
      observedContent = null;
      cancelAnimationFrame(tocFrame);
    }
  }

  function jumpToHeading(event) {
    var link = event.target.closest('a.md-toc-link');
    if (!link || !link.hash) {
      return;
    }
    var id;
    try {
      id = decodeURIComponent(link.hash.slice(1));
    } catch (_) {
      return;
    }
    var heading = document.getElementById(id);
    if (heading && heading.closest('.crossnote[data-for="preview"]')) {
      event.preventDefault();
      event.stopPropagation();
      // scroll-margin-top accounts for a wrapped toolbar on narrow windows.
      if (window.mpePreviewLayout) {
        window.mpePreviewLayout.prepareTarget(heading);
      }
      heading.scrollIntoView({ block: 'start' });
    }
  }

  toc.addEventListener('click', function () {
    var control = nativeTocButton();
    if (control) {
      control.click();
    }
  });

  var toolbarResize = new ResizeObserver(function (entries) {
    var entry = entries[0];
    var height = entry.borderBoxSize && entry.borderBoxSize[0];
    var value = (height ? height.blockSize : toolbar.offsetHeight) + 'px';
    var rootStyle = document.documentElement.style;
    if (rootStyle.getPropertyValue('--mpe-reading-toolbar-height') !== value) {
      rootStyle.setProperty('--mpe-reading-toolbar-height', value);
    }
  });
  toolbarResize.observe(toolbar);

  function mount() {
    // Crossnote mounts a concurrent React root on document.body. In a webview
    // its first commit can happen after this deferred script and remove any
    // children inserted early. Wait for the preview, and reattach after a
    // root replacement without observing the Markdown's entire subtree.
    var preview = document.querySelector('.crossnote[data-for="preview"]');
    if (preview) {
      if (previewTarget !== preview) {
        previewTarget = preview;
        apply();
      }
      if (toolbar.parentNode !== document.body) {
        document.body.prepend(toolbar);
      }
      if (!document.body.classList.contains('mpe-has-reading-controls')) {
        document.body.classList.add('mpe-has-reading-controls');
      }
      syncToc();
    }
  }
  var mountObserver = new MutationObserver(mount);
  mountObserver.observe(document.body, {
    childList: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  mount();

  function scheduleApply() {
    if (!applyFrame) {
      applyFrame = requestAnimationFrame(apply);
    }
  }

  function apply() {
    cancelAnimationFrame(applyFrame);
    applyFrame = 0;
    if (previewTarget) {
      // Literal values on the preview avoid invalidating inherited custom
      // properties on every descendant. No geometry reads between writes.
      var ratio = preferences.width / 100;
      var sidebar = document.body.classList.contains('show-sidebar-toc');
      var geometry = [preferences.width, preferences.fontSize, sidebar].join(
        ':',
      );
      var layout = window.mpePreviewLayout;
      if (geometry !== appliedGeometry && layout) {
        layout.beforeChange();
      }
      var available = '(100% - var(--sidebar-toc-width, 280px))';
      styleIfChanged(
        previewRule,
        'width',
        sidebar
          ? 'calc(' + available + ' * ' + ratio + ')'
          : preferences.width + '%',
      );
      styleIfChanged(
        previewRule,
        'margin-left',
        sidebar ? 'calc(' + available + ' * ' + (1 - ratio) / 2 + ')' : 'auto',
      );
      styleIfChanged(previewRule, 'margin-right', sidebar ? '0px' : 'auto');
      styleIfChanged(previewRule, 'font-size', preferences.fontSize + 'px');
      if (geometry !== appliedGeometry && layout) {
        layout.afterChange();
      }
      appliedGeometry = geometry;
    }
    valueIfChanged(slider, preferences.width);
    var valueText = preferences.width + '%';
    if (slider.getAttribute('aria-valuetext') !== valueText) {
      slider.setAttribute('aria-valuetext', valueText);
    }
    if (!draftInputs.has(widthInput)) {
      valueIfChanged(widthInput, preferences.width);
    }
    if (!draftInputs.has(fontInput)) {
      valueIfChanged(fontInput, preferences.fontSize);
    }
    decrease.disabled = preferences.fontSize <= 8;
    increase.disabled = preferences.fontSize >= 48;
  }

  function save() {
    apply();
    clearTimeout(saveTimer);
    if (api && Object.keys(pendingChanges).length) {
      api.postMessage({
        command: 'setPreviewReadingPreferences',
        args: [pendingChanges],
      });
      pendingChanges = {};
    }
  }

  function change(key, value, commit) {
    if (Number.isFinite(value)) {
      var min = key === 'width' ? 20 : 8;
      var max = key === 'width' ? 100 : 48;
      var next = Math.min(max, Math.max(min, Math.round(value)));
      if (preferences[key] !== next) {
        preferences[key] = next;
        pendingChanges[key] = next;
      }
      scheduleApply();
      clearTimeout(saveTimer);
      if (commit) {
        save();
      } else {
        saveTimer = setTimeout(save, 250);
      }
    }
  }

  slider.addEventListener('input', function () {
    change('width', Number(slider.value), false);
  });
  slider.addEventListener('change', save);

  function connectNumberInput(input, key) {
    // Commit on Enter/blur so intermediate values (e.g. the 7 in 75) do not
    // get clamped before the user has finished typing.
    function commit() {
      draftInputs.delete(input);
      if (input.value.trim()) {
        change(key, Number(input.value), true);
      }
      apply();
    }
    input.addEventListener('change', commit);
    input.addEventListener('input', function () {
      draftInputs.add(input);
    });
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      } else if (event.key === 'Escape') {
        draftInputs.delete(input);
        apply();
        input.blur();
      }
    });
    input.addEventListener('blur', commit);
  }
  connectNumberInput(widthInput, 'width');
  connectNumberInput(fontInput, 'fontSize');
  decrease.addEventListener('click', function () {
    change('fontSize', preferences.fontSize - 1, true);
  });
  increase.addEventListener('click', function () {
    change('fontSize', preferences.fontSize + 1, true);
  });
  reset.addEventListener('click', function () {
    change('width', 100, false);
    change('fontSize', 16, true);
  });

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (
      data &&
      data.command === 'updateReadingPreferences' &&
      data.preferences
    ) {
      // A delayed save from another preview must not interrupt a local drag.
      ['width', 'fontSize'].forEach(function (key) {
        if (
          !(key in pendingChanges) &&
          Number.isFinite(data.preferences[key])
        ) {
          var min = key === 'width' ? 20 : 8;
          var max = key === 'width' ? 100 : 48;
          preferences[key] = Math.min(
            max,
            Math.max(min, data.preferences[key]),
          );
        }
      });
      apply();
    }
  });
  window.addEventListener('pagehide', save);
  apply();
})();
