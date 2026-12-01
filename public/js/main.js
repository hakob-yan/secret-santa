(function () {
  // ---------- Name from query param: index.html?name=John%20Doe ----------
  var nameParam = new URLSearchParams(window.location.search).get('name');
  if (nameParam && nameParam.trim()) {
    document.querySelectorAll('[data-field="me"]').forEach(function (el) {
      el.textContent = nameParam.trim(); // textContent: never interpreted as HTML
    });
  }

  // ---------- Buddy's wishlist from query params: index.html?wish=Book&wish=Warm%20scarf ----------
  var wishes = new URLSearchParams(window.location.search).getAll('wish')
    .map(function (w) { return w.trim(); })
    .filter(Boolean);
  var partnerItems = document.getElementById('partner-items');
  var partnerEmpty = document.getElementById('partner-empty');
  if (partnerItems && wishes.length) {
    wishes.forEach(function (text, i) {
      // Same markup/classes as the original WishlistItemRow
      var row = document.createElement('div');
      row.className = 'wishlist-item-row';
      var inner = document.createElement('div');
      inner.className = 'flex min-w-0 flex-1 items-center gap-3';
      var index = document.createElement('span');
      index.className = 'wishlist-item-index';
      index.textContent = String(i + 1);
      var body = document.createElement('div');
      body.className = 'min-w-0 flex-1 py-1';
      var p = document.createElement('p');
      p.className = 'my-0 wrap-break-word hyphens-auto w-full overflow-hidden text-left text-sm font-semibold text-neutral-900! sm:text-base';
      p.textContent = text; // textContent: never interpreted as HTML
      body.appendChild(p);
      inner.appendChild(index);
      inner.appendChild(body);
      row.appendChild(inner);
      partnerItems.appendChild(row);
    });
    if (partnerEmpty) partnerEmpty.hidden = true;
  }

  // ---------- Mobile menu ----------
  var menu = document.getElementById('mobile-menu');
  var backdrop = document.getElementById('menu-backdrop');
  var sticky = document.getElementById('sticky-bar');
  var toggles = document.querySelectorAll('#menu-toggle, [data-menu-toggle]');
  var OPEN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" class="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>';
  var CLOSE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" class="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>';
  var HEADER_H = 145;

  function setMenu(open) {
    menu.hidden = !open;
    backdrop.hidden = !open;
    toggles.forEach(function (b) {
      b.innerHTML = open ? CLOSE_ICON : OPEN_ICON;
      b.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      b.setAttribute('aria-expanded', String(open));
    });
  }
  toggles.forEach(function (b) {
    b.addEventListener('click', function () { setMenu(menu.hidden); });
  });
  backdrop.addEventListener('click', function () { setMenu(false); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) setMenu(false); });

  // Compact sticky bar once the header scrolls away (mobile/tablet only via lg:hidden)
  var wasSticky = false;
  function onScroll() {
    var isSticky = window.scrollY > HEADER_H;
    sticky.hidden = !isSticky;
    menu.classList.toggle('top-12', isSticky);
    menu.classList.toggle('top-[145px]', !isSticky);
    if (!menu.hidden && !(wasSticky && isSticky)) setMenu(false);
    wasSticky = isSticky;
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---------- Language dropdowns ----------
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
  // Picking a language only updates the dropdowns (no navigation)
  var LANG_KEY = 'secret-santa-lang';
  function setLang(code) {
    var opt = document.querySelector('[data-lang="' + code + '"]');
    if (!opt) return;
    var label = opt.textContent;
    langBtns.forEach(function (b) {
      var span = b.querySelector('span');
      if (span) span.textContent = label;
    });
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
      e.preventDefault();
      e.stopPropagation();
      setLang(o.getAttribute('data-lang'));
      closeLangs(null);
      langBtns.forEach(function (b) { b.classList.remove('lang-open'); });
    });
  });
  try { var saved = localStorage.getItem(LANG_KEY); if (saved) setLang(saved); } catch (e) {}

  document.addEventListener('click', function () { closeLangs(null); langBtns.forEach(function (b) { b.classList.remove('lang-open'); }); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeLangs(null); setMenu(false); }
  });

  // ---------- Anonymous message ----------
  var anonBtn = document.getElementById('anon-btn');
  var anonPanel = document.getElementById('anon-panel');
  if (anonBtn && anonPanel) {
    anonBtn.addEventListener('click', function () {
      anonPanel.hidden = !anonPanel.hidden;
      if (!anonPanel.hidden) {
        var isMobile = window.matchMedia('(pointer: coarse)').matches;
        // Desktop: just focus the field, never scroll the page
        if (!isMobile) {
          anonMsg.focus({ preventScroll: true });
          return;
        }
        var label = document.querySelector('label[for="anon-message"]');
        // Put the "Your message" label at the top of the visible area, below the
        // fixed mobile top bar. Uses instant scrolling: on mobile a smooth scroll gets
        // cancelled by the browser's own "scroll focused input into view".
        var pinLabel = function () {
          if (!label || anonPanel.hidden) return;
          var vv = window.visualViewport;
          var viewTop = vv ? vv.offsetTop : 0; // iOS: visible area can be offset while the keyboard is open
          var headerH = 0;
          document.querySelectorAll('.fixed.top-0').forEach(function (el) {
            var r = el.getBoundingClientRect();
            if (r.height && r.top <= 0) headerH = Math.max(headerH, r.bottom);
          });
          var delta = label.getBoundingClientRect().top - Math.max(viewTop, headerH) - 8;
          if (Math.abs(delta) > 1) window.scrollBy(0, delta);
        };
        // Focus must stay synchronous inside the click, or iOS won't open the keyboard
        anonMsg.focus({ preventScroll: true });
        // Wait until the newly shown panel has actually been rendered before scrolling
        requestAnimationFrame(function () { requestAnimationFrame(pinLabel); });
        setTimeout(pinLabel, 250);
        setTimeout(pinLabel, 600); // again once the keyboard animation has finished
        // The keyboard resizes the visible area in steps; follow it for a moment
        var vv = window.visualViewport;
        if (vv) {
          vv.addEventListener('resize', pinLabel);
          setTimeout(function () { vv.removeEventListener('resize', pinLabel); }, 1500);
        }
      }
    });

    var anonSend = document.getElementById('anon-send');
    var anonMsg = document.getElementById('anon-message');
    var anonNote = document.getElementById('anon-note');
    var SEND_LABEL = anonSend.innerHTML;
    var SPINNER = '<svg class="btn-spinner animate-spin" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="4" opacity=".25"/>' +
      '<path d="M22 12a10 10 0 0 0-10-10" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';

    // API endpoint: SERVER_URL from js/config.js (generated from .env), same origin if empty
    var API_URL = (window.SANTA_SERVER_URL || '') + '/api/messages';

    // Sends the message together with the page's query params (email, name, wish). Must return a Promise.
    function sendAnonymousMessage(message) {
      var params = new URLSearchParams(window.location.search);
      return fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: message,
          // Fall back to the email remembered from an earlier visit, in case the
          // link was opened without its ?email= query (some mail apps drop it).
          email: (params.get('email') || storedEmail() || '').trim(),
          name: params.get('name') || '',
          wish: params.getAll('wish')
        })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (!res.ok) throw new Error((body && body.error) || ('HTTP ' + res.status));
          return body;
        });
      });
    }

    function storedEmail() {
      try { return localStorage.getItem('secret-santa-email') || ''; } catch (e) { return ''; }
    }

    // ---------- Result popup (success / rejected) ----------
    var popup = null;
    var popupReturnFocus = null;
    function closePopup() {
      if (!popup || popup.hidden) return;
      popup.hidden = true;
      document.removeEventListener('keydown', onPopupKey);
      if (popupReturnFocus) popupReturnFocus.focus({ preventScroll: true });
    }
    function onPopupKey(e) {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); closePopup(); }
    }
    function showPopup(kind, title, text, returnFocus) {
      if (!popup) {
        popup = document.createElement('div');
        popup.className = 'santa-popup';
        popup.innerHTML =
          '<div class="santa-popup__card" role="alertdialog" aria-modal="true" aria-labelledby="santa-popup-title" aria-describedby="santa-popup-text">' +
            '<div class="santa-popup__icon" aria-hidden="true"></div>' +
            '<h3 id="santa-popup-title" class="santa-popup__title"></h3>' +
            '<p id="santa-popup-text" class="santa-popup__text"></p>' +
            '<button type="button" class="btn btn-primary santa-popup__ok">OK</button>' +
          '</div>';
        // Click on the dimmed backdrop (not the card) closes it
        popup.addEventListener('click', function (e) { if (e.target === popup) closePopup(); });
        popup.querySelector('.santa-popup__ok').addEventListener('click', closePopup);
        document.body.appendChild(popup);
      }
      popup.classList.toggle('santa-popup--error', kind === 'error');
      popup.querySelector('.santa-popup__icon').textContent = kind === 'error' ? '!' : '\u2713';
      popup.querySelector('.santa-popup__title').textContent = title; // textContent: never HTML
      popup.querySelector('.santa-popup__text').textContent = text;
      popupReturnFocus = returnFocus || null;
      popup.hidden = false;
      document.addEventListener('keydown', onPopupKey);
      popup.querySelector('.santa-popup__ok').focus({ preventScroll: true });
    }

    anonSend.addEventListener('click', function () {
      var message = anonMsg.value.trim();
      if (!message) {
        anonNote.hidden = false;
        anonNote.textContent = 'Please write a message first.';
        anonMsg.focus();
        return;
      }
      if (anonSend.disabled) return;
      anonNote.hidden = true;
      anonSend.disabled = true;
      anonMsg.disabled = true;
      anonSend.setAttribute('aria-busy', 'true');
      anonSend.innerHTML = SPINNER + SEND_LABEL;

      sendAnonymousMessage(message).then(function () {
        anonMsg.value = '';
        anonPanel.hidden = true;
        showPopup('success', 'Message sent!', 'Your Secret Santa buddy will get your anonymous message.', anonBtn);
      }).catch(function (err) {
        // Show the real reason (e.g. "A valid email is required." or a network error)
        var reason = (err && err.message) || 'Unknown error';
        if (/failed to fetch|networkerror|load failed/i.test(reason)) {
          reason = 'Could not reach the server. Check your connection.';
        }
        showPopup('error', 'Message not sent', reason + ' Please try again.', anonMsg);
      }).then(function () {
        anonSend.disabled = false;
        anonMsg.disabled = false;
        anonSend.removeAttribute('aria-busy');
        anonSend.innerHTML = SEND_LABEL;
      });
    });
  }

  // ---------- Own wishlist (server-backed, keyed by email) ----------
  // The email (and name) come from ?email=...&name=... in the link we email out.
  // We remember them so the list stays server-backed on later visits too; only a
  // browser that has never seen an email falls back to localStorage.
  var KEY = 'secret-santa-wishlist';
  var EMAIL_KEY = 'secret-santa-email';
  var NAME_KEY = 'secret-santa-name';
  var ownParams = new URLSearchParams(window.location.search);
  var ownEmail = (ownParams.get('email') || '').trim();
  var ownName = (ownParams.get('name') || '').trim();
  try {
    if (ownEmail) {
      localStorage.setItem(EMAIL_KEY, ownEmail);
      if (ownName) localStorage.setItem(NAME_KEY, ownName);
    } else {
      ownEmail = (localStorage.getItem(EMAIL_KEY) || '').trim();
      ownName = (localStorage.getItem(NAME_KEY) || '').trim();
    }
  } catch (e) {}
  var WISH_API = (window.SANTA_SERVER_URL || '') + '/api/wishlist';
  var list = document.getElementById('own-items');
  var empty = document.getElementById('own-empty');
  var input = document.getElementById('wish-input');
  var addBtn = document.getElementById('wish-add');
  var items = [];
  try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { items = []; }

  // Persist the list: to the server when we know the email, otherwise locally.
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
    if (ownEmail) {
      fetch(WISH_API + '/' + encodeURIComponent(ownEmail), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wish: items, name: ownName })
      }).catch(function () { /* UI already updated; ignore transient errors */ });
    }
  }

  // Load the saved list from the server (overrides the local cache).
  function loadWishlist() {
    if (!ownEmail) return;
    fetch(WISH_API + '/' + encodeURIComponent(ownEmail), { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.wish)) { items = data.wish; render(); }
      })
      .catch(function () { /* keep whatever we have locally */ });
  }
  function render() {
    list.innerHTML = '';
    items.forEach(function (text, i) {
      var row = document.createElement('div');
      row.className = 'wish-item';
      var span = document.createElement('span');
      span.textContent = text;
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'wish-remove';
      del.setAttribute('aria-label', 'Remove "' + text + '"');
      del.innerHTML = '&times;';
      del.addEventListener('click', function () { items.splice(i, 1); save(); render(); });
      row.appendChild(span);
      row.appendChild(del);
      list.appendChild(row);
    });
    empty.hidden = items.length > 0;
  }
  function add() {
    var v = input.value.trim();
    if (!v) { input.focus(); return; }
    items.push(v);
    input.value = '';
    save();
    render();
  }
  addBtn.addEventListener('click', add);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') add(); });
  render();
  loadWishlist();

  // ---------- Static snow dots behind the content (original: 200 flakes in .randomSnowBG) ----------
  function sprinkleSnow(count, selector) {
    var box = document.querySelector(selector);
    if (!box) return;
    var rect = box.getBoundingClientRect();
    for (var i = 0; i < count; i++) {
      var flake = document.createElement('div');
      flake.className = 'snowflake';
      var size = Math.floor(10 * Math.random()) + 7;
      flake.style.width = size + 'px';
      flake.style.height = size + 'px';
      flake.style.left = (Math.random() * window.innerWidth - rect.left) + 'px';
      flake.style.top = (size / 2 + Math.random() * (box.clientHeight - size)) + 'px';
      box.appendChild(flake);
    }
  }
  sprinkleSnow(200, '.randomSnowBG');

  // ---------- Animated falling snow in the header (canvas, 3 tiled layers) ----------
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

  // Same behaviour as the original: skip for reduced-motion users, start when idle or on first interaction
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var started = false;
    var go = function () {
      if (started) return;
      started = true;
      startHeaderSnow();
    };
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
