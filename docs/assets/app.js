(function () {
  var root = document.documentElement;
  var embedded = root.classList.contains('is-embedded');
  var overlaySidebar = function () { return root.classList.contains('layout-phone') || root.classList.contains('layout-split'); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  var content = document.getElementById('view-content');

  // ----- theme -----
  document.getElementById('theme-toggle').addEventListener('click', function () {
    var next = root.classList.contains('theme-dark') ? 'light' : 'dark';
    root.classList.remove('theme-dark', 'theme-light');
    root.classList.add('theme-' + next);
    store.set('theme', next);
    var frame = document.getElementById('companion-frame');
    try {
      var fr = frame.contentDocument.documentElement;
      fr.classList.remove('theme-dark', 'theme-light');
      fr.classList.add('theme-' + next);
    } catch (e) {}
  });

  // ----- sidebar -----
  var closeSidebar = function () { root.classList.remove('sidebar-open'); };
  document.getElementById('sidebar-toggle').addEventListener('click', function () {
    if (overlaySidebar()) { root.classList.toggle('sidebar-open'); return; }
    var collapsed = root.classList.toggle('sidebar-collapsed');
    store.set('sidebar', collapsed ? 'closed' : 'open');
    window.dispatchEvent(new Event('resize'));
  });
  document.getElementById('scrim').addEventListener('click', closeSidebar);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSidebar(); });

  // Keep folder open/closed state while moving between pages.
  document.querySelectorAll('.nav-folder').forEach(function (d) {
    var key = 'folder:' + d.dataset.path;
    try {
      var saved = sessionStorage.getItem(key);
      if (saved === 'open') d.open = true;
      if (saved === 'closed' && !d.querySelector('.is-active')) d.open = false;
    } catch (e) {}
    d.addEventListener('toggle', function () {
      try { sessionStorage.setItem(key, d.open ? 'open' : 'closed'); } catch (e) {}
    });
  });
  var active = document.querySelector('.nav-file-title.is-active');
  if (active) active.scrollIntoView({ block: 'nearest' });

  // ----- search -----
  var input = document.getElementById('search');
  var results = document.getElementById('search-results');
  var tree = document.getElementById('file-tree');
  var index = window.SEARCH_INDEX || [];
  var escapeHtml = function (s) {
    return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  };
  var escapeRe = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var norm = function (s) { return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase(); };

  function runSearch() {
    var q = input.value.trim();
    if (q.length < 2) { results.hidden = true; tree.hidden = false; return; }
    var terms = norm(q).split(/\s+/).filter(Boolean);
    var hits = [];
    index.forEach(function (doc) {
      var hay = norm(doc.t + ' ' + doc.x);
      if (!terms.every(function (t) { return hay.indexOf(t) !== -1; })) return;
      var titleHit = terms.every(function (t) { return norm(doc.t).indexOf(t) !== -1; });
      var text = doc.x;
      var pos = norm(text).indexOf(terms[0]);
      var snippet = '';
      if (pos !== -1) {
        var start = Math.max(0, pos - 50);
        snippet = (start ? '…' : '') + text.slice(start, pos + 90) + (pos + 90 < text.length ? '…' : '');
      }
      var count = 0;
      terms.forEach(function (t) { count += hay.split(t).length - 1; });
      hits.push({ doc: doc, snippet: snippet, score: (titleHit ? 1000 : 0) + count });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    var mark = new RegExp('(' + terms.map(escapeRe).join('|') + ')', 'gi');
    results.innerHTML = hits.length ? hits.slice(0, 40).map(function (h) {
      return '<a class="search-result" href="' + h.doc.u + '"><span class="search-result-title">'
        + escapeHtml(h.doc.t).replace(mark, '<mark>$1</mark>') + '</span>'
        + (h.snippet ? '<span class="search-result-snippet">' + escapeHtml(h.snippet).replace(mark, '<mark>$1</mark>') + '</span>' : '')
        + '</a>';
    }).join('') : '<div class="search-empty">No matches.</div>';
    results.hidden = false;
    tree.hidden = true;
  }
  input.addEventListener('input', runSearch);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { input.value = ''; runSearch(); input.blur(); }
    if (e.key === 'Enter') { var first = results.querySelector('a'); if (first) location.href = first.href; }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'o')) {
      e.preventDefault();
      if (overlaySidebar()) root.classList.add('sidebar-open');
      input.focus();
    }
  });

  // ----- lightbox (single-pane layouts) -----
  var lightbox = document.getElementById('lightbox');
  var lightImg = lightbox.querySelector('img');
  function lightboxOpen(src, alt) {
    lightImg.src = src;
    lightImg.alt = alt || '';
    lightbox.hidden = false;
  }
  lightbox.addEventListener('click', function () { lightbox.hidden = true; lightImg.removeAttribute('src'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') lightbox.hidden = true; });

  // ----- open-book view: side pane right of the fold -----
  var companion = document.getElementById('companion');
  var frame = document.getElementById('companion-frame');
  var cardView = document.getElementById('companion-card');
  var cardImg = cardView.querySelector('img');
  var cardCount = document.getElementById('companion-card-count');
  var empty = document.getElementById('companion-empty');
  var title = document.getElementById('companion-title');
  var promote = document.getElementById('companion-promote');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.markdown-preview-sizer .embed-image[src$=".jpg"]'));
  var cardIndex = -1;
  var isSplit = function () { return root.classList.contains('layout-split'); };
  var sess = {
    get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  };

  function show(which) {
    frame.hidden = which !== 'page';
    cardView.hidden = which !== 'card';
    empty.hidden = which !== 'empty';
    promote.hidden = which !== 'page';
  }
  function openPage(href) {
    var url = new URL(href, location.href);
    if (frame.dataset.url !== url.href) {
      frame.dataset.url = url.href;
      frame.src = url.href;
    }
    show('page');
    sess.set('companion', 'page:' + url.pathname.split('/').pop() + url.hash);
  }
  function selectCard(i) {
    cards.forEach(function (c) { c.classList.remove('is-selected'); });
    if (i < 0 || i >= cards.length) return;
    cardIndex = i;
    cards[i].classList.add('is-selected');
  }
  function openCard(src, alt) {
    var i = -1;
    cards.forEach(function (c, n) { if (i === -1 && c.getAttribute('src') === src) i = n; });
    cardImg.src = src;
    cardImg.alt = alt || '';
    selectCard(i);
    cardCount.textContent = i >= 0 ? (i + 1) + ' of ' + cards.length : '';
    cardView.querySelector('.companion-card-nav').style.visibility = i >= 0 && cards.length > 1 ? '' : 'hidden';
    title.textContent = (alt || src.split('/').pop()).replace(/\.(jpg|png|svg)$/i, '');
    show('card');
    sess.set('companion', 'card:' + src);
  }
  function openEmpty() {
    title.textContent = cards.length ? 'Cards' : 'Side pane';
    if (cards.length) {
      empty.querySelector('p').innerHTML = '<strong>Tap any card</strong> on the left to see it large here. Use the arrows to step through every card on the page.';
    }
    show('empty');
  }
  frame.addEventListener('load', function () {
    try {
      var doc = frame.contentDocument;
      title.textContent = doc.title.replace(/ · The Hobbit · Draft Guide$/, '');
      promote.href = frame.contentWindow.location.href;
      frame.dataset.url = frame.contentWindow.location.href;
      sess.set('companion', 'page:' + frame.contentWindow.location.pathname.split('/').pop());
    } catch (e) {}
  });
  cardView.querySelector('.companion-card-nav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-step]');
    if (!b || !cards.length) return;
    var i = (cardIndex + Number(b.dataset.step) + cards.length) % cards.length;
    openCard(cards[i].getAttribute('src'), cards[i].alt);
    cards[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  document.getElementById('companion-close').addEventListener('click', function () {
    store.set('split', 'off');
    relayout();
  });
  document.getElementById('split-toggle').addEventListener('click', function () {
    store.set('split', isSplit() ? 'off' : 'on');
    relayout();
  });
  function fillCompanion() {
    if (!isSplit() || companion.dataset.ready) return;
    companion.dataset.ready = '1';
    var preset = root.dataset.companion;
    var last = sess.get('companion') || '';
    if (preset && preset !== 'cards') return openPage(preset);
    if (preset === 'cards') return openEmpty();
    if (last.indexOf('page:') === 0 && last.slice(5).split('#')[0] !== location.pathname.split('/').pop()) return openPage(last.slice(5));
    openEmpty();
  }

  // Cards: side pane in the open-book view, a lightbox otherwise.
  window.openLightbox = function (src, alt) {
    if (isSplit()) openCard(src, alt); else lightboxOpen(src, alt);
  };
  document.addEventListener('click', function (e) {
    var img = e.target.closest && e.target.closest('.markdown-rendered .embed-image');
    if (img && !img.closest('a')) { window.openLightbox(img.getAttribute('src'), img.alt); return; }
    if (embedded || !isSplit()) return;
    var a = e.target.closest && e.target.closest('#view-content a.internal-link, #companion-empty a.internal-link');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#') return;
    e.preventDefault();
    openPage(href);
  });

  // ----- keep your place when the screen changes size (folding, rotating) -----
  var anchor = null;
  function remember() {
    var sizer = content.querySelector('.markdown-preview-sizer');
    if (!sizer) return;
    var top = content.getBoundingClientRect().top;
    var kids = sizer.children;
    for (var i = 0; i < kids.length; i++) {
      var r = kids[i].getBoundingClientRect();
      if (r.bottom > top + 4) { anchor = { el: kids[i], offset: r.top - top }; return; }
    }
  }
  function restore() {
    if (!anchor || !anchor.el.isConnected) return;
    var top = content.getBoundingClientRect().top;
    content.scrollTop += anchor.el.getBoundingClientRect().top - top - Math.min(anchor.offset, 0);
  }
  var ticking = false;
  content.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { remember(); ticking = false; });
  }, { passive: true });

  function relayout() {
    remember();
    var wasSplit = isSplit();
    window.__layout();
    if (!overlaySidebar()) closeSidebar();
    if (isSplit()) { fillCompanion(); if (!cardView.hidden) selectCard(cardIndex); }
    else selectCard(-1);
    if (wasSplit !== isSplit()) window.dispatchEvent(new Event('layoutchange'));
    requestAnimationFrame(restore);
  }
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    relayout();
  });
  window.matchMedia('(pointer: coarse)').addEventListener && window.matchMedia('(pointer: coarse)').addEventListener('change', relayout);
  fillCompanion();

  // ----- checkboxes (saved in this browser only) -----
  var sizerEl = document.querySelector('.markdown-preview-sizer[data-page]');
  if (sizerEl) {
    var boxes = sizerEl.querySelectorAll('.task-list-item-checkbox');
    var storeKey = 'tasks:' + sizerEl.dataset.page;
    var state = {};
    try { state = JSON.parse(store.get(storeKey) || '{}'); } catch (e) {}
    boxes.forEach(function (box, i) {
      if (i in state) box.checked = state[i];
      box.addEventListener('change', function () {
        state[i] = box.checked;
        store.set(storeKey, JSON.stringify(state));
      });
    });
  }

  // ----- offline -----
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!embedded && secure && 'serviceWorker' in navigator && 'caches' in window) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
    var btn = document.getElementById('offline-save');
    var status = document.getElementById('offline-status');
    var say = function (t) { status.textContent = t; status.hidden = !t; };
    var load = function (cb) {
      if (window.OFFLINE) return cb();
      var s = document.createElement('script');
      s.src = 'assets/offline-list.js';
      s.onload = cb;
      document.head.appendChild(s);
    };
    load(function () {
      if (store.get('offline-version') === window.OFFLINE.version) say('Saved for offline use.');
      btn.textContent = 'Save for offline use (' + window.OFFLINE.mb + ' MB of card images)';
      btn.hidden = false;
    });
    btn.addEventListener('click', function () {
      load(function () {
        var urls = window.OFFLINE.urls, done = 0, failed = 0;
        btn.disabled = true;
        var art = urls.filter(function (u) { return u.indexOf('art/') === 0; });
        var pages = urls.filter(function (u) { return u.indexOf('art/') !== 0; });
        Promise.all([caches.open('hobbit-art-v1'), caches.open('hobbit-pages-' + window.OFFLINE.version)]).then(function (c) {
          var queue = pages.map(function (u) { return [c[1], u]; }).concat(art.map(function (u) { return [c[0], u]; }));
          var next = function () {
            var job = queue.shift();
            if (!job) return Promise.resolve();
            return job[0].match(job[1]).then(function (hit) {
              return hit || job[0].add(job[1]);
            }).catch(function () { failed++; }).then(function () {
              done++;
              if (done % 5 === 0 || done === urls.length) say('Saving… ' + Math.round(done / urls.length * 100) + '%');
              return next();
            });
          };
          return Promise.all([next(), next(), next(), next()]);
        }).then(function () {
          btn.disabled = false;
          if (failed) say('Saved, but ' + failed + ' files failed. Try again on Wi-Fi.');
          else { say('Saved. The guide now works with no signal.'); store.set('offline-version', window.OFFLINE.version); }
        });
      });
    });
  }
})();
