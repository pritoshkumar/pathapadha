/* ପାଠପଢ଼ା — shared page enhancements (v2). No tracking, no network calls. */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('pp');

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    // Keep sticky offsets in sync with the real nav height
    var nav = document.querySelector('nav');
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
      var els = document.querySelectorAll('.section, .game-section, .bottom-nav');
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('pp-in'); io.unobserve(e.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px' });
      Array.prototype.forEach.call(els, function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight) return; // already on screen: leave as is
        el.classList.add('pp-reveal'); io.observe(el);
      });
    }
  });
})();
