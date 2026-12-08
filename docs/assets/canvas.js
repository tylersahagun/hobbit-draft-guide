// Renders an Obsidian JSON Canvas: text, image and file cards, groups, labelled arrows.
// Drag to pan, pinch or Ctrl/Cmd + scroll to zoom, double-click to zoom in.
(function () {
  var data = JSON.parse(document.getElementById('canvas-data').textContent);
  var wrapper = document.getElementById('canvas-wrapper');
  var canvas = document.getElementById('canvas');
  var hint = wrapper.querySelector('.canvas-hint');
  if (hint && window.matchMedia('(pointer: coarse)').matches) hint.textContent = 'Drag to move · pinch to zoom · tap a card';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var PRESETS = { '1': 'red', '2': 'orange', '3': 'yellow', '4': 'green', '5': 'cyan', '6': 'purple' };
  var MIN_Z = 0.05, MAX_Z = 2.5;
  var z = 1, tx = 0, ty = 0;

  function colorVar(c) {
    if (!c) return null;
    if (PRESETS[c]) return 'var(--c-' + PRESETS[c] + ')';
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
    if (m) return parseInt(m[1], 16) + ', ' + parseInt(m[2], 16) + ', ' + parseInt(m[3], 16);
    return null;
  }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function place(e, n) {
    e.style.left = n.x + 'px'; e.style.top = n.y + 'px';
    e.style.width = n.width + 'px'; e.style.height = n.height + 'px';
  }

  // ----- nodes -----
  var byId = {};
  var groups = data.nodes.filter(function (n) { return n.type === 'group'; });
  var others = data.nodes.filter(function (n) { return n.type !== 'group'; });
  // Larger groups first so nested groups sit on top.
  groups.sort(function (a, b) { return b.width * b.height - a.width * a.height; });
  groups.forEach(function (n) {
    byId[n.id] = n;
    var g = el('div', 'canvas-group');
    place(g, n);
    var cv = colorVar(n.color); if (cv) g.style.setProperty('--canvas-color', cv);
    if (n.label) { var l = el('div', 'canvas-group-label'); l.textContent = n.label; g.appendChild(l); }
    canvas.appendChild(g);
  });

  var svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'canvas-edges');
  canvas.appendChild(svg);
  var labelLayer = el('div');
  canvas.appendChild(labelLayer);

  others.forEach(function (n) {
    byId[n.id] = n;
    var node = el('div', 'canvas-node');
    place(node, n);
    var cv = colorVar(n.color);
    if (cv) { node.style.setProperty('--canvas-color', cv); node.classList.add('is-themed'); }
    var content = el('div', 'canvas-node-content markdown-rendered');
    if (n.type === 'text') {
      node.classList.add('is-text');
      content.innerHTML = n.html || '';
    } else if (n.type === 'file' && n.src) {
      node.classList.add('is-image');
      var img = el('img');
      img.src = n.src; img.alt = n.alt || ''; img.decoding = 'async'; img.draggable = false;
      content.appendChild(img);
      node.dataset.src = n.src;
      node.dataset.alt = n.alt || '';
    } else if (n.type === 'file') {
      node.classList.add('is-file');
      content.innerHTML = '<a class="canvas-node-file-title internal-link" href="' + n.href + '"></a>' + (n.html || '');
      content.firstChild.textContent = n.title;
    } else if (n.type === 'link') {
      node.classList.add('is-text');
      var a = el('a', 'external-link'); a.href = n.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = n.url;
      content.appendChild(a);
    }
    node.appendChild(content);
    canvas.appendChild(node);
    if (node.classList.contains('is-text')) fitText(content, n);
  });

  // Text cards keep their Obsidian size. If the words don't fit, tighten the padding,
  // then step the font down until nothing is cut off.
  function fitText(content, n) {
    if (n.width < 260) content.style.padding = '7px 12px';
    var size = 16;
    while (content.scrollHeight > content.clientHeight + 1 && size > 10.5) {
      size -= 0.5;
      content.style.fontSize = size + 'px';
    }
  }

  // ----- edges -----
  var NORMAL = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
  function anchor(n, side) {
    switch (side) {
      case 'top': return [n.x + n.width / 2, n.y];
      case 'bottom': return [n.x + n.width / 2, n.y + n.height];
      case 'left': return [n.x, n.y + n.height / 2];
      default: return [n.x + n.width, n.y + n.height / 2];
    }
  }
  function guessSides(a, b) {
    var dx = (b.x + b.width / 2) - (a.x + a.width / 2), dy = (b.y + b.height / 2) - (a.y + a.height / 2);
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? ['right', 'left'] : ['left', 'right'];
    return dy > 0 ? ['bottom', 'top'] : ['top', 'bottom'];
  }
  var edgeEls = [];
  data.edges.forEach(function (e) {
    var a = byId[e.fromNode], b = byId[e.toNode];
    if (!a || !b) return;
    var g = guessSides(a, b);
    var fs = e.fromSide || g[0], ts = e.toSide || g[1];
    var path = document.createElementNS(SVGNS, 'path');
    var head = document.createElementNS(SVGNS, 'polygon');
    var tail = document.createElementNS(SVGNS, 'polygon');
    var cv = colorVar(e.color);
    var stroke = cv ? 'rgb(' + cv + ')' : 'rgb(var(--canvas-default))';
    if (!cv) stroke = 'var(--tx3)';
    [path, head, tail].forEach(function (p) { p.style.stroke = stroke; svg.appendChild(p); });
    head.style.fill = tail.style.fill = stroke;
    var label = null;
    if (e.label) { label = el('div', 'canvas-edge-label'); label.textContent = e.label; labelLayer.appendChild(label); }
    edgeEls.push({ e: e, a: a, b: b, fs: fs, ts: ts, path: path, head: head, tail: tail, label: label });
  });

  function arrow(poly, tip, dir, len, width) {
    var bx = tip[0] - dir[0] * len, by = tip[1] - dir[1] * len;
    var px = -dir[1] * width / 2, py = dir[0] * width / 2;
    poly.setAttribute('points', [tip[0], tip[1], bx + px, by + py, bx - px, by - py].join(' '));
    poly.style.display = '';
    return [bx, by];
  }
  function drawEdges(mult) {
    var w = 3 * mult, len = 14 * mult, aw = 12 * mult;
    edgeEls.forEach(function (x) {
      var p0 = anchor(x.a, x.fs), p3 = anchor(x.b, x.ts);
      var n0 = NORMAL[x.fs], n3 = NORMAL[x.ts];
      var dist = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      var d = Math.max(30, Math.min(dist * 0.45, 260));
      var s = p0, t = p3;
      if (x.e.toEnd === 'arrow') t = arrow(x.head, p3, [-n3[0], -n3[1]], len, aw); else x.head.style.display = 'none';
      if (x.e.fromEnd === 'arrow') s = arrow(x.tail, p0, [-n0[0], -n0[1]], len, aw); else x.tail.style.display = 'none';
      var c1 = [s[0] + n0[0] * d, s[1] + n0[1] * d], c2 = [t[0] + n3[0] * d, t[1] + n3[1] * d];
      x.path.setAttribute('d', 'M' + s + ' C' + c1 + ' ' + c2 + ' ' + t);
      x.path.style.strokeWidth = w;
      if (x.label) {
        var mx = (s[0] + 3 * c1[0] + 3 * c2[0] + t[0]) / 8, my = (s[1] + 3 * c1[1] + 3 * c2[1] + t[1]) / 8;
        x.label.style.position = 'absolute';
        x.label.style.left = mx + 'px'; x.label.style.top = my + 'px';
      }
    });
  }

  // ----- view -----
  var lastMult = null;
  function apply() {
    canvas.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')';
    var step = 20 * z;
    while (step < 12) step *= 2;
    wrapper.style.backgroundSize = step + 'px ' + step + 'px';
    wrapper.style.backgroundPosition = tx + 'px ' + ty + 'px';
    // Keep lines and labels readable when zoomed far out, as Obsidian does.
    var mult = Math.max(1, Math.min(4, 0.65 / z));
    mult = Math.round(mult * 20) / 20;
    if (mult !== lastMult) {
      lastMult = mult;
      wrapper.style.setProperty('--zoom-mult', mult);
      wrapper.style.setProperty('--label-mult', Math.max(1, Math.min(2.2, 0.45 / z)).toFixed(2));
      drawEdges(mult);
    }
  }
  function bounds() {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    data.nodes.forEach(function (n) {
      minX = Math.min(minX, n.x); minY = Math.min(minY, n.y - (n.type === 'group' && n.label ? 40 : 0));
      maxX = Math.max(maxX, n.x + n.width); maxY = Math.max(maxY, n.y + n.height);
    });
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  function fit() {
    var r = wrapper.getBoundingClientRect(), b = bounds(), pad = r.width < 600 ? 16 : 48;
    z = Math.max(MIN_Z, Math.min(1, (r.width - pad * 2) / b.w, (r.height - pad * 2) / b.h));
    tx = (r.width - b.w * z) / 2 - b.x * z;
    ty = (r.height - b.h * z) / 2 - b.y * z;
    apply();
  }
  function zoomAt(cx, cy, factor) {
    var nz = Math.max(MIN_Z, Math.min(MAX_Z, z * factor));
    tx = cx - (cx - tx) * (nz / z);
    ty = cy - (cy - ty) * (nz / z);
    z = nz;
    apply();
  }
  function local(e) { var r = wrapper.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function hideHint() { if (hint) hint.classList.add('is-hidden'); }

  wrapper.addEventListener('wheel', function (e) {
    e.preventDefault();
    hideHint();
    var k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    if (e.ctrlKey || e.metaKey) {
      var p = local(e);
      zoomAt(p[0], p[1], Math.exp(-e.deltaY * k * 0.01));
    } else {
      tx -= e.deltaX * k; ty -= e.deltaY * k; apply();
    }
  }, { passive: false });

  var pointers = new Map(), start = null, pinch = null, dragged = false;
  wrapper.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.canvas-controls')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) { start = { x: p[0], y: p[1], tx: tx, ty: ty }; dragged = false; }
    if (pointers.size === 2) {
      var v = Array.from(pointers.values());
      pinch = { d: Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) || 1, z: z, cx: (v[0][0] + v[1][0]) / 2, cy: (v[0][1] + v[1][1]) / 2, tx: tx, ty: ty };
      dragged = true;
    }
  });
  wrapper.addEventListener('pointermove', function (e) {
    if (!pointers.has(e.pointerId)) return;
    var p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1 && start) {
      var dx = p[0] - start.x, dy = p[1] - start.y;
      if (!dragged && Math.hypot(dx, dy) > 5) {
        dragged = true; hideHint();
        try { wrapper.setPointerCapture(e.pointerId); } catch (err) {}
        wrapper.classList.add('is-dragging');
      }
      if (dragged) { tx = start.tx + dx; ty = start.ty + dy; apply(); }
    } else if (pointers.size === 2 && pinch) {
      hideHint();
      var v = Array.from(pointers.values());
      var nz = Math.max(MIN_Z, Math.min(MAX_Z, pinch.z * Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) / pinch.d));
      var cx = (v[0][0] + v[1][0]) / 2, cy = (v[0][1] + v[1][1]) / 2;
      var wx = (pinch.cx - pinch.tx) / pinch.z, wy = (pinch.cy - pinch.ty) / pinch.z;
      z = nz; tx = cx - wx * z; ty = cy - wy * z;
      apply();
    }
  });
  function end(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) { start = null; pinch = null; wrapper.classList.remove('is-dragging'); }
    else if (pointers.size === 1) {
      var p = Array.from(pointers.values())[0];
      start = { x: p[0], y: p[1], tx: tx, ty: ty }; pinch = null;
    }
  }
  wrapper.addEventListener('pointerup', end);
  wrapper.addEventListener('pointercancel', end);
  // A drag should never also count as a click on a link or card.
  wrapper.addEventListener('click', function (e) {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
    var node = e.target.closest('.canvas-node.is-image');
    if (node && window.openLightbox) window.openLightbox(node.dataset.src, node.dataset.alt);
  }, true);
  wrapper.addEventListener('dblclick', function (e) {
    if (e.target.closest('a, .canvas-controls, .canvas-node.is-image')) return;
    var p = local(e);
    zoomAt(p[0], p[1], 1.8);
  });
  wrapper.querySelector('.canvas-controls').addEventListener('click', function (e) {
    var b = e.target.closest('[data-zoom]');
    if (!b) return;
    var r = wrapper.getBoundingClientRect();
    if (b.dataset.zoom === 'fit') fit();
    else zoomAt(r.width / 2, r.height / 2, b.dataset.zoom === 'in' ? 1.4 : 1 / 1.4);
  });
  wrapper.addEventListener('keydown', function (e) {
    var r = wrapper.getBoundingClientRect();
    if (e.key === '+' || e.key === '=') zoomAt(r.width / 2, r.height / 2, 1.25);
    else if (e.key === '-') zoomAt(r.width / 2, r.height / 2, 0.8);
    else if (e.key === '0' || (e.shiftKey && e.key === '!')) fit();
    else if (e.key.indexOf('Arrow') === 0) {
      var s = 60;
      if (e.key === 'ArrowLeft') tx += s; if (e.key === 'ArrowRight') tx -= s;
      if (e.key === 'ArrowUp') ty += s; if (e.key === 'ArrowDown') ty -= s;
      apply();
    } else return;
    e.preventDefault();
  });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  // Double-tap to zoom in on touch screens.
  var lastTap = null;
  wrapper.addEventListener('pointerup', function (e) {
    if (e.pointerType !== 'touch' || dragged || pointers.size) return;
    var p = local(e), now = Date.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(p[0] - lastTap.x, p[1] - lastTap.y) < 30
        && !e.target.closest('a, .canvas-controls')) {
      zoomAt(p[0], p[1], 2);
      lastTap = null;
    } else lastTap = { t: now, x: p[0], y: p[1] };
  });

  // When the screen changes size (folding, rotating, opening the side pane) keep the
  // same part of the canvas in view. Before you have moved anything, just refit.
  var moved = false, size = null;
  ['pointerdown', 'wheel', 'keydown'].forEach(function (t) { wrapper.addEventListener(t, function () { moved = true; }, { passive: true }); });
  wrapper.querySelector('.canvas-controls').addEventListener('click', function (e) {
    if (e.target.closest('[data-zoom="fit"]')) moved = false;
  });
  function onResize() {
    var r = wrapper.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (!size || !moved) { size = { w: r.width, h: r.height }; fit(); return; }
    var cx = (size.w / 2 - tx) / z, cy = (size.h / 2 - ty) / z;
    z = Math.max(MIN_Z, Math.min(MAX_Z, z * r.width / size.w));
    tx = r.width / 2 - cx * z; ty = r.height / 2 - cy * z;
    size = { w: r.width, h: r.height };
    apply();
  }
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(wrapper);
  else window.addEventListener('resize', onResize);
  onResize();
  wrapper.focus({ preventScroll: true });
  setTimeout(hideHint, 6000);
})();
