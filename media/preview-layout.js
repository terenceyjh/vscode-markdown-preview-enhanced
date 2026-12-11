(function () {
  'use strict';

  if (
    document.body.hasAttribute('data-presentation-mode') ||
    !CSS.supports('content-visibility', 'auto') ||
    !('oncontentvisibilityautostatechange' in document.documentElement) ||
    !window.mpePreviewLayoutAdapter
  ) {
    return;
  }

  // Keep the renderer's DOM, direct-child selectors, counters and source
  // markers intact. Only independent paragraphs and code blocks participate;
  // tables, lists, headings and arbitrary HTML retain their original layout.
  var preview;
  var blocks = [];
  var sourceNodes = [];
  var records = new WeakMap();
  var warm = new Set();
  var mapCache;
  var idle;
  var settleTimer;
  var anchorFrame;
  var anchor;
  var generation = 0;
  var navigationFrame;
  var navigationStyle;
  var contentObserver = new MutationObserver(connect);
  var resizeObserver = new ResizeObserver(function () {
    mapCache = null;
  });

  function recordFor(node) {
    var element = node && (node.nodeType === 1 ? node : node.parentElement);
    while (element && element.parentElement !== preview) {
      element = element.parentElement;
    }
    return element && records.get(element);
  }

  function connect() {
    var next = document.querySelector('.crossnote[data-for="preview"]');
    if (!next) {
      return;
    }
    if (next !== preview) {
      contentObserver.disconnect();
      resizeObserver.disconnect();
      preview = next;
      contentObserver.observe(preview, { childList: true });
      resizeObserver.observe(preview);
    }
    var children = Array.from(preview.children);
    sourceNodes = Array.from(
      preview.querySelectorAll('[data-source-line]'),
    ).filter(function (node) {
      return /^(P|H[1-6]|OL|UL|PRE|BLOCKQUOTE|HR|TABLE|FIGURE|DIV)$/.test(
        node.tagName,
      );
    });
    var candidates = children.filter(function (node) {
      return (
        node.matches('p, pre') &&
        (records.has(node) || !node.hasAttribute('style'))
      );
    });
    if (candidates.length < 80) {
      cancelWork();
      clearWarm();
      blocks.forEach(function (record) {
        record.node.classList.remove('mpe-layout-block', 'mpe-layout-ready');
        record.node.style.removeProperty('contain-intrinsic-size');
        if (!record.node.style.length) {
          record.node.removeAttribute('style');
        }
      });
      blocks = [];
      records = new WeakMap();
      mapCache = null;
      return;
    }
    blocks = candidates.map(function (node) {
      var record = records.get(node);
      if (!record) {
        record = { node: node, skipped: true };
        records.set(node, record);
        node.classList.add('mpe-layout-block');
        node.addEventListener(
          'contentvisibilityautostatechange',
          function (event) {
            record.skipped = event.skipped;
            mapCache = null;
          },
        );
      }
      return record;
    });
    warm.forEach(function (record) {
      if (!record.node.isConnected) {
        warm.delete(record);
      }
    });
    mapCache = null;
  }

  function cancelWork() {
    generation++;
    clearTimeout(settleTimer);
    if (idle) {
      if (window.cancelIdleCallback) {
        cancelIdleCallback(idle);
      } else {
        clearTimeout(idle);
      }
      idle = 0;
    }
  }

  function clearWarm() {
    warm.forEach(function (record) {
      record.node.classList.remove('mpe-layout-ready');
    });
    warm.clear();
  }

  function prepare(node) {
    var record = recordFor(node);
    if (record) {
      record.node.classList.add('mpe-layout-ready');
      record.skipped = false;
      warm.add(record);
      mapCache = null;
    }
  }

  function prepareTarget(node, extend) {
    if (!preview || !preview.contains(node)) {
      return;
    }
    cancelWork();
    if (!extend) {
      clearWarm();
    }
    var record = recordFor(node);
    var index = record
      ? blocks.indexOf(record)
      : blocks.findIndex(function (candidate) {
          return (
            node.compareDocumentPosition(candidate.node) &
            Node.DOCUMENT_POSITION_FOLLOWING
          );
        });
    if (index < 0) {
      index = blocks.length - 1;
    }
    // Prime the destination's viewport and Chromium's auto-visibility buffer
    // before navigation computes its offset, rather than correcting a jump
    // after newly revealed placeholders above it change height.
    blocks
      .slice(Math.max(0, index - 24), index + 25)
      .forEach(function (candidate) {
        prepare(candidate.node);
      });
  }

  function captureAnchor() {
    if (!blocks.length || window.scrollY < 2) {
      return null;
    }
    var toolbar = document.querySelector('.mpe-reading-controls');
    var y = (toolbar ? toolbar.getBoundingClientRect().bottom : 0) + 32;
    var box = preview.getBoundingClientRect();
    var x = box.left + box.width / 2;
    var range;
    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(x, y);
    } else if (document.caretPositionFromPoint) {
      var caret = document.caretPositionFromPoint(x, y);
      if (caret) {
        range = document.createRange();
        range.setStart(caret.offsetNode, caret.offset);
        range.collapse(true);
      }
    }
    if (!range || !preview.contains(range.startContainer)) {
      return null;
    }
    return {
      range: range,
      top: range.getBoundingClientRect().top,
      scroll: window.scrollY,
    };
  }

  function correctAnchor() {
    anchorFrame = 0;
    if (anchor && anchor.range.startContainer.isConnected) {
      // Do not undo a wheel/keyboard/host navigation that arrived meanwhile.
      if (Math.abs(window.scrollY - anchor.scroll) < 2) {
        var delta = anchor.range.getBoundingClientRect().top - anchor.top;
        if (Math.abs(delta) > 1) {
          window.scrollBy(0, delta);
        }
      }
    }
    anchor = null;
  }

  function prewarm() {
    var version = generation;
    var candidates = blocks.filter(function (record) {
      return !record.skipped;
    });
    var last = candidates[candidates.length - 1];
    var index = blocks.indexOf(last) + 1;
    var remaining = 2;
    function step(deadline) {
      idle = 0;
      if (version !== generation || remaining-- <= 0 || !blocks[index]) {
        return;
      }
      if (!deadline || deadline.timeRemaining() > 4) {
        var record = blocks[index++];
        prepare(record.node);
        // One natural block per idle slice; never prelayout the whole article.
        var height = record.node.getBoundingClientRect().height;
        record.node.style.containIntrinsicSize = 'auto ' + height + 'px';
      }
      idle = window.requestIdleCallback
        ? requestIdleCallback(step)
        : setTimeout(step, 32);
    }
    idle = window.requestIdleCallback
      ? requestIdleCallback(step)
      : setTimeout(step, 32);
  }

  function beforeChange() {
    cancelWork();
    cancelAnimationFrame(anchorFrame);
    anchor = captureAnchor();
    clearWarm();
    mapCache = null;
  }

  function afterChange() {
    mapCache = null;
    anchorFrame = requestAnimationFrame(correctAnchor);
    settleTimer = setTimeout(prewarm, 180);
  }

  function lineMap(target, total) {
    if (target !== preview || !blocks.length || !total) {
      return null;
    }
    if (mapCache && mapCache.length === total + 1) {
      return mapCache;
    }
    // Read only top-level boxes, including intrinsic placeholders. Reading
    // every descendant offsetTop here would force all skipped content open.
    var origin = preview.getBoundingClientRect().top;
    var positions = [{ line: 0, top: 0 }];
    sourceNodes.forEach(function (node) {
      var record = recordFor(node);
      if (
        record &&
        node !== record.node &&
        record.skipped &&
        !warm.has(record)
      ) {
        return;
      }
      var line = Number(node.getAttribute('data-source-line')) - 1;
      if (line > positions[positions.length - 1].line && line < total) {
        positions.push({
          line: line,
          top: node.getBoundingClientRect().top - origin,
        });
      }
    });
    positions.push({ line: total, top: preview.scrollHeight });
    var result = new Array(total + 1);
    for (var index = 1; index < positions.length; index++) {
      var start = positions[index - 1];
      var end = positions[index];
      for (var line = start.line; line <= end.line; line++) {
        result[line] =
          start.top +
          ((end.top - start.top) * (line - start.line)) /
            (end.line - start.line);
      }
    }
    mapCache = result;
    return result;
  }

  function prepareLine(target, line, extend) {
    if (target !== preview || !blocks.length) {
      return;
    }
    cancelWork();
    if (!extend) {
      clearWarm();
    }
    var selected;
    var nodes = preview.querySelectorAll('[data-source-line]');
    nodes.forEach(function (node) {
      var source = Number(node.getAttribute('data-source-line')) - 1;
      if (source <= line && (!selected || source >= selected.line)) {
        selected = { node: node, line: source };
      }
    });
    if (selected) {
      prepareTarget(selected.node, extend);
    }
    mapCache = null;
  }

  function scrollTo(target, position) {
    if (target !== preview || !blocks.length) {
      return false;
    }
    // Crossnote's animated source scroll visits many intermediate regions.
    // Their intrinsic placeholders can move the native scroll anchor back
    // toward the departure point. Jump to the prepared destination directly.
    var style = document.documentElement.style;
    if (!navigationStyle) {
      navigationStyle = {
        anchor: style.overflowAnchor,
        behavior: style.scrollBehavior,
      };
    }
    cancelAnimationFrame(navigationFrame);
    style.overflowAnchor = 'none';
    style.scrollBehavior = 'auto';
    window.scrollTo(0, position);
    navigationFrame = requestAnimationFrame(function () {
      navigationFrame = requestAnimationFrame(function () {
        style.overflowAnchor = navigationStyle.anchor;
        style.scrollBehavior = navigationStyle.behavior;
        navigationStyle = null;
      });
    });
    return true;
  }

  window.mpePreviewLayout = {
    beforeChange: beforeChange,
    afterChange: afterChange,
    lineMap: lineMap,
    prepareLine: prepareLine,
    prepareTarget: prepareTarget,
    scrollTo: scrollTo,
    isDeferred: function (node) {
      var record = recordFor(node);
      return !!record && record.skipped && !warm.has(record);
    },
  };
  new MutationObserver(connect).observe(document.body, { childList: true });
  window.addEventListener('resize', function () {
    beforeChange();
    afterChange();
  });
  window.addEventListener('pagehide', cancelWork);
  connect();
})();
