(function () {
  // Gift finder page. Opened from the "Update your wishlist" button in the
  // Secret Santa email, with the recipient's details in the query string:
  //   /giftfinder?email=jane@example.com&name=Jane
  // This file carries the shared header behaviour (mobile menu, language
  // dropdowns, header snow) plus the gift-finder-specific logic: a server-backed
  // wishlist (keyed by email), product search, and the price filter.

  var qs = new URLSearchParams(window.location.search);

  // Keep the recipient's details on the "Back" / "find a gift" links.
  document.querySelectorAll('[data-keep-query]').forEach(function (a) {
    if (window.location.search) a.href = a.getAttribute('href').split('?')[0] + window.location.search;
  });

  // ================= Recipient name =================
  var nameParam = (qs.get('name') || '').trim();
  function setName(n) {
    if (!n) return;
    document.querySelectorAll('[data-field="me"]').forEach(function (el) { el.textContent = n; });
  }
  setName(nameParam);

  // ================= Mobile menu (shared with main.js) =================
  var menu = document.getElementById('mobile-menu');
  var backdrop = document.getElementById('menu-backdrop');
  var sticky = document.getElementById('sticky-bar');
  var toggles = document.querySelectorAll('#menu-toggle, [data-menu-toggle]');
  var OPEN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" class="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>';
  var CLOSE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" class="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>';
  var HEADER_H = 145;
  function setMenu(open) {
    if (!menu || !backdrop) return;
    menu.hidden = !open;
    backdrop.hidden = !open;
    toggles.forEach(function (b) {
      b.innerHTML = open ? CLOSE_ICON : OPEN_ICON;
      b.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      b.setAttribute('aria-expanded', String(open));
    });
  }
  if (menu && backdrop) {
    toggles.forEach(function (b) { b.addEventListener('click', function () { setMenu(menu.hidden); }); });
    backdrop.addEventListener('click', function () { setMenu(false); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) setMenu(false); });
    var wasSticky = false;
    var onScroll = function () {
      if (!sticky) return;
      var isSticky = window.scrollY > HEADER_H;
      sticky.hidden = !isSticky;
      menu.classList.toggle('top-12', isSticky);
      menu.classList.toggle('top-[145px]', !isSticky);
      if (!menu.hidden && !(wasSticky && isSticky)) setMenu(false);
      wasSticky = isSticky;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // ================= Language dropdowns (shared with main.js) =================
  var langBtns = document.querySelectorAll('[data-lang-toggle]');
  function closeLangs(except) {
    langBtns.forEach(function (b) {
      if (b === except) return;
      b.nextElementSibling.hidden = true;
      b.setAttribute('aria-expanded', 'false');
      b.querySelector('svg') && b.querySelector('svg').classList.remove('rotate-180');
    });
  }
  langBtns.forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var dd = b.nextElementSibling;
      var open = dd.hidden;
      closeLangs(b);
      dd.hidden = !open;
      b.setAttribute('aria-expanded', String(open));
      b.classList.toggle('lang-open', open);
    });
  });
  var LANG_KEY = 'secret-santa-lang';
  function setLang(code) {
    var opt = document.querySelector('[data-lang="' + code + '"]');
    if (!opt) return;
    var label = opt.textContent;
    langBtns.forEach(function (b) { var span = b.querySelector('span'); if (span) span.textContent = label; });
    document.querySelectorAll('[data-lang]').forEach(function (o) {
      var on = o.getAttribute('data-lang') === code;
      o.classList.toggle('bg-white/20', on);
      o.classList.toggle('font-semibold', on);
      o.setAttribute('aria-current', on ? 'true' : 'false');
    });
    try { localStorage.setItem(LANG_KEY, code); } catch (e) {}
  }
  document.querySelectorAll('[data-lang]').forEach(function (o) {
    o.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      setLang(o.getAttribute('data-lang'));
      closeLangs(null);
      langBtns.forEach(function (b) { b.classList.remove('lang-open'); });
    });
  });
  try { var saved = localStorage.getItem(LANG_KEY); if (saved) setLang(saved); } catch (e) {}
  document.addEventListener('click', function () { closeLangs(null); langBtns.forEach(function (b) { b.classList.remove('lang-open'); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeLangs(null); setMenu(false); } });

  // ================= Product search + price filter =================
  var search = document.getElementById('gf-search');
  var minRange = document.getElementById('price-min');
  var maxRange = document.getElementById('price-max');
  var priceMinLabel = document.getElementById('price-min-label');
  var priceMaxLabel = document.getElementById('price-max-label');
  var highlight = document.getElementById('price-highlight');
  var productsEmpty = document.getElementById('products-empty');
  var productCards = Array.prototype.slice.call(document.querySelectorAll('[data-product]'));

  function priceOf(card) {
    var el = card.querySelector('[data-price]');
    if (!el) return 0;
    var m = el.textContent.replace(/,/g, '').match(/\$\s*([\d.]+)/);
    return m ? parseFloat(m[1]) : 0;
  }
  function titleOf(card) {
    var el = card.querySelector('[data-title]');
    return (el ? el.textContent : '').toLowerCase();
  }
  function applyFilters() {
    var min = minRange ? parseFloat(minRange.value) : 0;
    var max = maxRange ? parseFloat(maxRange.value) : Infinity;
    if (isNaN(min)) min = 0;
    if (isNaN(max)) max = Infinity;
    if (max < min) { var t = min; min = max; max = t; }
    if (priceMinLabel) priceMinLabel.textContent = '$' + min;
    if (priceMaxLabel) priceMaxLabel.textContent = '$' + max;
    if (highlight && minRange && maxRange) {
      var lo = Number(minRange.min), hi = Number(minRange.max) || 50;
      var span = (hi - lo) || 1;
      highlight.style.left = ((min - lo) / span * 100) + '%';
      highlight.style.right = ((hi - max) / span * 100) + '%';
    }
    var q = (search && search.value || '').trim().toLowerCase();
    var shown = 0;
    productCards.forEach(function (card) {
      var p = priceOf(card);
      var ok = p >= min && p <= max && (!q || titleOf(card).indexOf(q) !== -1);
      card.hidden = !ok;
      if (ok) shown++;
    });
    if (productsEmpty) productsEmpty.hidden = shown > 0;
  }
  if (search) search.addEventListener('input', applyFilters);
  if (minRange) minRange.addEventListener('input', applyFilters);
  if (maxRange) maxRange.addEventListener('input', applyFilters);
  applyFilters();

  // Clicking a product card adds its title to the wishlist.
  productCards.forEach(function (card) {
    card.addEventListener('click', function () {
      var el = card.querySelector('[data-title]');
      if (el) addItem(el.textContent.trim());
    });
  });

  // ================= Wishlist (server-backed, keyed by email) =================
  var KEY = 'secret-santa-wishlist';
  var EMAIL_KEY = 'secret-santa-email';
  var NAME_KEY = 'secret-santa-name';
  var ownEmail = (qs.get('email') || '').trim();
  var ownName = nameParam;
  try {
    if (ownEmail) {
      localStorage.setItem(EMAIL_KEY, ownEmail);
      if (ownName) localStorage.setItem(NAME_KEY, ownName);
    } else {
      ownEmail = (localStorage.getItem(EMAIL_KEY) || '').trim();
      ownName = (localStorage.getItem(NAME_KEY) || '').trim();
      setName(ownName);
    }
  } catch (e) {}

  var WISH_API = (window.SANTA_SERVER_URL || '') + '/api/wishlist';
  var list = document.getElementById('own-items');
  var empty = document.getElementById('own-empty');
  var input = document.getElementById('wish-input');
  var addBtn = document.getElementById('wish-add');
  var items = [];
  try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { items = []; }

  var ICON = {
    up: '<svg aria-hidden="true" viewBox="0 0 512 512" class="svg-inline--fa text-sm"><path fill="currentColor" d="M233.4 105.4c12.5-12.5 32.8-12.5 45.3 0l192 192c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L256 173.3 86.6 342.6c-12.5 12.5-32.8 12.5-45.3 0s-12.5-32.8 0-45.3l192-192z"></path></svg>',
    down: '<svg aria-hidden="true" viewBox="0 0 512 512" class="svg-inline--fa text-sm"><path fill="currentColor" d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z"></path></svg>',
    grip: '<svg aria-hidden="true" viewBox="0 0 320 512" class="svg-inline--fa text-lg"><path fill="currentColor" d="M40 352l48 0c22.1 0 40 17.9 40 40l0 48c0 22.1-17.9 40-40 40l-48 0c-22.1 0-40-17.9-40-40l0-48c0-22.1 17.9-40 40-40zm192 0l48 0c22.1 0 40 17.9 40 40l0 48c0 22.1-17.9 40-40 40l-48 0c-22.1 0-40-17.9-40-40l0-48c0-22.1 17.9-40 40-40zM40 320c-22.1 0-40-17.9-40-40l0-48c0-22.1 17.9-40 40-40l48 0c22.1 0 40 17.9 40 40l0 48c0 22.1-17.9 40-40 40l-48 0zM232 192l48 0c22.1 0 40 17.9 40 40l0 48c0 22.1-17.9 40-40 40l-48 0c-22.1 0-40-17.9-40-40l0-48c0-22.1 17.9-40 40-40zM40 160c-22.1 0-40-17.9-40-40L0 72C0 49.9 17.9 32 40 32l48 0c22.1 0 40 17.9 40 40l0 48c0 22.1-17.9 40-40 40l-48 0zM232 32l48 0c22.1 0 40 17.9 40 40l0 48c0 22.1-17.9 40-40 40l-48 0c-22.1 0-40-17.9-40-40l0-48c0-22.1 17.9-40 40-40z"></path></svg>',
    trash: '<svg aria-hidden="true" viewBox="0 0 448 512" class="svg-inline--fa text-lg sm:text-sm"><path fill="currentColor" d="M135.2 17.7C140.6 6.8 151.7 0 163.8 0L284.2 0c12.1 0 23.2 6.8 28.6 17.7L320 32l96 0c17.7 0 32 14.3 32 32s-14.3 32-32 32L32 96C14.3 96 0 81.7 0 64S14.3 32 32 32l96 0 7.2-14.3zM32 128l384 0 0 320c0 35.3-28.7 64-64 64L96 512c-35.3 0-64-28.7-64-64l0-320zm96 64c-8.8 0-16 7.2-16 16l0 224c0 8.8 7.2 16 16 16s16-7.2 16-16l0-224c0-8.8-7.2-16-16-16zm96 0c-8.8 0-16 7.2-16 16l0 224c0 8.8 7.2 16 16 16s16-7.2 16-16l0-224c0-8.8-7.2-16-16-16zm96 0c-8.8 0-16 7.2-16 16l0 224c0 8.8 7.2 16 16 16s16-7.2 16-16l0-224c0-8.8-7.2-16-16-16z"></path></svg>'
  };

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
    if (ownEmail) {
      fetch(WISH_API + '/' + encodeURIComponent(ownEmail), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wish: items, name: ownName })
      }).catch(function () {});
    }
  }
  function move(from, to) {
    if (to < 0 || to >= items.length) return;
    var v = items.splice(from, 1)[0];
    items.splice(to, 0, v);
    save(); render();
  }
  function iconBtn(cls, label, svg, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.innerHTML = svg;
    b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
    return b;
  }
  function render() {
    if (!list) return;
    list.innerHTML = '';
    items.forEach(function (text, i) {
      var row = document.createElement('div');
      row.className = 'wishlist-item-row';

      var left = document.createElement('div');
      left.className = 'flex min-w-0 flex-1 items-center gap-3';

      var reorder = document.createElement('div');
      reorder.className = 'wishlist-item-reorder';
      if (i > 0) reorder.appendChild(iconBtn('wishlist-item-reorder-btn', 'Move up', ICON.up, function () { move(i, i - 1); }));
      if (i < items.length - 1) reorder.appendChild(iconBtn('wishlist-item-reorder-btn', 'Move down', ICON.down, function () { move(i, i + 1); }));

      var grip = document.createElement('div');
      grip.className = 'wishlist-item-drag-handle';
      grip.setAttribute('aria-hidden', 'true');
      grip.innerHTML = ICON.grip;

      var img = document.createElement('img');
      img.src = '/images/gift.svg';
      img.alt = '';
      img.className = 'shrink-0 object-contain h-12 w-12';

      var body = document.createElement('div');
      body.className = 'min-w-0 flex-1 py-1';
      var bodyInner = document.createElement('div');
      bodyInner.className = 'wrap-break-word hyphens-auto w-full overflow-hidden text-left text-sm font-semibold text-neutral-900! sm:text-base';
      var span = document.createElement('span');
      span.className = 'line-clamp-3 block md:line-clamp-2 rounded-2xl border border-secondary-200 bg-white px-4 py-2';
      span.textContent = text;
      bodyInner.appendChild(span);
      body.appendChild(bodyInner);

      left.appendChild(reorder);
      left.appendChild(grip);
      left.appendChild(img);
      left.appendChild(body);

      var actions = document.createElement('div');
      actions.className = 'wishlist-item-actions';
      var actionsBtns = document.createElement('div');
      actionsBtns.className = 'wishlist-item-actions-buttons';
      var del = iconBtn('wishlist-item-action-btn wishlist-item-action-btn--delete', 'Remove from wishlist', ICON.trash, function () {
        items.splice(i, 1); save(); render();
      });
      var delLabel = document.createElement('span');
      delLabel.className = 'wishlist-item-action-label';
      delLabel.textContent = 'Remove from wishlist';
      del.appendChild(delLabel);
      actionsBtns.appendChild(del);
      actions.appendChild(actionsBtns);

      row.appendChild(left);
      row.appendChild(actions);
      list.appendChild(row);
    });
    if (empty) empty.hidden = items.length > 0;
  }
  function addItem(v) {
    v = (v || '').trim();
    if (!v) { if (input) input.focus(); return; }
    items.push(v);
    save(); render();
  }
  function addFromInput() {
    if (!input) return;
    addItem(input.value);
    input.value = '';
    input.focus();
  }
  if (addBtn) addBtn.addEventListener('click', addFromInput);
  if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') addFromInput(); });

  function loadWishlist() {
    if (!ownEmail) return;
    fetch(WISH_API + '/' + encodeURIComponent(ownEmail), { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.wish)) { items = data.wish; render(); }
        if (data && data.name && !nameParam) setName(data.name);
      })
      .catch(function () {});
  }
  render();
  loadWishlist();

  // "Share your wishlist" — copy the current link.
  var shareBtn = document.getElementById('share-wishlist');
  if (shareBtn) {
    shareBtn.addEventListener('click', function () {
      var url = window.location.href;
      var done = function () {
        var label = shareBtn.querySelector('span');
        if (!label) return;
        var old = label.textContent;
        label.textContent = 'Link copied!';
        setTimeout(function () { label.textContent = old; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(done);
      } else { done(); }
    });
  }

  // ================= Mobile wishlist drawer toggle =================
  // On mobile the wishlist is a handle pinned to the bottom. Tapping it opens the
  // sheet upward to 90dvh and reveals the scrollable body; tapping again closes
  // it back to just the handle. The `max-lg:*` classes only affect mobile, so the
  // desktop sidebar is unaffected.
  var drawerWrap = document.getElementById('own-wislist');
  var drawerToggle = document.getElementById('wishlist-drawer-toggle');
  var drawerScroll = document.getElementById('wishlist-scroll');
  var wishlistChevron = document.getElementById('wishlist-chevron');
  var isOpen = false;
  function setDrawer(open) {
    if (!drawerWrap || !drawerScroll) return;
    isOpen = open;
    // .is-open drives the mobile sheet height + body visibility (see custom.css).
    drawerWrap.classList.toggle('is-open', open);
    if (drawerToggle) drawerToggle.setAttribute('aria-expanded', String(open));
    if (wishlistChevron) wishlistChevron.classList.toggle('rotate-180', open);
  }
  if (drawerToggle && drawerScroll) {
    var toggleDrawer = function () { setDrawer(!isOpen); };
    drawerToggle.addEventListener('click', toggleDrawer);
    drawerToggle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleDrawer(); }
    });
  }

  // ================= Header snow (shared with main.js) =================
  var LOOP_MS = 10000;
  var LAYERS = [
    { src: 'images/s1.92a13624.png', size: 500, dx: 500, dy: 1000 },
    { src: 'images/s2.61a0d6d0.png', size: 400, dx: 400, dy: 800 },
    { src: 'images/s3.67cb608a.png', size: 300, dx: -300, dy: 300 }
  ];
  function startHeaderSnow() {
    var header = document.getElementById('header');
    if (!header) return;
    var container = document.createElement('div');
    container.className = 'header__snow-container snow-fade';
    container.setAttribute('aria-hidden', 'true');
    var canvas = document.createElement('canvas');
    canvas.className = 'header__snow-canvas';
    container.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    Promise.all(LAYERS.map(function (l) {
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () { res(img); };
        img.onerror = rej;
        img.src = l.src;
      });
    })).then(function (imgs) {
      header.appendChild(container);
      requestAnimationFrame(function () { container.classList.add('is-visible'); });
      function resize() {
        var r = header.getBoundingClientRect();
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(r.width * dpr));
        canvas.height = Math.max(1, Math.floor(r.height * dpr));
        canvas.style.width = r.width + 'px';
        canvas.style.height = r.height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function tile(img, size, ox, oy, w, h) {
        var sx = (ox % size + size) % size;
        var sy = (oy % size + size) % size;
        for (var x = -size + sx; x < w; x += size)
          for (var y = -size + sy; y < h; y += size)
            ctx.drawImage(img, x, y, size, size);
      }
      var start = null;
      function frame(t) {
        if (start === null) start = t;
        var p = ((t - start) % LOOP_MS) / LOOP_MS;
        var w = header.clientWidth, h = header.clientHeight;
        ctx.clearRect(0, 0, w, h);
        LAYERS.forEach(function (l, i) { tile(imgs[i], l.size, l.dx * p, l.dy * p, w, h); });
        requestAnimationFrame(frame);
      }
      resize();
      if ('ResizeObserver' in window) new ResizeObserver(resize).observe(header);
      else window.addEventListener('resize', resize);
      requestAnimationFrame(frame);
    }).catch(function () {});
  }
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var started = false;
    var go = function () { if (started) return; started = true; startHeaderSnow(); };
    var idle = function () {
      if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 4000 });
      else setTimeout(go, 2000);
    };
    if (document.readyState === 'complete') idle();
    else window.addEventListener('load', idle, { once: true });
    ['pointerdown', 'keydown', 'scroll'].forEach(function (ev) {
      window.addEventListener(ev, go, { once: true, passive: true });
    });
  }
})();
