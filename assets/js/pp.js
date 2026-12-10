/* ପାଠପଢ଼ା — shared page enhancements (v2). No tracking, no network calls beyond this site.
   Progress and recent pages are kept only in this browser (localStorage). */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('pp');

  // Site root, worked out from this script's own URL (…/assets/js/pp.js)
  var me = document.currentScript && document.currentScript.src;
  var BASE = me ? me.replace(/assets\/js\/pp\.js.*$/, '') : '/';
  var here = location.href.split('#')[0].split('?')[0];
  var PATH = here.indexOf(BASE) === 0 ? here.slice(BASE.length) : '';   // e.g. class-1/math/numbers.html
  if (PATH === '' || /\/$/.test(PATH)) PATH += 'index.html';

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ── Page index (loaded on demand) ─────────────────────────── */
  var indexWaiters = null;
  function loadIndex(cb) {
    if (window.PP_INDEX) return cb(window.PP_INDEX);
    if (indexWaiters) return indexWaiters.push(cb);
    indexWaiters = [cb];
    var s = document.createElement('script');
    s.src = BASE + 'assets/js/pp-index.js';
    s.onload = function () { var w = indexWaiters; indexWaiters = null; w.forEach(function (f) { f(window.PP_INDEX || []); }); };
    s.onerror = function () { indexWaiters = null; };
    document.head.appendChild(s);
  }
  function rec(x) { return { u: x[0], c: x[1], k: x[2], t: x[3], e: x[4], s: x[5], st: x[6], g: x[7] }; }
  function where(r) {
    return 'Class ' + r.c + (r.st ? ' · ' + r.st : '') + (r.s && r.k !== 'r' ? ' · ' + r.s : '');
  }

  /* ── Recent pages ("continue where you left off") ──────────── */
  function rememberVisit() {
    if (!/^class-\d+\//.test(PATH) || /\/index\.html$/.test(PATH)) return;   // topics & games only
    var topic = PATH.replace(/-games\.html$/, '.html');
    var list = (store('pp-recent') || []).filter(function (p) { return p !== topic; });
    list.unshift(topic);
    store('pp-recent', list.slice(0, 6));
  }

  function renderContinue() {
    var box = document.getElementById('ppContinue');
    var list = store('pp-recent') || [];
    if (!box || !list.length) return;
    loadIndex(function (I) {
      var by = {};
      I.forEach(function (x) { by[x[0]] = rec(x); });
      var items = list.map(function (p) { return by[p]; }).filter(Boolean).slice(0, 4);
      if (!items.length) return;
      box.innerHTML = '<div class="pp-continue-label">Continue where you left off</div>' +
        '<div class="pp-continue-row">' + items.map(function (r) {
          return '<a class="pp-continue-item" href="' + BASE + r.u + '"><span class="pp-ci-t">' + esc(r.t) +
            '</span><span class="pp-ci-w">' + esc(where(r)) + '</span></a>';
        }).join('') + '</div>';
      box.hidden = false;
    });
  }

  /* ── Search ─────────────────────────────────────────────────── */
  var ODIA_DIGITS = '୦୧୨୩୪୫୬୭୮୯';
  function norm(s) {
    return String(s).toLowerCase()
      .replace(/[୦-୯]/g, function (d) { return ODIA_DIGITS.indexOf(d); })
      .replace(/[‌‍]/g, '')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  }
  var prepared = null;
  function prepare(I) {
    if (prepared) return prepared;
    prepared = I.map(function (x) {
      var r = rec(x);
      r.ht = norm(r.t + ' ' + r.e);
      r.h = norm(r.t + ' ' + r.e + ' ' + r.s + ' ' + r.st + ' class ' + r.c + ' ' + r.u.replace(/[\/.-]/g, ' '));
      return r;
    });
    return prepared;
  }
  function search(q, cls) {
    var terms = norm(q).split(' ').filter(Boolean);
    var out = [];
    prepared.forEach(function (r) {
      if (cls && r.c !== cls) return;
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i];
        if (/^\d+$/.test(t) && +t === r.c) { score += 3; continue; }
        if (r.h.indexOf(t) < 0) return;
        if (r.ht.indexOf(t) === 0) score += 6;
        else if (r.ht.indexOf(' ' + t) > -1) score += 4;
        else if (r.ht.indexOf(t) > -1) score += 2;
        else score += 1;
      }
      if (!terms.length) score = 1;
      score += r.k === 't' ? 0.5 : (r.k === 's' ? 0.8 : 0.3);
      out.push([score, r]);
    });
    out.sort(function (a, b) { return b[0] - a[0] || a[1].c - b[1].c; });
    return out.slice(0, 40).map(function (x) { return x[1]; });
  }

  var sheet, input, list, activeClass = 0, lastFocus;
  function guessClass() { var m = PATH.match(/^class-(\d+)\//); return m ? +m[1] : 0; }
  function buildSheet() {
    sheet = document.createElement('div');
    sheet.className = 'pp-search';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Search topics');
    var chips = '<button type="button" data-c="0">All</button>';
    for (var c = 1; c <= 12; c++) chips += '<button type="button" data-c="' + c + '">' + c + '</button>';
    sheet.innerHTML =
      '<div class="pp-search-panel">' +
        '<div class="pp-search-top">' +
          '<span class="pp-search-icon">🔍</span>' +
          '<input type="search" enterkeyhint="search" autocomplete="off" placeholder="Search topics, e.g. fractions" aria-label="Search topics">' +
          '<button type="button" class="pp-search-close" aria-label="Close search">✕</button>' +
        '</div>' +
        '<div class="pp-search-classes" aria-label="Filter by class"><span>Class</span>' + chips + '</div>' +
        '<div class="pp-search-list" role="list"></div>' +
      '</div>';
    document.body.appendChild(sheet);
    input = sheet.querySelector('input');
    list = sheet.querySelector('.pp-search-list');
    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var a = list.querySelector('a'); if (a) location.href = a.href; }
    });
    sheet.querySelector('.pp-search-close').addEventListener('click', closeSearch);
    sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSearch(); });
    sheet.querySelector('.pp-search-classes').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      activeClass = +b.dataset.c; syncChips(); render(); input.focus();
    });
  }
  function syncChips() {
    sheet.querySelectorAll('.pp-search-classes button').forEach(function (b) {
      b.classList.toggle('on', +b.dataset.c === activeClass);
    });
  }
  function render() {
    if (!prepared) { list.innerHTML = '<div class="pp-search-empty">Loading…</div>'; return; }
    var q = input.value.trim();
    if (!q && !activeClass) {
      list.innerHTML = '<div class="pp-search-empty">Type a topic name in Odia or English, or pick a class.</div>';
      return;
    }
    var res = search(q, activeClass);
    if (!res.length) { list.innerHTML = '<div class="pp-search-empty">No topics found. Try a shorter word.</div>'; return; }
    list.innerHTML = res.map(function (r) {
      var icon = r.k === 't' ? '📄' : (r.k === 's' ? '📚' : '🏫');
      return '<div class="pp-result" role="listitem">' +
        '<a class="pp-result-main" href="' + BASE + r.u + '"><span class="pp-result-icon">' + icon + '</span><span>' +
          '<span class="pp-result-t">' + esc(r.t) + '</span>' +
          (r.e ? '<span class="pp-result-e">' + esc(r.e) + '</span>' : '') +
          '<span class="pp-result-w">' + esc(where(r)) + '</span></span></a>' +
        (r.g ? '<a class="pp-result-games" href="' + BASE + r.u.replace(/\.html$/, '-games.html') + '" aria-label="Games for ' + esc(r.e || r.t) + '">🎮</a>' : '') +
      '</div>';
    }).join('');
  }
  function openSearch(e) {
    if (e) e.preventDefault();
    lastFocus = document.activeElement;
    if (!sheet) buildSheet();
    if (!sheet.classList.contains('open')) activeClass = guessClass();
    syncChips();
    sheet.classList.add('open');
    root.classList.add('pp-noscroll');
    render();
    loadIndex(function (I) { prepare(I); render(); });
    setTimeout(function () { input.focus(); }, 30);
  }
  function closeSearch() {
    if (!sheet) return;
    sheet.classList.remove('open');
    root.classList.remove('pp-noscroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.ppOpenSearch = openSearch;

  /* ── Wire up ────────────────────────────────────────────────── */
  ready(function () {
    var nav = document.querySelector('nav');

    // Search button in every page's nav
    if (nav && !nav.querySelector('.pp-nav-search')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pp-nav-search';
      btn.setAttribute('aria-label', 'Search topics');
      btn.innerHTML = '🔍';
      btn.addEventListener('click', openSearch);
      nav.appendChild(btn);
    }
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-pp-search]');
      if (t) openSearch(e);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSearch();
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) openSearch(e);
    });

    rememberVisit();
    renderContinue();

    // Keep sticky offsets in sync with the real nav height
    function setNavH() { if (nav) root.style.setProperty('--nav-h', nav.offsetHeight + 'px'); }
    setNavH();
    window.addEventListener('resize', setNavH);

    // Phones: keep the current page visible in a long breadcrumb
    var bc = document.querySelector('.breadcrumb');
    if (bc) bc.scrollLeft = bc.scrollWidth;

    // Nav shadow once the page scrolls
    var ticking = false;
    function onScroll() {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () {
        root.classList.toggle('pp-scrolled', window.scrollY > 8);
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Bounce the star counter whenever it changes
    var sc = document.getElementById('starCount');
    if (sc && window.MutationObserver) {
      new MutationObserver(function () {
        sc.classList.remove('pp-bump'); void sc.offsetWidth; sc.classList.add('pp-bump');
      }).observe(sc, { childList: true, characterData: true, subtree: true });
    }

    // Gentle scroll reveal for sections (skipped when reduced motion is on)
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce && 'IntersectionObserver' in window) {
      var els = document.querySelectorAll('.section, .game-section, .bottom-nav, .features');
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('pp-in'); io.unobserve(e.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px' });
      Array.prototype.forEach.call(els, function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight) return;
        el.classList.add('pp-reveal'); io.observe(el);
      });
    }
  });
})();
