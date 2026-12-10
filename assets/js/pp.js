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


  /* ═══ Step 3: sounds, read-aloud, flashcards, stars, streaks, badges ═══ */
  var IS_GAMES = /-games\.html$/.test(PATH);
  var IS_TOPIC = /^class-\d+\/.+\.html$/.test(PATH) && !IS_GAMES && !/\/index\.html$/.test(PATH);
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  /* ── Sounds (synthesised, no files) ─────────────────────────── */
  var actx = null, lastSound = 0, lastWrong = 0;
  function soundOn() { return store('pp-sound') !== false; }
  function audio() {
    if (actx) return actx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { actx = new AC(); } catch (e) { actx = null; }
    return actx;
  }
  document.addEventListener('pointerdown', function () { var a = audio(); if (a && a.state === 'suspended') a.resume(); }, { passive: true });
  function play(notes, type, vol, step) {
    if (!soundOn()) return;
    var a = audio(); if (!a) return;
    lastSound = Date.now();
    var t = a.currentTime + 0.01;
    notes.forEach(function (f, i) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      var st = t + i * (step || 0.09);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol || 0.18, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.22);
      o.connect(g); g.connect(a.destination);
      o.start(st); o.stop(st + 0.25);
    });
  }
  var SFX = {
    ding:    function () { play([880, 1318], 'sine', 0.16, 0.08); },
    buzz:    function () { play([196, 165], 'triangle', 0.12, 0.1); if (navigator.vibrate && soundOn()) navigator.vibrate(40); },
    fanfare: function () { play([523, 659, 784, 1046, 1318], 'triangle', 0.14, 0.12); },
    flip:    function () { play([660], 'sine', 0.06); },
    badge:   function () { play([784, 988, 1318, 1568], 'sine', 0.13, 0.1); }
  };

  /* ── Stats: stars, days, finished games, badges ─────────────── */
  function stats() {
    var s = store('pp-stats') || {};
    s.stars = s.stars || 0; s.days = s.days || []; s.done = s.done || {}; s.badges = s.badges || {}; s.flash = s.flash || 0;
    return s;
  }
  function saveStats(s) { s.days = s.days.slice(-60); store('pp-stats', s); }
  function streak(s) {
    var set = {}; s.days.forEach(function (d) { set[d] = 1; });
    var d = new Date(), n = 0;
    if (!set[today()]) d.setDate(d.getDate() - 1);          // streak still alive until today ends
    for (;;) {
      var k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      if (!set[k]) break; n++; d.setDate(d.getDate() - 1);
    }
    return n;
  }
  var BADGES = [
    { id: 'star1',   icon: '⭐', name: 'First star',          test: function (s) { return s.stars >= 1; } },
    { id: 'star50',  icon: '🌟', name: '50 stars',            test: function (s) { return s.stars >= 50; } },
    { id: 'star200', icon: '💫', name: '200 stars',           test: function (s) { return s.stars >= 200; } },
    { id: 'star500', icon: '🌠', name: '500 stars',           test: function (s) { return s.stars >= 500; } },
    { id: 'day3',    icon: '🔥', name: '3-day streak',        test: function (s) { return streak(s) >= 3; } },
    { id: 'day7',    icon: '🚀', name: '7-day streak',        test: function (s) { return streak(s) >= 7; } },
    { id: 'topic1',  icon: '🏆', name: 'Finished all games in a topic', test: function (s) { return Object.keys(s.done).length >= 1; } },
    { id: 'topic5',  icon: '🎖️', name: 'Finished 5 topics',   test: function (s) { return Object.keys(s.done).length >= 5; } },
    { id: 'flash1',  icon: '🃏', name: 'Went through a flashcard deck', test: function (s) { return s.flash >= 1; } }
  ];
  function checkBadges(s) {
    var fresh = [];
    BADGES.forEach(function (b) { if (!s.badges[b.id] && b.test(s)) { s.badges[b.id] = Date.now(); fresh.push(b); } });
    saveStats(s);
    fresh.forEach(function (b, i) { setTimeout(function () { toast(b.icon + ' New badge: ' + b.name); SFX.badge(); }, 700 + i * 1800); });
  }
  function update(fn) { var s = stats(); fn(s); checkBadges(s); }

  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'pp-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  /* ── Games: listen for right / wrong / stars / finished ─────── */
  function wireGames() {
    var sc = document.getElementById('starCount');
    var prev = sc ? (parseInt(sc.textContent, 10) || 0) : 0;
    if (sc) new MutationObserver(function () {
      var now = parseInt(sc.textContent, 10) || 0;
      if (now > prev) {
        var add = now - prev;
        update(function (s) { s.stars += add; });
        if (Date.now() - lastSound > 200 && Date.now() - lastWrong > 400) SFX.ding();
      }
      prev = now;
    }).observe(sc, { childList: true, characterData: true, subtree: true });

    var finished = false;
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        var el = m.target;
        if (!el.classList) return;
        var was = ' ' + (m.oldValue || '') + ' ';
        if (m.attributeName === 'class') {
          if (el.classList.contains('wrong') && was.indexOf(' wrong ') < 0) { lastWrong = Date.now(); SFX.buzz(); }
          else if (el.classList.contains('correct') && was.indexOf(' correct ') < 0 &&
                   Date.now() - lastWrong > 400 && Date.now() - lastSound > 120) SFX.ding();
        }
        if (!finished && (el.id === 'resultsBanner' || el.classList.contains('results-banner')) &&
            getComputedStyle(el).display !== 'none') {
          finished = true;
          SFX.fanfare();
          update(function (s) { s.done[PATH] = today(); });
        }
      });
    }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'style'] });

    // Sound on/off in the star bar
    var bar = document.querySelector('.star-bar'), navEl = document.querySelector('nav');
    if (bar && navEl) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pp-sound-btn';
      function sync() { var on = soundOn(); b.textContent = on ? '🔊' : '🔇'; b.setAttribute('aria-label', on ? 'Sound on. Tap to mute' : 'Sound off. Tap to turn on'); }
      b.addEventListener('click', function () { store('pp-sound', !soundOn()); sync(); if (soundOn()) SFX.ding(); });
      sync();
      var srch = navEl.querySelector('.pp-nav-search');
      navEl.insertBefore(b, srch || null);
    }
  }

  /* ── Read-aloud ─────────────────────────────────────────────── */
  var synth = window.speechSynthesis, voices = { or: null, en: null };
  function pickVoices() {
    if (!synth) return;
    var v = synth.getVoices() || [];
    voices.or = v.filter(function (x) { return /^or/i.test(x.lang); })[0] || null;
    voices.en = v.filter(function (x) { return /^en[-_]IN/i.test(x.lang); })[0] || v.filter(function (x) { return /^en/i.test(x.lang); })[0] || null;
  }
  if (synth) { pickVoices(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoices); }
  var ODIA_RE = /[଀-୿]/;
  function cleanText(t) {
    return t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').replace(/[🔊🎮]/gu, '').replace(/\s+/g, ' ').trim();
  }
  // Split a card's text into Odia and English runs, keep only what this phone can say
  function speechParts(el) {
    var parts = [], seen = {};
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      if (n.parentElement.closest('.pp-say, script, style')) continue;
      var t = cleanText(n.nodeValue);
      if (!t || seen[t]) continue;
      seen[t] = 1;
      var odia = ODIA_RE.test(t);
      if (odia && !voices.or) continue;
      if (!odia && (!/[a-z]/i.test(t) || !voices.en)) continue;
      var last = parts[parts.length - 1];
      if (last && last.or === odia) last.t += '. ' + t; else parts.push({ or: odia, t: t });
    }
    return parts;
  }
  function say(parts) {
    if (!synth || !parts.length) return;
    synth.cancel();
    parts.forEach(function (p) {
      var u = new SpeechSynthesisUtterance(p.t);
      u.voice = p.or ? voices.or : voices.en; u.lang = u.voice.lang;
      u.rate = 0.85;
      synth.speak(u);
    });
  }
  function canSpeak() { return !!(synth && (voices.or || voices.en)); }

  /* ── Card groups on topic pages ─────────────────────────────── */
  var HUB = /^(topic|subject|class|quiz|results)-card$/;
  function cardGroup() {
    var groups = {};
    document.querySelectorAll('body [class*="-card"]').forEach(function (el) {
      if (el.closest('nav, footer, .pp-flash, .hero, .page-hero')) return;
      var k = (el.className.split(/\s+/).filter(function (c) { return /-card$/.test(c); })[0]) || '';
      if (!k || HUB.test(k)) return;
      (groups[k] = groups[k] || []).push(el);
    });
    var best = null;
    Object.keys(groups).forEach(function (k) {
      var g = groups[k].filter(function (el) { return !el.parentElement.closest('[class*="-card"]'); });
      if (g.length < 4) return;
      var avg = g.reduce(function (a, el) { return a + el.textContent.trim().length; }, 0) / g.length;
      if (avg > 160) return;
      if (!best || g.length > best.length) best = g;
    });
    return best;
  }

  function wireReadAloud() {
    var already = Array.prototype.some.call(document.scripts, function (s) { return s.text.indexOf('speechSynthesis') > -1; });
    if (already || !synth) return;                     // page has its own tap-to-hear
    var targets = document.querySelectorAll('.section [class*="-card"]');
    Array.prototype.forEach.call(targets, function (el) {
      var k = el.className.split(/\s+/)[0];
      if (HUB.test(k) || el.parentElement.closest('[class*="-card"]') || el.querySelector('.pp-say')) return;
      if (el.textContent.trim().length > 600 || !speechParts(el).length) return;
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pp-say'; b.textContent = '🔊'; b.setAttribute('aria-label', 'Read aloud');
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); say(speechParts(el)); });
      el.appendChild(b);
    });
  }

  /* ── Flashcards ─────────────────────────────────────────────── */
  function leafTexts(el) {
    return Array.prototype.filter.call(el.querySelectorAll('*'), function (x) {
      return Array.prototype.some.call(x.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); });
    });
  }
  function isEmojiOnly(t) { return t && !cleanText(t); }
  function makeFront(card) {
    var c = card.cloneNode(true);
    c.querySelectorAll('.pp-say').forEach(function (x) { x.remove(); });
    var leaves = leafTexts(card), big = null, bigSize = 0;
    leaves.forEach(function (x) {
      var fs = parseFloat(getComputedStyle(x).fontSize) || 0;
      if (!isEmojiOnly(x.textContent.trim()) && fs > bigSize) { bigSize = fs; big = x; }
    });
    // keep the biggest text and any emoji pictures; hide the rest (the "answer")
    var cl = leafTexts(c);
    leaves.forEach(function (x, i) {
      if (x !== big && !isEmojiOnly(x.textContent.trim()) && cl[i]) cl[i].style.visibility = 'hidden';
    });
    return c;
  }
  function wireFlashcards() {
    var cards = cardGroup();
    if (!cards) return;
    var fab = document.createElement('button');
    fab.type = 'button'; fab.className = 'pp-flash-fab';
    fab.innerHTML = '🃏 <span>Flashcards</span>';
    fab.addEventListener('click', function () { openFlash(cards); });
    document.body.appendChild(fab);
  }
  var flash, fOrder, fi, flipped, fSeen;
  function openFlash(cards) {
    if (!flash) {
      flash = document.createElement('div');
      flash.className = 'pp-flash'; flash.setAttribute('role', 'dialog'); flash.setAttribute('aria-modal', 'true'); flash.setAttribute('aria-label', 'Flashcards');
      flash.innerHTML =
        '<div class="pp-flash-top"><span class="pp-flash-count"></span>' +
          '<div class="pp-flash-bar"><i></i></div>' +
          '<button type="button" class="pp-flash-x" aria-label="Close flashcards">✕</button></div>' +
        '<div class="pp-flash-stage"><div class="pp-flash-card" tabindex="0" aria-live="polite">' +
          '<div class="pp-flash-face pp-front"></div><div class="pp-flash-face pp-back"></div></div>' +
          '<div class="pp-flash-hint">Tap the card to flip · swipe for next</div></div>' +
        '<div class="pp-flash-ctrl">' +
          '<button type="button" data-a="prev" aria-label="Previous card">←</button>' +
          '<button type="button" data-a="shuffle" aria-label="Shuffle">🔀</button>' +
          '<button type="button" data-a="say" aria-label="Read aloud">🔊</button>' +
          '<button type="button" data-a="next" class="pp-primary" aria-label="Next card">→</button></div>';
      document.body.appendChild(flash);
      var card = flash.querySelector('.pp-flash-card');
      card.addEventListener('click', flip);
      card.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
      flash.querySelector('.pp-flash-x').addEventListener('click', closeFlash);
      flash.querySelector('.pp-flash-ctrl').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        var a = b.dataset.a;
        if (a === 'next') go(1); else if (a === 'prev') go(-1);
        else if (a === 'shuffle') { fOrder.sort(function () { return Math.random() - 0.5; }); fi = 0; show(); toast('🔀 Shuffled'); }
        else if (a === 'say') say(speechParts(fOrder[fi]));
      });
      if (!canSpeak()) flash.querySelector('[data-a="say"]').hidden = true;
      var x0 = null;
      card.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      card.addEventListener('touchend', function (e) {
        if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 50) { e.preventDefault(); go(dx < 0 ? 1 : -1); }
      });
      document.addEventListener('keydown', function (e) {
        if (!flash.classList.contains('open')) return;
        if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'Escape') closeFlash();
      });
    }
    fOrder = cards.slice(); fi = 0; fSeen = {};
    flash.classList.add('open'); root.classList.add('pp-noscroll');
    show();
    flash.querySelector('.pp-flash-card').focus();
  }
  function show() {
    flipped = false;
    var card = flash.querySelector('.pp-flash-card');
    card.classList.remove('flipped');
    var src = fOrder[fi];
    var front = flash.querySelector('.pp-front'), back = flash.querySelector('.pp-back');
    front.innerHTML = ''; back.innerHTML = '';
    front.appendChild(makeFront(src));
    var full = src.cloneNode(true); full.querySelectorAll('.pp-say').forEach(function (x) { x.remove(); });
    back.appendChild(full);
    fSeen[fi] = 1;
    flash.querySelector('.pp-flash-count').textContent = (fi + 1) + ' / ' + fOrder.length;
    flash.querySelector('.pp-flash-bar i').style.width = Math.round(Object.keys(fSeen).length / fOrder.length * 100) + '%';
  }
  function flip() { flipped = !flipped; flash.querySelector('.pp-flash-card').classList.toggle('flipped', flipped); SFX.flip(); }
  function go(d) {
    var n = fi + d;
    if (n >= fOrder.length) {
      if (Object.keys(fSeen).length >= fOrder.length) {
        toast('🎉 Deck finished! Well done.'); SFX.fanfare();
        update(function (s) { s.flash++; s.days.indexOf(today()) < 0 && s.days.push(today()); });
      }
      n = 0;
    }
    if (n < 0) n = fOrder.length - 1;
    fi = n; show();
  }
  function closeFlash() { flash.classList.remove('open'); root.classList.remove('pp-noscroll'); if (synth) synth.cancel(); }

  /* ── Progress shown on hubs and the homepage ────────────────── */
  function markHubs() {
    var s = stats();
    if (!Object.keys(s.done).length) return;
    document.querySelectorAll('a[href*="-games.html"]').forEach(function (a) {
      var u = a.href.split('#')[0];
      if (u.indexOf(BASE) !== 0 || !s.done[u.slice(BASE.length)]) return;
      var card = a.closest('[class*="-card"]') || a;
      if (card.querySelector('.pp-done')) return;
      var tag = document.createElement('span');
      tag.className = 'pp-done'; tag.textContent = '✓ Games done';
      card.appendChild(tag);
    });
  }
  function renderMe() {
    var box = document.getElementById('ppMe');
    if (!box) return;
    var s = stats(), st = streak(s), nb = Object.keys(s.badges).length;
    if (!s.stars && !st && !nb) return;
    box.innerHTML = '<button type="button" class="pp-me">' +
      '<span>🔥 <b>' + st + '</b> day' + (st === 1 ? '' : 's') + '</span>' +
      '<span>⭐ <b>' + s.stars + '</b> stars</span>' +
      '<span>🏅 <b>' + nb + '</b> / ' + BADGES.length + ' badges</span></button>';
    box.hidden = false;
    box.querySelector('button').addEventListener('click', openBadges);
  }
  function openBadges() {
    var s = stats();
    var d = document.createElement('div');
    d.className = 'pp-search open pp-badges'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'My badges');
    d.innerHTML = '<div class="pp-search-panel"><div class="pp-search-top"><b class="pp-badges-title">🏅 My badges</b>' +
      '<button type="button" class="pp-search-close" aria-label="Close">✕</button></div>' +
      '<div class="pp-badges-sum">🔥 ' + streak(s) + '-day streak · ⭐ ' + s.stars + ' stars · ✓ ' + Object.keys(s.done).length + ' topics finished</div>' +
      '<div class="pp-badge-grid">' + BADGES.map(function (b) {
        var got = !!s.badges[b.id];
        return '<div class="pp-badge' + (got ? ' got' : '') + '"><span class="pp-badge-i">' + (got ? b.icon : '🔒') + '</span><span>' + esc(b.name) + '</span></div>';
      }).join('') + '</div><p class="pp-badges-note">Saved only on this phone. No account needed.</p></div>';
    document.body.appendChild(d); root.classList.add('pp-noscroll');
    function close() { d.remove(); root.classList.remove('pp-noscroll'); }
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('.pp-search-close')) close(); });
  }

  ready(function () {
    if (IS_TOPIC || IS_GAMES) update(function (s) { if (s.days.indexOf(today()) < 0) s.days.push(today()); });
    if (IS_GAMES) wireGames();
    if (IS_TOPIC) {
      wireFlashcards();
      // voices can arrive a moment after load
      if (canSpeak()) wireReadAloud();
      else if (synth) { var done = false; var go2 = function () { if (done) return; pickVoices(); if (canSpeak()) { done = true; wireReadAloud(); } };
        if (synth.addEventListener) synth.addEventListener('voiceschanged', go2); setTimeout(go2, 1500); }
    }
    markHubs();
    renderMe();
  });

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
