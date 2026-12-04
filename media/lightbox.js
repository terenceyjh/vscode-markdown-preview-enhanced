// Image viewer: fit on entry, then zoom and pan without changing the preview.
(function () {
  'use strict';
  var script = document.getElementById('mpe-lightbox-script');
  var labels = JSON.parse((script && script.dataset.labels) || '{}');
  var overlay,
    viewport,
    lightboxImg,
    slider,
    percentage,
    closeButton,
    resetButton;
  var previousFocus, drag;
  var opened = false,
    zoom = 100;
  var panX = 0,
    panY = 0,
    baseWidth = 0,
    baseHeight = 0;

  function element(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function button(className, label, text) {
    var node = element('button', className, text);
    node.type = 'button';
    node.title = label;
    node.setAttribute('aria-label', label);
    return node;
  }
  function render() {
    // Let each edge (and corner) reach the viewport center. This leaves
    // virtual space around the image while keeping its bounds at the center,
    // so even a long drag cannot move the whole image out of sight.
    var maxX = (baseWidth * zoom) / 200;
    var maxY = (baseHeight * zoom) / 200;
    panX = Math.min(maxX, Math.max(-maxX, panX));
    panY = Math.min(maxY, Math.max(-maxY, panY));
    lightboxImg.style.transform =
      'translate(-50%, -50%) translate(' +
      panX +
      'px, ' +
      panY +
      'px) scale(' +
      zoom / 100 +
      ')';
    slider.value = String(zoom);
    slider.setAttribute('aria-valuetext', zoom + '%');
    percentage.textContent = zoom + '%';
  }
  function fit() {
    if (!opened || !lightboxImg.naturalWidth || !lightboxImg.naturalHeight)
      return;
    // Preserve the old initial view: never upscale, at most 95% of the window.
    var factor = Math.min(
      1,
      (viewport.clientWidth * 0.95) / lightboxImg.naturalWidth,
      (viewport.clientHeight * 0.95) / lightboxImg.naturalHeight,
    );
    baseWidth = lightboxImg.naturalWidth * factor;
    baseHeight = lightboxImg.naturalHeight * factor;
    lightboxImg.style.width = baseWidth + 'px';
    lightboxImg.style.height = baseHeight + 'px';
    lightboxImg.style.visibility = 'visible';
    render();
  }
  function setZoom(value, clientX, clientY) {
    if (!baseWidth || !Number.isFinite(value)) return;
    var next = Math.min(800, Math.max(100, Math.round(value)));
    var rect = viewport.getBoundingClientRect();
    var anchorX =
      clientX === undefined ? 0 : clientX - rect.left - rect.width / 2;
    var anchorY =
      clientY === undefined ? 0 : clientY - rect.top - rect.height / 2;
    var ratio = next / zoom;
    // Keep the image point beneath the mouse fixed during Ctrl+wheel zoom.
    panX = anchorX - (anchorX - panX) * ratio;
    panY = anchorY - (anchorY - panY) * ratio;
    zoom = next;
    render();
  }
  function stopDrag() {
    var pointerId = drag && drag.pointerId;
    drag = null;
    viewport.classList.remove('mpe-lightbox-dragging');
    if (
      pointerId !== undefined &&
      pointerId !== null &&
      viewport.hasPointerCapture(pointerId)
    )
      viewport.releasePointerCapture(pointerId);
  }
  function createOverlay() {
    overlay = element('div', 'mpe-lightbox-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', labels.viewer || 'Image viewer');
    viewport = element('div', 'mpe-lightbox-viewport');
    lightboxImg = element('img', 'mpe-lightbox-image');
    lightboxImg.draggable = false;
    lightboxImg.addEventListener('load', fit);
    viewport.appendChild(lightboxImg);
    closeButton = button(
      'mpe-lightbox-close',
      labels.close || 'Close image viewer',
      '\u00d7',
    );
    closeButton.addEventListener('click', close);
    var toolbar = element('div', 'mpe-lightbox-toolbar');
    var zoomLabel = element('label', '', labels.zoom || 'Image zoom');
    zoomLabel.htmlFor = 'mpe-lightbox-zoom';
    slider = element('input', 'mpe-lightbox-zoom');
    slider.id = 'mpe-lightbox-zoom';
    slider.type = 'range';
    slider.min = '100';
    slider.max = '800';
    slider.step = '1';
    slider.setAttribute('aria-label', labels.zoom || 'Image zoom');
    slider.addEventListener('input', function () {
      setZoom(Number(slider.value));
    });
    percentage = element('output', 'mpe-lightbox-percentage', '100%');
    percentage.setAttribute('for', slider.id);
    resetButton = button(
      'mpe-lightbox-reset',
      labels.reset || 'Fit image to window',
      '\u21ba',
    );
    resetButton.addEventListener('click', function () {
      zoom = 100;
      panX = panY = 0;
      fit();
    });
    toolbar.append(zoomLabel, slider, percentage, resetButton);
    var help = element(
      'div',
      'mpe-lightbox-help',
      labels.help || 'Drag to pan. Ctrl+wheel to zoom.',
    );
    overlay.append(viewport, help, toolbar, closeButton);
    // Created on demand, after Crossnote's React root has mounted.
    document.body.appendChild(overlay);
    ['click', 'dblclick', 'pointerdown', 'pointerup'].forEach(function (name) {
      overlay.addEventListener(name, function (event) {
        event.stopPropagation();
      });
    });
    viewport.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 || !baseWidth) return;
      event.preventDefault();
      drag = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        panX: panX,
        panY: panY,
      };
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add('mpe-lightbox-dragging');
    });
    viewport.addEventListener('pointermove', function (event) {
      if (drag && drag.pointerId === event.pointerId) {
        panX = drag.panX + event.clientX - drag.x;
        panY = drag.panY + event.clientY - drag.y;
        render();
      }
    });
    viewport.addEventListener('pointerup', stopDrag);
    viewport.addEventListener('pointercancel', stopDrag);
    viewport.addEventListener('lostpointercapture', stopDrag);
  }
  function open(image) {
    previousFocus = document.activeElement;
    if (!overlay) createOverlay();
    else if (!overlay.isConnected) document.body.appendChild(overlay);
    opened = true;
    zoom = 100;
    panX = panY = baseWidth = baseHeight = 0;
    stopDrag();
    lightboxImg.style.visibility = 'hidden';
    lightboxImg.alt = image.alt || '';
    lightboxImg.src = image.currentSrc || image.src;
    overlay.style.display = 'block';
    void overlay.offsetHeight;
    overlay.classList.add('mpe-lightbox-visible');
    render();
    if (lightboxImg.complete) fit();
    closeButton.focus({ preventScroll: true });
  }
  function close() {
    if (!opened) return;
    opened = false;
    stopDrag();
    overlay.classList.remove('mpe-lightbox-visible');
    if (previousFocus && previousFocus.isConnected)
      previousFocus.focus({ preventScroll: true });
    setTimeout(function () {
      if (!opened) {
        overlay.style.display = 'none';
        lightboxImg.removeAttribute('src');
      }
    }, 200);
  }
  document.addEventListener(
    'click',
    function (event) {
      var img = event.target;
      if (
        img &&
        img.tagName === 'IMG' &&
        !img.closest('.mpe-lightbox-overlay') &&
        (img.currentSrc || img.src)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        open(img);
      }
    },
    true,
  );
  // Intercept before Crossnote's document-capture listener for preview zoom.
  window.addEventListener(
    'wheel',
    function (event) {
      if (!opened) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.ctrlKey && viewport.contains(event.target)) {
        var delta =
          event.deltaY *
          (event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? viewport.clientHeight
              : 1);
        setZoom(zoom * Math.exp(-delta * 0.002), event.clientX, event.clientY);
      }
    },
    { passive: false, capture: true },
  );
  window.addEventListener(
    'keydown',
    function (event) {
      if (!opened) return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        var controls = [slider, resetButton, closeButton];
        var index = controls.indexOf(document.activeElement);
        event.preventDefault();
        controls[
          (index + (event.shiftKey ? -1 : 1) + controls.length) %
            controls.length
        ].focus();
      }
    },
    true,
  );
  window.addEventListener('resize', fit);
})();
