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
  toolbar.append(widthGroup, fontGroup, reset);
  function mount() {
    // Crossnote mounts a concurrent React root on document.body. In a webview
    // its first commit can happen after this deferred script and remove any
    // children inserted early. Wait for the preview, and reattach after a
    // root replacement without observing the Markdown's entire subtree.
    if (document.querySelector('.crossnote[data-for="preview"]')) {
      if (toolbar.parentNode !== document.body) {
        document.body.prepend(toolbar);
      }
      document.body.classList.add('mpe-has-reading-controls');
    }
  }
  var mountObserver = new MutationObserver(mount);
  mountObserver.observe(document.body, { childList: true });
  mount();

  function apply(preserveDraft) {
    document.documentElement.style.setProperty(
      '--mpe-reading-ratio',
      String(preferences.width / 100),
    );
    document.documentElement.style.setProperty(
      '--mpe-reading-font-size',
      preferences.fontSize + 'px',
    );
    slider.value = String(preferences.width);
    slider.setAttribute('aria-valuetext', preferences.width + '%');
    if (!preserveDraft || !draftInputs.has(widthInput)) {
      widthInput.value = String(preferences.width);
    }
    if (!preserveDraft || !draftInputs.has(fontInput)) {
      fontInput.value = String(preferences.fontSize);
    }
    decrease.disabled = preferences.fontSize <= 8;
    increase.disabled = preferences.fontSize >= 48;
  }

  function save() {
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
      preferences[key] = Math.min(max, Math.max(min, Math.round(value)));
      pendingChanges[key] = preferences[key];
      apply();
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
      apply(true);
    }
  });
  window.addEventListener('pagehide', save);
  apply();
})();
