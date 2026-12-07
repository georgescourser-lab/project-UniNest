/* UniNest 2026 UI layer for static pages (marketplace.html):
   mobile menu, nav scroll state, scroll progress, reveals, cursor, magnetic buttons. */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nav = document.querySelector('.navbar');
  var menu = document.getElementById('marketplace-navigation');
  var btn = document.querySelector('.mobile-menu-btn');
  var progress = document.querySelector('.scroll-progress');

  // Mobile menu
  function setMenu(open) {
    if (!menu || !btn) return;
    menu.classList.toggle('mobile-menu-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.documentElement.style.overflow = open ? 'hidden' : '';
  }
  if (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      setMenu(!menu.classList.contains('mobile-menu-open'));
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  if (menu) menu.addEventListener('click', function (e) { if (e.target.closest('a, button')) setMenu(false); });

  // Scroll state
  var lastY = window.scrollY, ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress) progress.style.setProperty('--sp', String(max > 0 ? y / max : 0));
      if (nav) {
        nav.classList.toggle('is-scrolled', y > 24);
        var open = menu && menu.classList.contains('mobile-menu-open');
        if (!open && y > 400 && y > lastY + 2) nav.classList.add('is-hidden');
        if (y < lastY - 2) nav.classList.remove('is-hidden');
      }
      lastY = y;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Reveals (also for cards injected later by marketplace.js)
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    var scan = function () {
      document.querySelectorAll('[data-reveal]:not(.is-in)').forEach(function (el) { io.observe(el); });
    };
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  } else {
    document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('is-in'); });
  }

  // Cursor + magnetic (fine pointers only)
  var cursor = document.querySelector('.cursor');
  if (cursor && !reduce && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var x = -100, y = -100, cx = -100, cy = -100;
    window.addEventListener('pointermove', function (e) {
      x = e.clientX; y = e.clientY;
      cursor.classList.add('is-visible');
      var t = e.target;
      var view = t.closest && t.closest('.marketplace-img-wrap');
      var link = t.closest && t.closest('a, button, select, label, summary');
      cursor.classList.toggle('is-view', !!view);
      cursor.classList.toggle('is-link', !view && !!link);
      cursor.textContent = view ? 'Peek' : '';
      var mag = t.closest && t.closest('[data-magnetic]');
      document.querySelectorAll('[data-magnetic]').forEach(function (m) { if (m !== mag) m.style.transform = ''; });
      if (mag) {
        var r = mag.getBoundingClientRect();
        mag.style.transform = 'translate(' + (e.clientX - (r.left + r.width / 2)) * 0.25 + 'px,' + (e.clientY - (r.top + r.height / 2)) * 0.35 + 'px)';
      }
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', function () { cursor.classList.remove('is-visible'); });
    (function loop() {
      cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
      cursor.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)';
      requestAnimationFrame(loop);
    })();
  }

  /* WebGL topographic hero */
  var topoCanvas = document.querySelector(".mk-hero .topo-canvas");
  if (topoCanvas && window.UniTopo) {
    window.UniTopo.createTopo(topoCanvas, { ink: "#1b2434", accent: "#f5822a", river: "#5fb0dc", inkAlpha: 0.085, fade: 1, density: 16 });
  }
})();
