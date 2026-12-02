// SpendTrack -- shared trip guest page. Deliberately standalone: no personal-finance code,
// no bank parsing, no auth, nothing from app.js. A friend here never gets a Supabase account --
// every call below goes through a token-checked Postgres function (see
// supabase/kharcha_trip_sharing_v1.sql), never a direct table read/write.
(function () {
  'use strict';

  var CFG = window.KHARCHA_CONFIG || null;
  var params = new URLSearchParams(location.search);
  var token = (params.get('t') || '').trim();
  try {
    if (token) localStorage.setItem('kharcha_trip_last', token);
    else token = (localStorage.getItem('kharcha_trip_last') || '').trim();
  } catch (e) {}
  var urlUpi = (params.get('u') || '').trim();
  // iPhone: an app added to the Home Screen has its own storage, apart from Safari's, so it would not
  // know who you are. The install guide puts your guest code in the address (?g=) just before you add
  // it; the Home Screen app starts from that address and recognises you without joining again.
  var urlGuest = (params.get('g') || '').trim();
  // The organiser's UPI ID comes from the trip itself (trip_member_upis, set by the organiser's app). A UPI
  // ID in an old link (?u=) is used only for this trip, only if it looks like one, and only until the
  // trip's own copy arrives — it is never written where the main app keeps UPI IDs. (Audit H2.)
  var linkOwnerUpi = /^[a-z0-9._-]{2,64}@[a-z][a-z0-9.-]{1,30}$/i.test(urlUpi) ? urlUpi : '';
  // UPI IDs remembered on this device are kept per trip, so one trip's link can't change another's.
  function vpaKey(name) { return 'kharcha_trip_vpa_' + token + '_' + canonicalTripName(name).toLowerCase(); }
  var app = document.getElementById('app');

  // "Sanjeev", "Sanjeev Yadav", and "Me" are the same person (trip owner/organizer).
  function canonicalTripName(name) {
    if (!name) return '';
    var s = String(name).trim();
    var low = s.toLowerCase();
    if (low === 'me' || low === 'me (you)' || low.startsWith('me (') ||
        low === 'sanjeev' || low === 'sanjeev yadav' || low === 'sanjeev  yadav') {
      return 'Sanjeev Yadav';
    }
    return s;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function money(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }
  // Same destination-art generator as the main app's Trips view (duplicated here rather than
  // shared, on purpose -- this page loads nothing from app.js). Picks a themed gradient + tiny
  // inline-SVG illustration from the trip's name (mountains, beach, desert/heritage, city...),
  // with a generic travel scene as the fallback.
  function getTripTheme(tripName) {
    var raw = (tripName || '').trim();
    var s = raw.toLowerCase();
    var theme = {
      tag: '✈️ Travel & Adventure',
      place: raw || 'Explore the World',
      art: '<svg viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="100%" stop-color="#0F172A"/></linearGradient></defs>' +
        '<rect width="400" height="190" fill="url(#g-sky)"/>' +
        '<circle cx="340" cy="40" r="18" fill="#F8FAFC" opacity="0.3"/>' +
        '<path d="M0,190 L40,135 L85,190 L130,120 L175,190 L240,105 L300,190 L350,128 L400,190 Z" fill="#334155" opacity="0.5"/>' +
        '</svg>'
    };
    if (!raw) return theme;

    if (s.includes('manali') || s.includes('kasol') || s.includes('rohtang') || s.includes('spiti') ||
        s.includes('ladakh') || s.includes('leh') || s.includes('shimla') || s.includes('kullu') ||
        s.includes('himachal') || s.includes('uttarakhand') || s.includes('kedarnath') || s.includes('rishikesh') ||
        s.includes('kashmir') || s.includes('gulmarg') || s.includes('mountain') || s.includes('hill') ||
        s.includes('trek') || s.includes('hike') || s.includes('snow') || s.includes('camp')) {
      theme.tag = '🏔️ Himalayas Expedition';
      theme.place = raw;
      theme.art = '<svg viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<linearGradient id="mt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#082F49"/><stop offset="60%" stop-color="#0C4A6E"/><stop offset="100%" stop-color="#0284C7"/></linearGradient>' +
        '</defs>' +
        '<rect width="400" height="190" fill="url(#mt-sky)"/>' +
        '<circle cx="340" cy="38" r="17" fill="#FEF08A" opacity="0.85"/>' +
        '<path d="M20,190 L80,65 L140,190 Z" fill="#38BDF8" opacity="0.35"/>' +
        '<path d="M80,65 L98,95 L80,88 L62,95 Z" fill="#FFFFFF" opacity="0.85"/>' +
        '<path d="M110,190 L190,35 L270,190 Z" fill="#0284C7" opacity="0.5"/>' +
        '<path d="M190,35 L212,68 L190,60 L168,68 Z" fill="#FFFFFF" opacity="0.95"/>' +
        '<path d="M240,190 L310,52 L380,190 Z" fill="#0369A1" opacity="0.6"/>' +
        '<path d="M310,52 L328,80 L310,74 L292,80 Z" fill="#FFFFFF" opacity="0.9"/>' +
        '<path d="M-10,190 L50,105 L120,190 Z" fill="#0F172A" opacity="0.8"/>' +
        '<path d="M290,190 L355,98 L410,190 Z" fill="#0F172A" opacity="0.8"/>' +
        '</svg>';
      return theme;
    }

    if (s.includes('goa') || s.includes('gokarna') || s.includes('beach') || s.includes('coast') ||
        s.includes('kerala') || s.includes('pondicherry') || s.includes('bali') || s.includes('maldives') ||
        s.includes('phuket') || s.includes('sea') || s.includes('ocean') || s.includes('island') ||
        s.includes('andaman') || s.includes('alibaug') || s.includes('varkala')) {
      theme.tag = '🏖️ Coastal Getaway';
      theme.place = raw;
      theme.art = '<svg viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="bc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FB923C"/><stop offset="45%" stop-color="#FDE047"/><stop offset="70%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs>' +
        '<rect width="400" height="190" fill="url(#bc-sky)"/>' +
        '<circle cx="200" cy="80" r="26" fill="#FEF08A" opacity="0.95"/>' +
        '<path d="M0,115 L400,115 L400,190 L0,190 Z" fill="#0284C7" opacity="0.65"/>' +
        '<path d="M0,132 C60,128 120,136 180,132 C240,128 300,136 360,132 C380,130 395,131 400,132 L400,190 L0,190 Z" fill="#0369A1" opacity="0.8"/>' +
        '<path d="M30,190 Q36,140 48,112" stroke="#78350F" stroke-width="5" fill="none"/>' +
        '<path d="M48,112 Q20,108 12,124 M48,112 Q32,96 30,82 M48,112 Q55,92 66,84 M48,112 Q68,100 78,112 M48,112 Q58,124 52,136" stroke="#15803D" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '</svg>';
      return theme;
    }

    if (s.includes('jaipur') || s.includes('udaipur') || s.includes('jaisalmer') || s.includes('jodhpur') ||
        s.includes('rajasthan') || s.includes('desert') || s.includes('dubai') || s.includes('safari') ||
        s.includes('palace') || s.includes('fort') || s.includes('agra')) {
      theme.tag = '🏰 Heritage & Royal';
      theme.place = raw;
      theme.art = '<svg viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="ds-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#C2410C"/><stop offset="50%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#FCD34D"/></linearGradient></defs>' +
        '<rect width="400" height="190" fill="url(#ds-sky)"/>' +
        '<circle cx="320" cy="48" r="22" fill="#FFFBEB" opacity="0.9"/>' +
        '<path d="M0,190 L0,150 L40,150 L40,135 C40,120 55,120 55,135 L55,150 L90,150 L90,110 C90,90 110,90 110,110 L110,150 L160,150 L160,128 C160,110 175,110 175,128 L175,150 L220,150 L220,190 Z" fill="#78350F" opacity="0.6"/>' +
        '<path d="M0,190 Q100,135 220,165 Q310,185 400,145 L400,190 Z" fill="#B45309" opacity="0.85"/>' +
        '</svg>';
      return theme;
    }

    if (s.includes('mumbai') || s.includes('bangalore') || s.includes('bengaluru') || s.includes('delhi') ||
        s.includes('london') || s.includes('singapore') || s.includes('bangkok') || s.includes('city') ||
        s.includes('urban') || s.includes('tokyo') || s.includes('york')) {
      theme.tag = '🏙️ City Life & Skyline';
      theme.place = raw;
      theme.art = '<svg viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
        '<rect width="400" height="190" fill="#1E1B4B"/>' +
        '<circle cx="340" cy="38" r="16" fill="#E0E7FF" opacity="0.8"/>' +
        '<rect x="20" y="95" width="28" height="95" fill="#4338CA" opacity="0.6"/>' +
        '<rect x="55" y="70" width="35" height="120" fill="#312E81" opacity="0.8"/>' +
        '<rect x="95" y="105" width="25" height="85" fill="#4338CA" opacity="0.7"/>' +
        '<polygon points="135,190 145,55 155,190" fill="#6366F1" opacity="0.5"/>' +
        '<rect x="160" y="78" width="40" height="112" fill="#312E81" opacity="0.9"/>' +
        '<rect x="210" y="52" width="32" height="138" fill="#4338CA" opacity="0.8"/>' +
        '<rect x="250" y="100" width="30" height="90" fill="#312E81" opacity="0.7"/>' +
        '<rect x="290" y="75" width="38" height="115" fill="#4338CA" opacity="0.85"/>' +
        '<rect x="335" y="110" width="45" height="80" fill="#312E81" opacity="0.9"/>' +
        '</svg>';
      return theme;
    }

    return theme;
  }

  /** The welcome banner shown at the top of both the join screen and the trip view. */
  function renderHero(tripName) {
    var theme = getTripTheme(tripName);
    var hero = el('div', 'hero');
    var art = el('div', 'hero-art'); art.innerHTML = theme.art;
    var shade = el('div', 'hero-shade');
    var inner = el('div', 'hero-inner');
    inner.appendChild(el('span', 'hero-tag', theme.tag));
    inner.appendChild(el('h1', 'hero-title', tripName ? 'Welcome to ' + tripName : 'Welcome'));
    inner.appendChild(el('p', 'hero-sub', 'SpendTrack shared trip'));
    hero.appendChild(art); hero.appendChild(shade); hero.appendChild(inner);
    return hero;
  }

  function showError(msg) {
    app.innerHTML = '';
    var box = el('div', 'center');
    box.appendChild(el('div', null, '😕'));
    box.appendChild(el('p', null, msg));
    app.appendChild(box);
  }

  if (!token) { showError('This link is missing its invite code. Ask whoever sent it to resend it.'); return; }

  /* ---------- Installable like a real app ----------
     So a friend doesn't have to keep digging up the WhatsApp message: "Install app" puts this trip on
     their home screen as its own app. The icon reopens straight back to this exact trip (the manifest's
     start_url is this page's own URL, token and all, and the last trip is also remembered on the device),
     and they're still recognized via the guest_token saved in their browser. It is the web page itself,
     so every change made to SpendTrack shows up the next time they open it -- nothing to update or
     download again. */
  var base = location.origin + location.pathname.replace(/[^/]*$/, '');
  (function setupInstallable() {
    var manifest = {
      id: base + 'trip.html#' + token,
      name: 'SpendTrack — Trip',
      short_name: 'Trip',
      description: 'Shared trip spending: see the split, add expenses, settle up.',
      start_url: location.href,
      scope: base,
      display: 'standalone',
      background_color: '#0B1120',
      theme_color: '#0284C7',
      icons: [
        { src: base + 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: base + 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: base + 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    };
    var blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
    var link = document.createElement('link');
    link.rel = 'manifest';
    link.href = URL.createObjectURL(blob);
    document.head.appendChild(link);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(base + 'sw.js').then(function (reg) { return reg.update(); }).catch(function () {}); // shared with the main app; best-effort
    }
  })();

  // An installed trip app can sit open in the background for days. Coming back to it after a while
  // reloads it, so it always shows the latest version of the page (and of the trip), with no update step.
  (function reloadWhenStale() {
    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      var typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000 && !typing && !document.querySelector('.modal-backdrop')) {
        location.reload();
      }
    });
  })();

  var deferredInstallPrompt = null;
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }
  function refreshInstallButtons() {
    var btns = document.querySelectorAll('[data-install-btn]');
    for (var i = 0; i < btns.length; i++) btns[i].textContent = deferredInstallPrompt ? '📲 Install app' : '📲 How to install';
  }
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    deferredInstallPrompt = ev;
    refreshInstallButtons();
  });
  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    try { localStorage.setItem('kharcha_trip_installed', '1'); } catch (e) {}
    var b = document.getElementById('install-banner');
    if (b) b.remove();
  });

  var UA = navigator.userAgent || '';
  var IS_IOS = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var IS_ANDROID = /android/i.test(UA);
  // WhatsApp, Instagram, Facebook... open links in their own browser, which can't install apps.
  var IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Telegram|Snapchat|LinkedInApp|GSA\/|; wv\)/i.test(UA);
  var IS_SAMSUNG = /SamsungBrowser/i.test(UA);

  function openInChromeHref() {
    return 'intent://' + location.host + location.pathname + location.search +
      '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(location.href) + ';end';
  }

  function installSteps() {
    if (IN_APP_BROWSER && IS_ANDROID) return { intro: 'This link opened inside WhatsApp (or another app), which can\'t install apps. Open it in Chrome first:', steps: ['Tap "Open in Chrome" below (or ⋮ → Open in Chrome).', 'Then tap 📲 Install app on the trip page.'], chrome: true };
    if (IN_APP_BROWSER && IS_IOS) return { intro: 'This link opened inside WhatsApp (or another app). Open it in Safari first:', steps: ['Tap ⋯ or the compass icon → Open in Safari.', 'In Safari tap Share (□↑), then "Add to Home Screen", then Add.'] };
    if (IS_IOS) return { intro: 'On iPhone / iPad (free, no App Store needed):', steps: ['Opened from WhatsApp? First tap the compass icon (or ⋯ → Open in Safari) so the page is in Safari.', 'Tap Share (□↑) at the bottom of Safari (top-right in Chrome).', 'Scroll and tap "Add to Home Screen", then Add.', 'Open the new Trip icon: it goes straight to this trip and remembers you.'], ios: true };
    if (IS_SAMSUNG) return { intro: 'In Samsung Internet:', steps: ['Tap ☰ (bottom right).', 'Tap "Add page to" → "Home screen".'] };
    if (IS_ANDROID) return { intro: 'In Chrome:', steps: ['Tap ⋮ (top right).', 'Tap "Install app" or "Add to Home screen".', 'Tap Install. The Trip icon opens straight to this trip.'] };
    return { intro: 'On a computer:', steps: ['Click the install icon at the right end of the address bar (or ⋮ → "Install SpendTrack — Trip").'] };
  }

  // The page's address without the one-time guest code, for copying and sharing.
  function cleanLink() {
    var u = new URL(location.href);
    u.searchParams.delete('g');
    return u.toString();
  }
  var guestInUrlTimer = null;
  function setGuestInUrl(on) {
    try {
      var u = new URL(location.href);
      var m = savedMembership();
      if (on && m && m.guest_token) u.searchParams.set('g', m.guest_token); else u.searchParams.delete('g');
      if (u.toString() !== location.href) history.replaceState(null, '', u.toString());
    } catch (e) {}
  }

  function showInstallGuide() {
    var info = installSteps();
    // iPhone saves the page's current address as the Home Screen app: include who you are, for a while.
    if (info.ios && !isStandalone()) {
      setGuestInUrl(true);
      clearTimeout(guestInUrlTimer);
      guestInUrlTimer = setTimeout(function () { setGuestInUrl(false); }, 10 * 60 * 1000);
    }
    var back = el('div', 'modal-backdrop');
    var box = el('div', 'modal-box');
    box.appendChild(el('p', 'modal-title', '📲 Install the trip app'));
    box.appendChild(el('p', 'modal-sub', info.intro));
    var ol = el('ol');
    ol.style.cssText = 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:0.92rem';
    info.steps.forEach(function (t) { ol.appendChild(el('li', null, t)); });
    box.appendChild(ol);
    var note = el('p', 'modal-sub', 'Free, no Play Store and no account. It updates itself: you never have to install it again.');
    note.style.margin = '0';
    box.appendChild(note);
    var row = el('div', 'modal-btn-row');
    if (info.chrome) {
      var a = el('a', 'btn-upi', 'Open in Chrome');
      a.href = openInChromeHref();
      a.style.flex = '1';
      row.appendChild(a);
    } else {
      var copy = el('button', 'btn-secondary', 'Copy link');
      copy.addEventListener('click', function () {
        var done = function () { copy.textContent = 'Copied ✓'; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cleanLink()).then(done, function () {});
        else { try { prompt('Copy this link:', cleanLink()); } catch (e) {} }
      });
      row.appendChild(copy);
    }
    var close = el('button', 'btn-secondary', 'Close');
    close.addEventListener('click', function () { back.remove(); });
    row.appendChild(close);
    box.appendChild(row);
    back.appendChild(box);
    back.addEventListener('click', function (ev) { if (ev.target === back) back.remove(); });
    document.body.appendChild(back);
  }

  function startInstall() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.finally(function () { deferredInstallPrompt = null; refreshInstallButtons(); });
      return;
    }
    showInstallGuide();
  }

  // "Get the trip app" banner, right under the trip's header so nobody misses it. Not shown once it runs
  // as the installed app. "Not now" hides it for a few days, leaving a small Install link in its place.
  function renderInstallBanner() {
    if (isStandalone()) return null;
    var snoozed = false;
    try { snoozed = Date.now() - Number(localStorage.getItem('kharcha_trip_install_snooze') || 0) < 3 * 24 * 3600 * 1000; } catch (e) {}
    if (snoozed) {
      var small = el('button', 'btn-ghost-sm', '📲 Install trip app');
      small.style.cssText = 'display:block;margin:-6px 0 14px auto';
      small.addEventListener('click', startInstall);
      return small;
    }
    var card = el('div', 'card install-banner');
    card.id = 'install-banner';
    card.appendChild(el('p', 'install-title', '📲 Get the trip app'));
    card.appendChild(el('p', 'install-sub', 'One tap from your home screen, straight to this trip. Always up to date: no Play Store, nothing to download again.'));
    var row = el('div', 'install-actions');
    var btn = el('button', 'primary', '📲 Install app');
    btn.setAttribute('data-install-btn', '1');
    btn.addEventListener('click', startInstall);
    var later = el('button', 'btn-secondary', 'Not now');
    later.addEventListener('click', function () {
      try { localStorage.setItem('kharcha_trip_install_snooze', String(Date.now())); } catch (e) {}
      var repl = renderInstallBanner();
      if (repl) card.replaceWith(repl); else card.remove();
    });
    row.appendChild(btn); row.appendChild(later);
    card.appendChild(row);
    setTimeout(refreshInstallButtons, 0);
    return card;
  }
  if (!CFG || !window.supabase) { showError('Could not load SpendTrack. Check your connection and reload.'); return; }

  var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  var storeKey = 'kharcha_guest_' + token;

  function savedMembership() {
    try { return JSON.parse(localStorage.getItem(storeKey) || 'null'); } catch (e) { return null; }
  }
  function saveMembership(m) {
    try { localStorage.setItem(storeKey, JSON.stringify(m)); } catch (e) {}
  }

  function join(displayName, existingGuestToken) {
    return sb.rpc('trip_join', {
      p_invite_token: token,
      p_display_name: displayName || null,
      p_existing_guest_token: existingGuestToken || null
    }).then(function (res) {
      if (res.error) throw res.error;
      var row = res.data && res.data[0];
      if (!row) throw new Error('Could not join this trip.');
      return row;
    });
  }

  // v163: enter as a name on the trip (an existing friend gets their own membership back on this device)
  function joinAs(displayName) {
    return sb.rpc('trip_join_as', { p_invite_token: token, p_display_name: displayName }).then(function (res) {
      if (res.error) {
        // a database without trip_join_as yet: fall back to the old join (works for new names)
        if (/trip_join_as|function .* does not exist|PGRST202/i.test((res.error.message || '') + (res.error.code || ''))) return join(displayName, null);
        throw res.error;
      }
      var row = res.data && res.data[0];
      if (!row) throw new Error('Could not join this trip.');
      return row;
    });
  }
  // The names to offer on "Who are you?": everyone already on the trip, plus the friends the organiser listed in the link.
  function tripNames() {
    var fromLink = (new URLSearchParams(window.location.search).get('f') || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var add = function (list, n) {
      n = String(n || '').trim();
      if (!n || canonicalTripName(n).toLowerCase() === OWNER_KEY) return;
      if (!list.some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) list.push(n);
    };
    return sb.rpc('trip_member_names', { p_invite_token: token }).then(function (res) {
      var names = [];
      if (!res.error && res.data) res.data.forEach(function (r) { add(names, r.member_name); });
      fromLink.forEach(function (n) { add(names, n); });
      return names;
    }, function () { var names = []; fromLink.forEach(function (n) { add(names, n); }); return names; });
  }

  var UPI_RE = /^[a-z0-9._-]{2,64}@[a-z][a-z0-9.-]{1,30}$/i;
  function setMyUpi(upi) {
    var m = savedMembership();
    if (!m || !m.guest_token) return Promise.resolve();
    return sb.rpc('trip_set_my_upi', { p_invite_token: token, p_guest_token: m.guest_token, p_upi: upi || null })
      .then(function (res) {
        if (res.error) throw res.error;
        m.upi = upi || ''; saveMembership(m);
        try { if (upi) localStorage.setItem(vpaKey(m.display_name), upi); } catch (e) {}
      });
  }
  // Everyone's saved UPI ids, so "Pay via UPI" is prefilled for each person.
  var memberUpis = {};
  var OWNER_KEY = canonicalTripName('me').toLowerCase();
  function syncMemberUpis() {
    return sb.rpc('trip_member_upis', { p_invite_token: token }).then(function (res) {
      if (res.error || !res.data) return;
      try {
        res.data.forEach(function (r) {
          if (!r.upi) return;
          // The organiser's ID only from the organiser's row; a guest who calls himself the organiser's
          // name can't replace it (the server also refuses such names now).
          if (r.is_owner) { memberUpis[OWNER_KEY] = r.upi; return; }
          var key = canonicalTripName(r.member_name).toLowerCase();
          if (key === OWNER_KEY) return;
          memberUpis[key] = r.upi;
          localStorage.setItem(vpaKey(r.member_name), r.upi);
        });
        // Remember this guest's own UPI on this device too, so they never re-enter it.
        var m = savedMembership();
        if (m && m.display_name) {
          var mine = memberUpis[canonicalTripName(m.display_name).toLowerCase()];
          if (mine && m.upi !== mine) { m.upi = mine; saveMembership(m); }
        }
      } catch (e) {}
    }, function () {});
  }

  // v163: "Who are you?" -- tap your name and you are in. Typing a name stays available for anyone not listed.
  function renderJoinForm(tripName) {
    app.innerHTML = '';
    app.appendChild(renderHero(tripName));
    var card = el('div', 'card who-card');
    card.appendChild(el('h2', 'who-h', 'Who are you?'));
    card.appendChild(el('p', 'sub', 'Tap your name to see what has been spent and add what you paid.'));
    var grid = el('div', 'who-grid'); grid.appendChild(el('p', 'sub', 'Loading names…'));
    card.appendChild(grid);
    var err = el('p', 'err'); err.hidden = true; card.appendChild(err);
    var other = el('button', 'who-other', 'Someone else? Type your name'); other.type = 'button';
    other.addEventListener('click', function () { renderTypeNameForm(tripName); });
    card.appendChild(other);
    app.appendChild(card);
    var joinBanner = renderInstallBanner();   // after the names: picking your name comes first
    if (joinBanner) app.appendChild(joinBanner);
    tripNames().then(function (names) {
      grid.innerHTML = '';
      if (!names.length) { renderTypeNameForm(tripName); return; }
      names.forEach(function (n) {
        var b = el('button', 'who-btn'); b.type = 'button';
        var av = el('span', 'who-av', n.trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase());
        b.appendChild(av); b.appendChild(el('span', 'who-n', n));
        b.addEventListener('click', function () {
          Array.prototype.forEach.call(grid.querySelectorAll('button'), function (x) { x.disabled = true; });
          b.classList.add('busy'); err.hidden = true;
          joinAs(n).then(function (row) {
            saveMembership({ guest_token: row.guest_token, display_name: row.display_name });
            renderTrip(row.trip_name);
          }).catch(function (e) {
            err.textContent = (e && e.message) || 'Could not open the trip. Try again.'; err.hidden = false;
            b.classList.remove('busy');
            Array.prototype.forEach.call(grid.querySelectorAll('button'), function (x) { x.disabled = false; });
          });
        });
        grid.appendChild(b);
      });
    });
  }

  function renderTypeNameForm(tripName) {
    app.innerHTML = '';
    app.appendChild(renderHero(tripName));
    var joinBanner = renderInstallBanner();
    if (joinBanner) app.appendChild(joinBanner);
    var card = el('div', 'card');
    card.appendChild(el('p', 'sub', "Enter your name to see what's been spent and add your own."));
    var field = el('div', 'field');
    var label = el('label', null, 'Your name');
    var input = el('input'); input.placeholder = 'e.g. Rohit'; input.maxLength = 40;
    field.appendChild(label); field.appendChild(input);
    card.appendChild(field);
    var ufield = el('div', 'field');
    var ulabel = el('label', null, 'Your UPI ID (optional, so friends can pay you)');
    var uinput = el('input'); uinput.placeholder = 'e.g. rohit@okhdfcbank'; uinput.maxLength = 80;
    uinput.setAttribute('autocapitalize', 'none'); uinput.setAttribute('autocomplete', 'off');
    ufield.appendChild(ulabel); ufield.appendChild(uinput);
    card.appendChild(ufield);
    var err = el('p', 'err'); err.hidden = true;
    var btn = el('button', 'primary', 'Join trip');
    btn.addEventListener('click', function () {
      var name = input.value.trim();
      if (!name) { err.textContent = 'Enter your name.'; err.hidden = false; return; }
      var upi = uinput.value.trim();
      if (upi && !UPI_RE.test(upi)) { err.textContent = 'That UPI ID looks wrong (like name@bank). Fix it or leave it empty.'; err.hidden = false; return; }
      btn.disabled = true; err.hidden = true;
      joinAs(name).then(function (row) {
        saveMembership({ guest_token: row.guest_token, display_name: row.display_name });
        if (upi) setMyUpi(upi).catch(function () {});
        renderTrip(row.trip_name);
      }).catch(function (e) {
        err.textContent = (e && e.message) || 'Could not join. Try again.';
        err.hidden = false;
        btn.disabled = false;
      });
    });
    // A returning friend on a new phone/browser: typing their name brings back the UPI ID they saved before.
    syncMemberUpis().then(function () {
      var fill = function () {
        if (uinput.value.trim()) return;
        var u = memberUpis[canonicalTripName(input.value.trim()).toLowerCase()];
        if (u) uinput.value = u;
      };
      input.addEventListener('input', fill); fill();
    });
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') btn.click(); });
    card.appendChild(err); card.appendChild(btn);
    var back = el('button', 'who-other', '← Back to names'); back.type = 'button';
    back.addEventListener('click', function () { renderJoinForm(tripName); });
    card.appendChild(back);
    app.appendChild(card);
    input.focus();
  }

  function getSavedVpa(personName) {
    try {
      var norm = canonicalTripName(personName).toLowerCase();
      if (norm === OWNER_KEY) return memberUpis[OWNER_KEY] || localStorage.getItem(vpaKey(personName)) || linkOwnerUpi || '';
      return memberUpis[norm] || localStorage.getItem(vpaKey(personName)) || '';
    } catch (e) { return ''; }
  }

  function isTripSettlementEntry(e) {
    if (!e) return false;
    var KL = window.KharchaLedger;
    if (KL && typeof KL.isTripSettlement === 'function') return KL.isTripSettlement(e);
    if (e.isSettlement === true) return true;
    var s = (typeof e === 'string' ? e : (e.label || '') + ' ' + (e.desc || '') + ' ' + (e.description || '')).toLowerCase();
    return s.includes('[settlement]') || s.includes('🤝 settlement') || s.includes('settlement payment') || s.includes('settle up');
  }

  function recordGuestSettlement(toPerson, paidAmount, tripName) {
    var membership = savedMembership();
    var myName = (membership && membership.display_name ? membership.display_name.trim() : 'Guest');
    var desc = '🤝 Settlement: ' + myName + ' paid ' + toPerson + ' [Settlement]';
    return sb.rpc('trip_add_expense', {
      p_invite_token: token,
      p_guest_token: (membership && membership.guest_token) || null,
      p_amount: Number(paidAmount),
      p_description: desc,
      p_split_among: [toPerson]
    }).then(function (res) {
      if (res && res.error) throw res.error;
      sessionStorage.removeItem('kharcha_pending_settlement');
      return res;
    });
  }

  function showPendingSettlementPrompt(pend, onSettledCallback) {
    if (!pend || !pend.to || !pend.amount) return;
    if (document.getElementById('pending-settle-modal') || document.getElementById('upi-modal-root')) return;

    var backdrop = el('div', 'modal-backdrop');
    backdrop.id = 'pending-settle-modal';
    var box = el('div', 'modal-box');

    var title = el('h2', 'modal-title', '💸 Complete Settlement?');
    var sub = el('p', 'modal-sub', 'Did you pay ' + money(pend.amount) + ' to ' + pend.to + '?');
    var note = el('p', null, 'Recording this will automatically deduct ' + money(pend.amount) + ' from what you owe, updating balances for everyone immediately.');
    note.style.fontSize = '0.85rem';
    note.style.color = 'var(--muted)';
    note.style.margin = '0 0 16px';

    var btnConfirm = el('button', 'btn-upi', '✅ Yes, Record Payment (' + money(pend.amount) + ')');
    btnConfirm.style.width = '100%';
    btnConfirm.style.background = '#10B981';
    btnConfirm.style.color = '#fff';

    var btnCancel = el('button', 'btn-secondary', 'No / Skip');
    btnCancel.style.width = '100%';

    btnConfirm.addEventListener('click', function () {
      btnConfirm.disabled = true;
      btnConfirm.textContent = 'Updating…';
      recordGuestSettlement(pend.to, pend.amount, pend.tripName).then(function () {
        sessionStorage.removeItem('kharcha_pending_settlement');
        backdrop.remove();
        if (typeof onSettledCallback === 'function') onSettledCallback();
      }).catch(function () {
        sessionStorage.removeItem('kharcha_pending_settlement');
        backdrop.remove();
      });
    });

    btnCancel.addEventListener('click', function () {
      sessionStorage.removeItem('kharcha_pending_settlement');
      backdrop.remove();
    });

    box.appendChild(title);
    box.appendChild(sub);
    box.appendChild(note);
    box.appendChild(btnConfirm);
    box.appendChild(btnCancel);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);
  }

  function showUpiModal(personName, amount, tripName, onSettledCallback) {
    var existingModal = document.getElementById('upi-modal-root');
    if (existingModal) existingModal.remove();

    var savedVpa = getSavedVpa(personName);

    var backdrop = el('div', 'modal-backdrop');
    backdrop.id = 'upi-modal-root';

    var box = el('div', 'modal-box');

    var title = el('h2', 'modal-title', '⚡ Pay via UPI');
    var sub = el('p', 'modal-sub', 'Paying ' + personName);

    var amtField = el('div', 'field');
    var amtLabel = el('label', null, 'Amount to pay (₹)');
    var amtInput = el('input');
    amtInput.type = 'number';
    amtInput.inputMode = 'decimal';
    amtInput.value = Number(amount || 0);
    amtField.appendChild(amtLabel);
    amtField.appendChild(amtInput);

    var field = el('div', 'field');
    var label = el('label', null, personName + "'s UPI ID / VPA");
    var input = el('input');
    input.placeholder = 'e.g. name@okhdfcbank or 98xxxxxx@upi';
    input.value = savedVpa || '';
    input.autocomplete = 'off';
    field.appendChild(label);
    field.appendChild(input);

    var statusMsg = el('p', 'err');
    statusMsg.style.margin = '0';
    statusMsg.hidden = true;

    var btnPay = el('button', 'btn-upi', '🚀 Open UPI App (GPay / PhonePe / Paytm)');
    btnPay.style.width = '100%';
    btnPay.style.padding = '12px 16px';
    btnPay.style.fontSize = '0.96rem';

    var btnRecordDirect = el('button', 'btn-secondary', '🤝 Record payment without UPI');
    btnRecordDirect.style.width = '100%';
    btnRecordDirect.style.margin = '4px 0 0';

    var btnCopy = el('button', 'btn-secondary', '📋 Copy UPI Link');
    var btnCancel = el('button', 'btn-secondary', 'Cancel');

    var btnRow = el('div', 'modal-btn-row');
    btnRow.appendChild(btnCopy);
    btnRow.appendChild(btnCancel);

    function showConfirmationStep(payAmount) {
      box.innerHTML = '';
      var cTitle = el('h2', 'modal-title', '💸 Confirm Payment');
      var cSub = el('p', 'modal-sub', 'Did you complete the payment of ' + money(payAmount) + ' to ' + personName + '?');
      var cNote = el('p', null, 'Recording this will automatically deduct ' + money(payAmount) + ' from what you owe, updating balances on all phones immediately.');
      cNote.style.fontSize = '0.85rem';
      cNote.style.color = 'var(--muted)';
      cNote.style.margin = '0 0 16px';

      var cErr = el('p', 'err'); cErr.hidden = true;

      var btnConfirm = el('button', 'btn-upi', '✅ Yes, Record Payment (' + money(payAmount) + ')');
      btnConfirm.style.width = '100%';
      btnConfirm.style.padding = '12px 16px';
      btnConfirm.style.background = '#10B981';
      btnConfirm.style.color = '#fff';
      btnConfirm.style.border = 'none';

      var btnNotYet = el('button', 'btn-secondary', 'Not yet / Cancel');
      btnNotYet.style.width = '100%';

      btnConfirm.addEventListener('click', function () {
        btnConfirm.disabled = true;
        btnConfirm.textContent = 'Updating ledger…';
        recordGuestSettlement(personName, payAmount, tripName).then(function () {
          backdrop.remove();
          if (typeof onSettledCallback === 'function') onSettledCallback();
        }).catch(function (err) {
          cErr.textContent = (err && err.message) || 'Could not save payment. Please try again.';
          cErr.hidden = false;
          btnConfirm.disabled = false;
          btnConfirm.textContent = 'Retry Recording Payment';
        });
      });

      btnNotYet.addEventListener('click', function () {
        backdrop.remove();
      });

      box.appendChild(cTitle);
      box.appendChild(cSub);
      box.appendChild(cNote);
      box.appendChild(cErr);
      box.appendChild(btnConfirm);
      box.appendChild(btnNotYet);
    }

    function triggerPay(vpa) {
      var payAmount = parseFloat(amtInput.value);
      if (!payAmount || payAmount <= 0) {
        statusMsg.textContent = 'Please enter a valid amount.';
        statusMsg.hidden = false;
        amtInput.focus();
        return;
      }
      if (!vpa || !vpa.trim()) {
        statusMsg.textContent = 'Please enter a valid UPI ID (e.g. name@okhdfcbank).';
        statusMsg.hidden = false;
        input.focus();
        return;
      }
      var cleanVpa = vpa.trim();
      try { localStorage.setItem(vpaKey(personName), cleanVpa); } catch (e) {} // this trip only

      var membership = savedMembership();
      var myName = (membership && membership.display_name ? membership.display_name.trim() : 'Guest');
      try {
        sessionStorage.setItem('kharcha_pending_settlement', JSON.stringify({
          from: myName,
          to: personName,
          amount: payAmount,
          tripName: tripName,
          ts: Date.now()
        }));
      } catch (e) {}

      var KL = window.KharchaLedger;
      var note = (tripName || 'Trip') + ' settlement';
      var link = (KL && KL.upiPayLink) ?
        KL.upiPayLink(cleanVpa, personName, payAmount, note) :
        'upi://pay?pa=' + encodeURIComponent(cleanVpa) + '&pn=' + encodeURIComponent(personName) + '&am=' + Number(payAmount).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent(note);

      // 1. If inside native SpendTrack Android App with native bridge
      if (window.KharchaNative && typeof window.KharchaNative.payUpi === 'function') {
        window.KharchaNative.payUpi(cleanVpa, personName, String(payAmount), note);
        showConfirmationStep(payAmount);
        return;
      }

      // 2. Open UPI link in browser
      var opened = false;
      try {
        var a = document.createElement('a');
        a.href = link;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        opened = true;
        setTimeout(function () {
          try { document.body.removeChild(a); } catch (e) {}
        }, 500);
      } catch (err) {}
      if (!opened) {
        try { window.location.href = link; } catch (e) {}
      }
      showConfirmationStep(payAmount);
    }

    btnPay.addEventListener('click', function () {
      triggerPay(input.value);
    });

    btnRecordDirect.addEventListener('click', function () {
      var payAmount = parseFloat(amtInput.value);
      if (!payAmount || payAmount <= 0) {
        statusMsg.textContent = 'Please enter a valid amount.';
        statusMsg.hidden = false;
        amtInput.focus();
        return;
      }
      showConfirmationStep(payAmount);
    });

    btnCopy.addEventListener('click', function () {
      var payAmount = parseFloat(amtInput.value) || amount;
      var cleanVpa = (input.value || '').trim();
      if (!cleanVpa) {
        statusMsg.textContent = 'Enter UPI ID first to generate the link.';
        statusMsg.className = 'err';
        statusMsg.hidden = false;
        input.focus();
        return;
      }
      var KL = window.KharchaLedger;
      var note = (tripName || 'Trip') + ' settlement';
      var link = (KL && KL.upiPayLink) ?
        KL.upiPayLink(cleanVpa, personName, payAmount, note) :
        'upi://pay?pa=' + encodeURIComponent(cleanVpa) + '&pn=' + encodeURIComponent(personName) + '&am=' + Number(payAmount).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent(note);

      function markCopied() {
        btnCopy.textContent = '✅ Copied!';
        statusMsg.textContent = 'UPI payment link copied to clipboard!';
        statusMsg.style.color = '#10B981';
        statusMsg.hidden = false;
        setTimeout(function () {
          btnCopy.textContent = '📋 Copy UPI Link';
          statusMsg.hidden = true;
          statusMsg.style.color = '';
        }, 3000);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(markCopied).catch(function () {
          input.value = link;
          input.select();
          markCopied();
        });
      } else {
        input.value = link;
        input.select();
        markCopied();
      }
    });

    btnCancel.addEventListener('click', function () {
      backdrop.remove();
    });

    backdrop.addEventListener('click', function (ev) {
      if (ev.target === backdrop) backdrop.remove();
    });

    box.appendChild(title);
    box.appendChild(sub);
    box.appendChild(amtField);
    box.appendChild(field);
    box.appendChild(statusMsg);
    box.appendChild(btnPay);
    box.appendChild(btnRecordDirect);
    box.appendChild(btnRow);
    backdrop.appendChild(box);
    document.body.appendChild(backdrop);
    amtInput.focus();
  }

  function handleUpiPay(personName, amount, tripName, onSettledCallback) {
    showUpiModal(personName, amount, tripName, onSettledCallback);
  }

  function renderTrip(tripName) {
    var membership = savedMembership();
    var myName = (membership && membership.display_name ? membership.display_name.trim() : '');
    app.innerHTML = '';

    app.appendChild(renderHero(tripName));
    var tripBanner = renderInstallBanner();
    if (tripBanner) app.appendChild(tripBanner);

    var head = el('div');
    head.style.display = 'flex';
    head.style.justifyContent = 'space-between';
    head.style.alignItems = 'center';
    head.style.margin = '0 0 16px';
    var userSub = el('p', 'sub', 'You: ' + (myName || 'Guest'));
    userSub.style.margin = '0';
    var changeBtn = el('button', 'btn-ghost-sm', 'Change name');
    changeBtn.addEventListener('click', function () {
      if (confirm('Switch to a different name on this trip?')) {
        localStorage.removeItem(storeKey);
        renderJoinForm(tripName);
      }
    });
    var m0 = savedMembership() || {};
    var upiBtn = el('button', 'btn-ghost-sm', m0.upi ? 'My UPI ✓' : 'Add my UPI');
    upiBtn.addEventListener('click', function () {
      var v = prompt('Your UPI ID (like name@bank). Friends will see it to pay you.', (savedMembership() || {}).upi || '');
      if (v === null) return;
      v = v.trim();
      if (v && !UPI_RE.test(v)) { alert('That UPI ID looks wrong.'); return; }
      setMyUpi(v).then(function () { upiBtn.textContent = v ? 'My UPI ✓' : 'Add my UPI'; })
        .catch(function () { alert('Could not save. Try again.'); });
    });
    syncMemberUpis().then(function () { if ((savedMembership() || {}).upi) upiBtn.textContent = 'My UPI ✓'; });
    var btns = el('div'); btns.style.display = 'flex'; btns.style.gap = '6px';
    btns.appendChild(upiBtn); btns.appendChild(changeBtn);
    head.appendChild(userSub);
    head.appendChild(btns);
    app.appendChild(head);

    // Summary Card (Total spend)
    var summaryCard = el('div', 'card');
    var totalEl = el('p', 'total', '₹0');
    var noteEl = el('p', 'total-note', 'Loading…');
    summaryCard.appendChild(totalEl); summaryCard.appendChild(noteEl);
    app.appendChild(summaryCard);

    // Personal Splitwise Standing Card (You owe / You are owed)
    var personalCard = el('div');
    app.appendChild(personalCard);

    // v168: What everyone spent -- first thing on the page: each person's spends and who each was split among
    var spentCard = el('div', 'card spent-card');
    spentCard.appendChild(el('h2', 'card-h', '🧾 What everyone spent'));
    var spentBox = el('div', 'spent-box');
    spentCard.appendChild(spentBox);
    var spentOpen = {};
    function renderSpent(mapped, participants, settlement) {
      var KLs = window.KharchaLedger;
      spentBox.innerHTML = '';
      if (!settlement || !KLs || !KLs.tripPersonView) { spentCard.hidden = true; return; }
      spentCard.hidden = false;
      var lab = function (x) { return KLs.tripItemLabel ? KLs.tripItemLabel(x) : x; };
      var dfmt = function (ts) { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''; };
      settlement.people.slice().sort(function (a, b) { return b.paid - a.paid; }).forEach(function (p) {
        var v = KLs.tripPersonView(mapped, participants, 'Sanjeev Yadav', p.name);
        var g = el('div', 'spent-g');
        var h = el('div', 'spent-h');
        var av = el('span', 'who-av', shortName(p.name).split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase());
        var t = el('div', 'spent-ht');
        t.appendChild(el('b', null, shortName(p.name)));
        t.appendChild(el('small', null, v.paidItems.length ? 'paid ' + money(v.paid) + ' · ' + v.paidItems.length + (v.paidItems.length === 1 ? ' spend' : ' spends') + ' · share ' + money(v.share) : 'paid nothing yet · share ' + money(v.share)));
        h.appendChild(av); h.appendChild(t);
        h.appendChild(el('span', 'spent-net ' + (p.net > 0.01 ? 'pos' : p.net < -0.01 ? 'neg' : 'zero'), p.net > 0.01 ? 'gets ' + money(p.net) : p.net < -0.01 ? 'owes ' + money(-p.net) : 'square'));
        g.appendChild(h);
        var all = !!spentOpen[p.name], items = all ? v.paidItems : v.paidItems.slice(0, 3);
        items.forEach(function (x) {
          var r = el('div', 'spent-i');
          var l = el('div', 'spent-il');
          l.appendChild(el('span', null, lab(x.label)));
          var w = x.everyone ? 'split among everyone (' + x.splitWith.length + ')' : x.splitWith.length === 1 ? 'only for ' + shortName(x.splitWith[0]) : 'split among ' + x.splitWith.map(shortName).join(', ');
          l.appendChild(el('small', null, dfmt(x.ts) + ' · ' + w + (x.splitWith.length > 1 ? ' · ' + money(x.perHead) + ' each' : '')));
          r.appendChild(l); r.appendChild(el('b', null, money(x.amount)));
          g.appendChild(r);
        });
        if (v.paidItems.length > 3) {
          var more = el('button', 'spent-more', all ? 'Show less' : 'Show all ' + v.paidItems.length + ' spends'); more.type = 'button';
          more.addEventListener('click', function () { spentOpen[p.name] = !all; renderSpent(mapped, participants, settlement); });
          g.appendChild(more);
        }
        spentBox.appendChild(g);
      });
    }
    app.appendChild(spentCard);

    // Who Owes Whom (Fewest payments transfer list)
    var transfersCard = el('div', 'card');
    var transfersHeading = el('h2', null, 'Who owes whom');
    transfersHeading.style.margin = '0 0 10px';
    transfersHeading.style.fontSize = '1rem';
    transfersCard.appendChild(transfersHeading);
    var settleSwitch = el('div', 'seg'), settleNote = el('p', 'seg-note');
    transfersCard.appendChild(settleSwitch); transfersCard.appendChild(settleNote);
    // v168: "pay each person directly" is the default (it shows plainly who owes whom); fewest payments is one tap away
    function settleMode() { try { return localStorage.getItem('kharcha_settle_mode') === 'fewest' ? 'fewest' : 'direct'; } catch (e) { return 'direct'; } }
    function drawSettleSwitch(direct) {
      settleSwitch.innerHTML = '';
      [['direct', 'Pay each person directly'], ['fewest', 'Fewest payments']].forEach(function (o) {
        var b = el('button', 'seg-b' + ((direct ? 'direct' : 'fewest') === o[0] ? ' on' : ''), o[1]); b.type = 'button';
        b.addEventListener('click', function () { try { localStorage.setItem('kharcha_settle_mode', o[0]); } catch (e) {} refresh(); });
        settleSwitch.appendChild(b);
      });
      settleNote.textContent = direct ? 'Everyone pays each person they owe, after netting what the two owe each other.' : 'The fewest payments that settle everyone. What each person pays in total is the same either way.';
    }
    var transfersList = el('ul', 'list');
    transfersCard.appendChild(transfersList);
    app.appendChild(transfersCard);

    // Balances & Shares per Person
    var byPersonCard = el('div', 'card');
    var byPersonHeading = el('h2', null, 'Balances & shares');
    byPersonHeading.style.margin = '0 0 10px';
    byPersonHeading.style.fontSize = '1rem';
    byPersonCard.appendChild(byPersonHeading);
    var byPersonList = el('ul', 'list');
    byPersonCard.appendChild(byPersonList);
    app.appendChild(byPersonCard);

    // Pairwise "For what" Breakdown
    var pairsCard = el('div', 'card');
    var pairsHeading = el('h2', null, 'Why you owe / get back');
    pairsHeading.style.margin = '0 0 10px';
    pairsHeading.style.fontSize = '1rem';
    pairsCard.appendChild(pairsHeading);
    var pairsList = el('ul', 'list');
    pairsCard.appendChild(pairsList);
    app.appendChild(pairsCard);

    // Category Breakdown & Filter
    var catCard = el('div', 'card');
    var catHead = el('div'); catHead.style.display = 'flex'; catHead.style.justifyContent = 'space-between'; catHead.style.alignItems = 'center'; catHead.style.marginBottom = '10px';
    var catHeading = el('h2', null, 'Spending by category');
    catHeading.style.margin = '0'; catHeading.style.fontSize = '1rem';
    var catClearBtn = el('button', 'btn-ghost-sm', 'Show all'); catClearBtn.hidden = true;
    catHead.appendChild(catHeading); catHead.appendChild(catClearBtn);
    catCard.appendChild(catHead);
    var catBox = el('div', 'chip-box');
    catCard.appendChild(catBox);
    app.appendChild(catCard);

    // All Itemized Expenses
    var listCard = el('div', 'card');
    var listHeading = el('h2', null, 'All expenses');
    listHeading.style.margin = '0 0 10px';
    listHeading.style.fontSize = '1rem';
    listCard.appendChild(listHeading);
    var listEl = el('ul', 'list');
    listCard.appendChild(listEl);
    app.appendChild(listCard);

    // v166: People -- one tile per person; tap for where they spent, what they share and whom they pay
    var peopleCard = el('div', 'card people-card');
    var peopleHeading = el('h2', 'card-h', '👥 People');
    peopleCard.appendChild(peopleHeading);
    peopleCard.appendChild(el('p', 'sub people-sub', 'Tap a name to see where they spent, what they share and whom they pay.'));
    var peopleGrid = el('div', 'people-grid');
    var personDetail = el('div', 'person-detail');
    peopleCard.appendChild(peopleGrid); peopleCard.appendChild(personDetail);
    app.appendChild(peopleCard);

    function shortName(n) { return /sanjeev/i.test(n || '') ? 'Sanjeev' : n; }
    function renderPeople(mapped, participants, settlement) {
      var KLp = window.KharchaLedger;
      peopleGrid.innerHTML = ''; personDetail.innerHTML = '';
      if (!settlement || !settlement.people || !KLp || !KLp.tripPersonView) { peopleCard.hidden = true; return; }
      peopleCard.hidden = false;
      var mine = canonicalTripName(myName || '');
      if (!selectedPerson || !settlement.people.some(function (p) { return p.name === selectedPerson; })) {
        selectedPerson = settlement.people.some(function (p) { return p.name === mine; }) ? mine : settlement.people[0].name;
      }
      var meFirst = settlement.people.slice().sort(function (a, b) { return (b.name === mine) - (a.name === mine) || b.paid - a.paid; });
      meFirst.forEach(function (p) {
        var t = el('button', 'person-tile' + (p.name === selectedPerson ? ' on' : '')); t.type = 'button';
        var av = el('span', 'who-av', shortName(p.name).split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase());
        var tx = el('span', 'pt-tx');
        tx.appendChild(el('b', null, shortName(p.name) + (p.name === mine ? ' (you)' : '')));
        tx.appendChild(el('small', null, 'Paid ' + money(p.paid)));
        var st = el('span', 'pt-net ' + (p.net > 0.01 ? 'pos' : p.net < -0.01 ? 'neg' : 'zero'),
          p.net > 0.01 ? 'gets ' + money(p.net) : p.net < -0.01 ? 'owes ' + money(-p.net) : 'square');
        t.appendChild(av); t.appendChild(tx); t.appendChild(st);
        t.addEventListener('click', function () { selectedPerson = p.name; renderPeople(mapped, participants, settlement); });
        peopleGrid.appendChild(t);
      });
      var v = KLp.tripPersonView(mapped, participants, 'Sanjeev Yadav', selectedPerson, { direct: settleMode() === 'direct' });
      var nm = shortName(v.name), lab = function (x) { return KLp.tripItemLabel ? KLp.tripItemLabel(x) : x; };
      var dfmt = function (ts) { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''; };
      var head = el('div', 'pd-head');
      head.appendChild(el('b', 'pd-name', nm + (v.name === mine ? ' (you)' : '')));
      head.appendChild(el('span', 'pd-net ' + (v.net > 0.01 ? 'pos' : v.net < -0.01 ? 'neg' : 'zero'),
        v.net > 0.01 ? 'gets back ' + money(v.net) : v.net < -0.01 ? 'owes ' + money(-v.net) : 'all square ✓'));
      personDetail.appendChild(head);
      var stats = el('div', 'pd-stats');
      [['Paid', v.paid], ['Their share', v.share]].forEach(function (x) { var b = el('div'); b.appendChild(el('small', null, x[0])); b.appendChild(el('b', null, money(x[1]))); stats.appendChild(b); });
      personDetail.appendChild(stats);
      if (v.pays.length || v.gets.length) {
        var pw = el('div', 'pd-sec pd-settle');
        pw.appendChild(el('h3', null, '💸 To settle'));
        v.pays.forEach(function (x) { pw.appendChild(pdLine(nm + ' pays ' + shortName(x.to), money(x.amount), 'neg')); });
        v.gets.forEach(function (x) { pw.appendChild(pdLine(shortName(x.from) + ' pays ' + nm, money(x.amount), 'pos')); });
        personDetail.appendChild(pw);
      }
      if (v.ownItems.length) {
        var ow = el('div', 'pd-sec pd-own');
        ow.appendChild(el('h3', null, '🎯 Only for ' + nm + ' (' + money(v.ownItems.reduce(function (a, x) { return a + x.amount; }, 0)) + ')'));
        v.ownItems.forEach(function (x) { ow.appendChild(pdLine(lab(x.label), money(x.amount), '', 'paid by ' + shortName(x.payer) + ' · ' + dfmt(x.ts))); });
        personDetail.appendChild(ow);
      }
      var pd = el('div', 'pd-sec');
      pd.appendChild(el('h3', null, '🧾 Paid by ' + nm + ' (' + v.paidItems.length + ')'));
      if (!v.paidItems.length) pd.appendChild(el('p', 'row-meta', 'Nothing yet.'));
      v.paidItems.forEach(function (x) {
        var with_ = x.everyone ? 'shared by everyone (' + x.splitWith.length + ')' : x.splitWith.length === 1 ? 'only for ' + shortName(x.splitWith[0]) : 'shared by ' + x.splitWith.map(shortName).join(', ');
        var ln = pdLine(lab(x.label), money(x.amount), '', dfmt(x.ts) + ' · ' + with_ + (x.splitWith.length > 1 ? ' · ' + money(x.perHead) + ' each' : ''));
        if (v.name === mine && mine) {   // your own spend: edit it from here (opens it in All expenses)
          var eb2 = el('button', 'btn-mini', '✏️ Edit'); eb2.type = 'button';
          eb2.addEventListener('click', function () {
            listCard.classList.remove('folded');
            var r = listEl.querySelector('li[data-id="' + x.id + '"]'), b2 = r && r.querySelector('.btn-mini');
            if (b2 && /Edit/.test(b2.textContent)) { b2.click(); setTimeout(function () { var f = listEl.querySelector('.edit-row'); if (f) f.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); }
            else if (r) r.scrollIntoView({ block: 'center', behavior: 'smooth' });
          });
          ln.querySelector('.pd-l').appendChild(eb2);
        }
        pd.appendChild(ln);
      });
      personDetail.appendChild(pd);
      var sh = el('div', 'pd-sec');
      sh.appendChild(el('h3', null, '🍽️ ' + nm + '\'s share of others\' spends (' + v.shareItems.length + ')'));
      if (!v.shareItems.length) sh.appendChild(el('p', 'row-meta', 'Nothing yet.'));
      v.shareItems.forEach(function (x) {
        sh.appendChild(pdLine(lab(x.label), money(x.myShare), '', 'paid by ' + shortName(x.payer) + ' · ' + money(x.amount) + ' ÷ ' + x.splitWith.length + (x.everyone ? '' : ' (' + x.splitWith.map(shortName).join(', ') + ')') + ' · ' + dfmt(x.ts)));
      });
      personDetail.appendChild(sh);
      if (v.settled.length) {
        var sd = el('div', 'pd-sec');
        sd.appendChild(el('h3', null, '✅ Already settled'));
        v.settled.forEach(function (x) { sd.appendChild(pdLine(shortName(x.from) + ' paid ' + shortName(x.to), money(x.amount), 'pos', dfmt(x.ts))); });
        personDetail.appendChild(sd);
      }
    }
    function pdLine(title, amount, tone, meta) {
      var r = el('div', 'pd-line');
      var l = el('div', 'pd-l'); l.appendChild(el('span', 'pd-t', title)); if (meta) l.appendChild(el('small', null, meta));
      r.appendChild(l); r.appendChild(el('b', 'pd-a ' + (tone || ''), amount));
      return r;
    }

    // Add Expense Card with Category + Date + Split Selector
    var addCard = el('div', 'card');
    var addHeading = el('h2', null, '+ Add your expense');
    addHeading.style.margin = '0 0 12px';
    addHeading.style.fontSize = '1rem';
    addCard.appendChild(addHeading);

    var activeCatFilter = '';
    var selectedAddCat = 'food';
    var addCatField = el('div', 'field');
    addCatField.appendChild(el('label', null, 'Category'));
    var addCatChips = el('div', 'chip-box');
    addCatField.appendChild(addCatChips);
    function renderAddCatChips() {
      var KL = window.KharchaLedger;
      var cats = (KL && KL.TRIP_SPLIT_CATS) ? KL.TRIP_SPLIT_CATS : [{ key: 'food', short: 'Food', emoji: '🍔' }, { key: 'stay', short: 'Stay', emoji: '🏨' }, { key: 'travel', short: 'Travel', emoji: '🚗' }, { key: 'fuel', short: 'Fuel', emoji: '⛽' }, { key: 'beverages', short: 'Drinks', emoji: '🍻' }, { key: 'activities', short: 'Activities', emoji: '🎟️' }, { key: 'shopping', short: 'Shopping', emoji: '🛍️' }, { key: 'other', short: 'Other', emoji: '📦' }];
      addCatChips.innerHTML = '';
      cats.forEach(function (c) {
        var ch = el('span', 'chip' + (selectedAddCat === c.key ? ' active' : ''), c.emoji + ' ' + c.short);
        ch.addEventListener('click', function () { selectedAddCat = c.key; renderAddCatChips(); });
        addCatChips.appendChild(ch);
      });
    }
    renderAddCatChips();

    var amtField = el('div', 'field');
    amtField.appendChild(el('label', null, 'Amount (₹)'));
    var amtInput = el('input'); amtInput.inputMode = 'decimal'; amtInput.placeholder = '0';
    amtField.appendChild(amtInput);

    var descField = el('div', 'field');
    descField.appendChild(el('label', null, 'What was it?'));
    var descInput = el('input'); descInput.maxLength = 68; descInput.placeholder = 'e.g. Lunch, Taxi, Hotel share';
    descField.appendChild(descInput);

    var dateField = el('div', 'field');
    dateField.appendChild(el('label', null, 'Date (optional)'));
    var dateInput = el('input'); dateInput.type = 'date'; dateInput.value = new Date().toISOString().slice(0, 10);
    dateField.appendChild(dateInput);

    var splitField = el('div', 'field');
    var splitHead = el('div');
    splitHead.style.display = 'flex';
    splitHead.style.justifyContent = 'space-between';
    splitHead.style.alignItems = 'center';
    splitHead.appendChild(el('label', null, 'Split between'));
    var splitSummary = el('span', 'split-summary-sub', 'Everyone (equal)');
    splitSummary.style.fontSize = '0.78rem';
    splitSummary.style.color = 'var(--muted)';
    splitSummary.style.fontWeight = '600';
    splitHead.appendChild(splitSummary);
    splitField.appendChild(splitHead);

    var chipBox = el('div', 'chip-box');
    splitField.appendChild(chipBox);

    var addErr = el('p', 'err'); addErr.hidden = true;
    var addBtn = el('button', 'primary', 'Add expense');
    addCard.appendChild(addCatField);
    addCard.appendChild(amtField);
    addCard.appendChild(descField);
    addCard.appendChild(dateField);
    addCard.appendChild(splitField);
    addCard.appendChild(addErr);
    addCard.appendChild(addBtn);
    app.appendChild(addCard);


    var brand = el('p', 'brand');
    brand.innerHTML = 'Powered by SpendTrack';
    // v166: a calmer page -- who pays whom on top, then your standing, people and adding a spend; the long lists fold away
    transfersHeading.textContent = '💸 Who pays whom';
    [transfersCard, spentCard, summaryCard, personalCard, peopleCard, addCard, listCard, catCard, pairsCard].forEach(function (c) { app.appendChild(c); });
    if (tripBanner) app.appendChild(tripBanner);   // "get the trip app" goes to the bottom, out of the way
    byPersonCard.hidden = true;   // replaced by the People tiles
    function fold(card, heading, open) {
      card.classList.add('foldable'); if (!open) card.classList.add('folded');
      heading.classList.add('fold-h'); heading.setAttribute('role', 'button'); heading.tabIndex = 0;
      heading.addEventListener('click', function () { card.classList.toggle('folded'); });
    }
    fold(listCard, listHeading, false); fold(catCard, catHead, false); fold(pairsCard, pairsHeading, false);
    app.appendChild(brand);

    var knownParticipants = [];
    var selectedSplitNames = null; // null = everyone

    function updateSplitSummary() {
      if (!splitSummary) return;
      var amt = parseFloat((amtInput.value || '').replace(/,/g, '')) || 0;
      var totalCount = knownParticipants.length;
      var selectedList = (Array.isArray(selectedSplitNames) && selectedSplitNames.length) ? selectedSplitNames : knownParticipants;
      var count = selectedList.length;

      if (!selectedSplitNames || selectedSplitNames.length === totalCount) {
        var txt = 'Everyone (' + totalCount + (totalCount === 1 ? ' person' : ' people') + ')';
        if (amt > 0 && totalCount > 0) {
          txt += ' · ' + money(Math.round(amt / totalCount)) + ' each';
        }
        splitSummary.textContent = txt;
      } else {
        var names = selectedList.join(', ');
        var txt = count + ' of ' + totalCount + ' (' + names + ')';
        if (amt > 0 && count > 0) {
          txt += ' · ' + money(Math.round(amt / count)) + ' each';
        }
        splitSummary.textContent = txt;
      }
    }

    amtInput.addEventListener('input', updateSplitSummary);

    function updateSplitChips(participants) {
      knownParticipants = participants || [];
      chipBox.innerHTML = '';

      var isAllActive = (!selectedSplitNames || selectedSplitNames.length === knownParticipants.length);

      var chipAll = el('span', 'chip' + (isAllActive ? ' active' : ''), '👥 Everyone');
      chipAll.addEventListener('click', function () {
        selectedSplitNames = null;
        updateSplitChips(knownParticipants);
      });
      chipBox.appendChild(chipAll);

      knownParticipants.forEach(function (name) {
        var isSelected = isAllActive || (selectedSplitNames && selectedSplitNames.indexOf(name) >= 0);
        var chip = el('span', 'chip' + (isSelected ? ' active' : ''));
        chip.textContent = (isSelected ? '✓ ' : '') + name;

        chip.addEventListener('click', function () {
          if (!selectedSplitNames) {
            // All were active. Tapping this person excludes them.
            selectedSplitNames = knownParticipants.filter(function (x) { return x !== name; });
          } else {
            var idx = selectedSplitNames.indexOf(name);
            if (idx >= 0) {
              if (selectedSplitNames.length > 1) {
                selectedSplitNames.splice(idx, 1);
              }
            } else {
              selectedSplitNames.push(name);
              if (selectedSplitNames.length === knownParticipants.length) {
                selectedSplitNames = null;
              }
            }
          }
          updateSplitChips(knownParticipants);
        });
        chipBox.appendChild(chip);
      });

      updateSplitSummary();
    }

    function editRow(e) {
      var KLe = window.KharchaLedger;
      var li = el('li', 'row edit-row');
      var f = el('div', 'edit-f');
      f.appendChild(el('b', null, 'Edit your spend'));
      var a = el('input'); a.type = 'number'; a.inputMode = 'decimal'; a.min = '0'; a.step = '0.01'; a.value = Number(e.amount);
      var d = el('input'); d.maxLength = 70;
      d.value = (KLe && KLe.tripItemLabel) ? KLe.tripItemLabel(e.description) : e.description;
      var dt = el('input'); dt.type = 'date';
      var sd = new Date(e.spent_at); dt.value = sd.getFullYear() + '-' + String(sd.getMonth() + 1).padStart(2, '0') + '-' + String(sd.getDate()).padStart(2, '0');
      function field(label, input) { var w = el('div', 'field'); w.appendChild(el('label', null, label)); w.appendChild(input); return w; }
      f.appendChild(field('Amount (₹)', a)); f.appendChild(field('What for', d)); f.appendChild(field('Date', dt));
      // category
      var cat = (KLe && KLe.tripSplitCategory) ? KLe.tripSplitCategory(e.description).key : 'other';
      var cats = (KLe && KLe.TRIP_SPLIT_CATS) || [];
      if (cats.length) {
        var cb = el('div', 'chip-box');
        var drawCats = function () {
          cb.innerHTML = '';
          cats.forEach(function (c) {
            var ch = el('span', 'chip' + (cat === c.key ? ' active' : ''), c.emoji + ' ' + c.short);
            ch.addEventListener('click', function () { cat = c.key; drawCats(); });
            cb.appendChild(ch);
          });
        };
        drawCats(); f.appendChild(field('Category', cb));
      }
      // who it is split between (everyone, or the people ticked)
      var people = knownParticipants.slice();
      var picked = Array.isArray(e.split_among) && e.split_among.length ? e.split_among.slice() : null;
      var sbx = el('div', 'chip-box');
      var drawSplit = function () {
        sbx.innerHTML = '';
        var all = el('span', 'chip' + (!picked ? ' active' : ''), 'Everyone');
        all.addEventListener('click', function () { picked = null; drawSplit(); });
        sbx.appendChild(all);
        people.forEach(function (n) {
          var on = picked && picked.some(function (x) { return x.toLowerCase() === n.toLowerCase(); });
          var ch = el('span', 'chip' + (on ? ' active' : ''), n);
          ch.addEventListener('click', function () {
            var cur = picked ? picked.slice() : people.slice();
            cur = cur.some(function (x) { return x.toLowerCase() === n.toLowerCase(); }) ? cur.filter(function (x) { return x.toLowerCase() !== n.toLowerCase(); }) : cur.concat([n]);
            picked = (!cur.length || cur.length === people.length) ? null : cur;
            drawSplit();
          });
          sbx.appendChild(ch);
        });
      };
      if (people.length) { drawSplit(); f.appendChild(field('Split between', sbx)); }
      var err = el('p', 'err'); err.hidden = true; f.appendChild(err);
      var btns = el('div', 'row-acts');
      var save = el('button', 'btn-mini primary-mini', 'Save'); save.type = 'button';
      var cancel = el('button', 'btn-mini', 'Cancel'); cancel.type = 'button';
      save.addEventListener('click', function () {
        var amt = parseFloat(String(a.value || '').replace(/,/g, ''));
        var desc = d.value.trim();
        if (!amt || amt <= 0) { err.textContent = 'Enter an amount greater than zero.'; err.hidden = false; return; }
        if (!desc) { err.textContent = 'Add a short description.'; err.hidden = false; return; }
        save.disabled = true; err.hidden = true;
        var tagged = (KLe && KLe.applyTripCategoryTag) ? KLe.applyTripCategoryTag(desc, cat, 80) : desc;
        sb.rpc('trip_update_my_expense', {
          p_invite_token: token, p_guest_token: membership.guest_token, p_expense_id: e.id,
          p_amount: amt, p_description: tagged,
          p_spent_at: dt.value ? new Date(dt.value + 'T12:00:00').toISOString() : null,
          p_split_among: picked || []
        }).then(function (res) {
          if (res.error) throw res.error;
          editingId = null; refresh();
        }).catch(function (x) { err.textContent = (x && x.message) || 'Could not save. Try again.'; err.hidden = false; save.disabled = false; });
      });
      cancel.addEventListener('click', function () { editingId = null; refresh(); });
      btns.appendChild(save); btns.appendChild(cancel);
      f.appendChild(btns);
      li.appendChild(f);
      setTimeout(function () { try { a.focus(); } catch (x) {} }, 30);
      return li;
    }

    // v166: the group is the trip's real members (from the server) plus the organiser, not the friend list baked into
    // an old link or this browser's memory (an old link still listed someone who was removed, splitting by 6, not 5).
    var serverMembers = null;
    sb.rpc('trip_member_names', { p_invite_token: token }).then(function (res) {
      if (!res.error && Array.isArray(res.data)) { serverMembers = res.data.map(function (r) { return r.member_name; }); refresh(); }
    }, function () {});
    var selectedPerson = null;   // whose breakdown is open in "People" (default: you)

    // v164: a friend can edit or delete the spends they added. While one is being edited the list is not redrawn
    // (the 20 s refresh would otherwise wipe what they are typing).
    var editingId = null, confirmDeleteId = null;
    function refresh() {
      if (editingId) return;
      syncMemberUpis();
      sb.rpc('trip_summary', { p_invite_token: token }).then(function (res) {
        if (res.error || !res.data || !res.data.length) throw res.error || new Error('no data');
        var s = res.data[0];
        var items = s.expenses || [];

        // Deduplicate any duplicate owner-mirrored entries (same amount, description, spent_at where member_id is null)
        var seenOwnerKeys = new Set();
        var deduped = [];
        items.forEach(function (e) {
          if (!e.member_id) {
            var key = Number(e.amount).toFixed(2) + '|' + (e.description || '').trim().toLowerCase() + '|' + (e.spent_at || '');
            if (seenOwnerKeys.has(key)) return;
            seenOwnerKeys.add(key);
          }
          deduped.push(e);
        });
        items = deduped;

        var nonSettlementItems = items.filter(function (e) { return !isTripSettlementEntry(e); });
        var actualTotal = nonSettlementItems.reduce(function (sum, e) { return sum + Number(e.amount); }, 0);
        totalEl.textContent = money(actualTotal);
        noteEl.textContent = nonSettlementItems.length + (nonSettlementItems.length === 1 ? ' expense logged' : ' expenses logged');

        // Collect all distinct names
        var namesSet = new Set();
        if (myName) {
          var cMe = canonicalTripName(myName);
          if (cMe) namesSet.add(cMe);
        }

        var KL = window.KharchaLedger;

        if (serverMembers) {
          namesSet.add('Sanjeev Yadav');   // the organiser (canonical name used everywhere on this page)
          serverMembers.forEach(function (n) { var c = canonicalTripName(n); if (c) namesSet.add(c); });
        } else try {
          var urlParamFriends = (new URLSearchParams(window.location.search).get('f') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
          urlParamFriends.forEach(function (f) {
            var c = canonicalTripName(f);
            if (c) namesSet.add(c);
          });
          var savedFriends = JSON.parse(localStorage.getItem('kharcha_trip_friends_' + (tripName || '')) || '[]');
          savedFriends.forEach(function (f) {
            var c = canonicalTripName(f);
            if (c) namesSet.add(c);
          });
        } catch (e) {}

        items.forEach(function (e) {
          if (e.added_by_name) {
            var c = canonicalTripName(e.added_by_name);
            if (c) namesSet.add(c);
          }
          if (Array.isArray(e.split_among)) {
            e.split_among.forEach(function (n) {
              var c = canonicalTripName(n);
              if (c) namesSet.add(c);
            });
          }
          if (isTripSettlementEntry(e)) {
            var py = (KL && KL.parseTripSettlementPayee) ? KL.parseTripSettlementPayee(e.description, 'Sanjeev Yadav') : null;
            if (py) {
              var cpy = canonicalTripName(py);
              if (cpy) namesSet.add(cpy);
            }
          }
        });
        var participants = Array.from(namesSet);
        try {
          localStorage.setItem('kharcha_trip_friends_' + (tripName || ''), JSON.stringify(participants));
        } catch (e) {}
        updateSplitChips(participants);

        // Map expenses for settlement calculation
        var mapped = items.map(function (e) {
          var p = canonicalTripName(e.added_by_name);
          var isSettle = isTripSettlementEntry(e);
          var payee = (KL && KL.parseTripSettlementPayee) ? KL.parseTripSettlementPayee(e.description, 'Sanjeev Yadav') : null;
          var splitSubset = null;
          if (Array.isArray(e.split_among)) {
            splitSubset = [];
            e.split_among.forEach(function (n) {
              var c = canonicalTripName(n);
              if (c && splitSubset.indexOf(c) < 0) splitSubset.push(c);
            });
          }
          if (!splitSubset && payee) splitSubset = [payee];
          return {
            id: e.id,
            label: e.description,
            amount: Number(e.amount),
            payer: p,
            payee: payee,
            splitAmong: splitSubset,
            isSettlement: isSettle,
            ts: e.spent_at ? Date.parse(e.spent_at) : null
          };
        });

        var settlement = null;
        if (KL && typeof KL.tripSettlement === 'function') {
          settlement = KL.tripSettlement(mapped, participants, 'Sanjeev Yadav');
        }

        // v167: fewest payments (default) or each person pays everyone they owe directly (netted per pair)
        var direct = settleMode() === 'direct';
        var payRows = settlement ? (direct ? settlement.pairs : settlement.transfers) || [] : [];
        drawSettleSwitch(direct);
        renderSpent(mapped, participants, settlement);
        renderPeople(mapped, participants, settlement);

        // Render Personal Standing Card
        personalCard.innerHTML = '';
        var myCanonical = canonicalTripName(myName);
        if (settlement && myCanonical) {
          var myPerson = settlement.people.find(function (p) {
            return canonicalTripName(p.name).toLowerCase() === myCanonical.toLowerCase();
          });
          if (myPerson) {
            var box = el('div', 'settle-hero');
            if (myPerson.net < -0.01) {
              box.classList.add('settle-owe');
              var netOwe = Math.abs(myPerson.net);
              box.appendChild(el('p', 'settle-headline', '🔴 You owe ' + money(netOwe) + ' in total'));
              box.appendChild(el('p', 'settle-sub', 'Your fair share: ' + money(myPerson.share) + ' · You paid: ' + money(myPerson.paid)));

              var myDebts = payRows.filter(function (t) {
                return canonicalTripName(t.from).toLowerCase() === myCanonical.toLowerCase();
              });
              if (myDebts.length) {
                var debtsList = el('div');
                debtsList.style.marginTop = '6px';
                myDebts.forEach(function (t) {
                  var dRow = el('div');
                  dRow.style.display = 'flex';
                  dRow.style.alignItems = 'center';
                  dRow.style.justifyContent = 'space-between';
                  dRow.style.gap = '8px';
                  dRow.style.padding = '6px 0';
                  dRow.style.borderTop = '1px solid rgba(0,0,0,0.06)';

                  var dText = el('span', null, 'Pay ' + shortName(t.to) + ': ' + money(t.amount));
                  dText.style.fontWeight = '600';
                  dText.style.fontSize = '0.92rem';
                  dRow.appendChild(dText);

                  var actBox = el('div', 'settle-actions');
                  actBox.style.margin = '0';
                  actBox.style.display = 'flex';
                  actBox.style.gap = '6px';

                  var payBtn = el('button', 'btn-upi', '⚡ Pay UPI');
                  payBtn.title = 'Pay via UPI / GPay / PhonePe';
                  payBtn.addEventListener('click', function () {
                    handleUpiPay(t.to, t.amount, tripName, refresh);
                  });
                  actBox.appendChild(payBtn);

                  var settleBtn = el('button', 'btn-wa', '🤝 Settle');
                  settleBtn.title = 'Record settlement payment';
                  settleBtn.style.background = 'rgba(16, 185, 129, 0.15)';
                  settleBtn.style.color = '#059669';
                  settleBtn.style.border = '1px solid rgba(16, 185, 129, 0.3)';
                  settleBtn.addEventListener('click', function () {
                    showUpiModal(t.to, t.amount, tripName, refresh);
                  });
                  actBox.appendChild(settleBtn);

                  var waBtn = el('button', 'btn-wa', '📲 WhatsApp');
                  waBtn.title = 'Send payment message on WhatsApp';
                  waBtn.addEventListener('click', function () {
                    var vpa = getSavedVpa(t.to);
                    var msg = 'Hey ' + t.to + ', I am settling my ' + (tripName || 'trip') + ' share of ' + money(t.amount) + '.';
                    if (vpa) msg += '\nPay link: ' + (KL && KL.upiPayLink ? KL.upiPayLink(vpa, t.to, t.amount, tripName) : '');
                    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
                  });
                  actBox.appendChild(waBtn);

                  dRow.appendChild(actBox);
                  debtsList.appendChild(dRow);
                });
                box.appendChild(debtsList);
              }
            } else if (myPerson.net > 0.01) {
              box.classList.add('settle-owed');
              box.appendChild(el('p', 'settle-headline', '🟢 You get back ' + money(myPerson.net)));
              box.appendChild(el('p', 'settle-sub', 'You paid: ' + money(myPerson.paid) + ' · Your share: ' + money(myPerson.share)));

              var owedToMe = payRows.filter(function (t) {
                return canonicalTripName(t.to).toLowerCase() === myCanonical.toLowerCase();
              });
              if (owedToMe.length) {
                var owesList = el('div');
                owesList.style.marginTop = '6px';
                owedToMe.forEach(function (t) {
                  var oRow = el('div');
                  oRow.style.display = 'flex';
                  oRow.style.alignItems = 'center';
                  oRow.style.justifyContent = 'space-between';
                  oRow.style.gap = '8px';
                  oRow.style.padding = '6px 0';
                  oRow.style.borderTop = '1px solid rgba(0,0,0,0.06)';

                  var oText = el('span', null, shortName(t.from) + ' owes you: ' + money(t.amount));
                  oText.style.fontWeight = '600';
                  oText.style.fontSize = '0.92rem';
                  oRow.appendChild(oText);

                  var actBox = el('div', 'settle-actions');
                  actBox.style.margin = '0';
                  actBox.style.display = 'flex';
                  actBox.style.gap = '6px';

                  var recBtn = el('button', 'btn-wa', '🤝 Settle');
                  recBtn.title = 'Record payment received from ' + t.from;
                  recBtn.style.background = 'rgba(16, 185, 129, 0.15)';
                  recBtn.style.color = '#059669';
                  recBtn.style.border = '1px solid rgba(16, 185, 129, 0.3)';
                  recBtn.addEventListener('click', function () {
                    showUpiModal(t.from, t.amount, tripName, refresh);
                  });
                  actBox.appendChild(recBtn);

                  var waRemind = el('button', 'btn-wa', '📲 Remind');
                  waRemind.addEventListener('click', function () {
                    var myVpa = getSavedVpa(myCanonical);
                    var msg = 'Hey ' + t.from + ', your share for ' + (tripName || 'our trip') + ' comes to ' + money(t.amount) + '.';
                    if (myVpa) msg += '\nPay to UPI ID: ' + myVpa;
                    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
                  });
                  actBox.appendChild(waRemind);

                  oRow.appendChild(actBox);
                  owesList.appendChild(oRow);
                });
                box.appendChild(owesList);
              }
            } else {
              box.classList.add('settle-even');
              box.appendChild(el('p', 'settle-headline', '🎉 You\'re all settled up!'));
              box.appendChild(el('p', 'settle-sub', 'Paid: ' + money(myPerson.paid) + ' · Share: ' + money(myPerson.share)));
            }
            personalCard.appendChild(box);
          }
        }

        // Render Who Owes Whom (Transfers)
        transfersList.innerHTML = '';
        if (!payRows.length) {
          transfersList.appendChild(el('li', 'empty', 'Everyone is all squared up! 🎉'));
        } else {
          // v169: grouped by payer -- "Rahul pays ₹X in total", then to whom; biggest payer first
          var outBy = {};
          payRows.forEach(function (t) { outBy[t.from] = (outBy[t.from] || 0) + Math.round(t.amount * 100); });
          var grouped = payRows.slice().sort(function (a, b) { return (outBy[b.from] - outBy[a.from]) || (b.amount - a.amount); });
          var lastFrom = null;
          grouped.forEach(function (t) {
            if (t.from !== lastFrom) {
              lastFrom = t.from;
              var gh = el('li', 'pay-group-h');
              gh.appendChild(el('b', null, shortName(t.from) + (myCanonical && canonicalTripName(t.from).toLowerCase() === myCanonical.toLowerCase() ? ' (you)' : '') + ' pays'));
              gh.appendChild(el('b', 'neg', money(outBy[t.from] / 100) + ' in total'));
              transfersList.appendChild(gh);
            }
            var row = el('li', 'transfer-item pay-row');
            var who = el('div');
            if (direct && t.items && t.items.length) {   // what it is for (minus what the other owes back)
              var why = el('small', 'transfer-why', t.items.slice(0, 4).map(function (it) {
                return (it.kind === 'offset' ? '− ' : '') + (KL && KL.tripItemLabel ? KL.tripItemLabel(it.label) : it.label) + ' ' + money(it.amount);
              }).join(' · ') + (t.items.length > 4 ? ' · +' + (t.items.length - 4) + ' more' : ''));
              setTimeout(function () { who.appendChild(why); }, 0);
            }
            var fName = el('span', 'transfer-who pay-from', shortName(t.from));
            var arrow = el('span', 'transfer-arrow', '→');
            var tName = el('span', 'transfer-who', shortName(t.to));
            who.appendChild(fName); who.appendChild(arrow); who.appendChild(tName);
            row.appendChild(who);

            var rRight = el('div');
            rRight.style.display = 'flex';
            rRight.style.alignItems = 'center';
            rRight.style.gap = '8px';

            var amt = el('span', 'transfer-amt', money(t.amount));
            rRight.appendChild(amt);

            if (myCanonical && canonicalTripName(t.from).toLowerCase() === myCanonical.toLowerCase()) {
              var paySm = el('button', 'btn-upi', '⚡ Pay');
              paySm.style.padding = '5px 10px';
              paySm.style.fontSize = '0.78rem';
              paySm.addEventListener('click', function () {
                handleUpiPay(t.to, t.amount, tripName, refresh);
              });
              rRight.appendChild(paySm);

              var setSm = el('button', 'btn-wa', '🤝 Settle');
              setSm.style.padding = '5px 10px';
              setSm.style.fontSize = '0.78rem';
              setSm.style.background = 'rgba(16, 185, 129, 0.15)';
              setSm.style.color = '#059669';
              setSm.style.border = '1px solid rgba(16, 185, 129, 0.3)';
              setSm.addEventListener('click', function () {
                showUpiModal(t.to, t.amount, tripName, refresh);
              });
              rRight.appendChild(setSm);
            }
            row.appendChild(rRight);
            transfersList.appendChild(row);
          });
        }

        if (settlement && payRows.length) {
          settlement.people.filter(function (p) { return !payRows.some(function (t) { return t.from === p.name; }); }).forEach(function (p) {
            var li = el('li', 'pay-group-h pay-none');
            li.appendChild(el('b', null, shortName(p.name) + ' pays nobody'));
            li.appendChild(el('b', p.net > 0.01 ? 'pos' : 'zero', p.net > 0.01 ? 'gets back ' + money(p.net) : 'square'));
            transfersList.appendChild(li);
          });
        }

        // Render Balances & Shares per Person
        byPersonList.innerHTML = '';
        if (!settlement || !settlement.people || !settlement.people.length) {
          byPersonList.appendChild(el('li', 'empty', 'Nobody has logged anything yet.'));
        } else {
          settlement.people.forEach(function (p) {
            var row = el('li', 'person-row');
            var info = el('div', 'person-info');
            var isMe = (myCanonical && canonicalTripName(p.name).toLowerCase() === myCanonical.toLowerCase());
            var pName = el('span', 'person-name', p.name + (isMe ? ' (You)' : ''));
            var pMeta = el('span', 'person-meta', 'Paid: ' + money(p.paid) + ' · Share: ' + money(p.share));
            info.appendChild(pName); info.appendChild(pMeta);
            row.appendChild(info);

            var statusPill = el('span', 'person-status');
            if (p.net > 0.01) {
              statusPill.classList.add('status-pos');
              statusPill.textContent = '+' + money(p.net);
            } else if (p.net < -0.01) {
              statusPill.classList.add('status-neg');
              statusPill.textContent = '-' + money(Math.abs(p.net));
            } else {
              statusPill.classList.add('status-zero');
              statusPill.textContent = 'Settled';
            }
            row.appendChild(statusPill);
            byPersonList.appendChild(row);
          });
        }

        // Render Pairwise "For what" Breakdown
        pairsList.innerHTML = '';
        if (!settlement || !settlement.pairs || !settlement.pairs.length) {
          pairsList.appendChild(el('li', 'empty', 'No pairwise balances pending.'));
        } else {
          settlement.pairs.forEach(function (pr) {
            var li = el('li', 'row');
            li.style.flexDirection = 'column';
            var topR = el('div'); topR.style.display = 'flex'; topR.style.justifyContent = 'space-between';
            topR.appendChild(el('strong', null, pr.from + ' → ' + pr.to));
            topR.appendChild(el('strong', null, money(pr.amount)));
            li.appendChild(topR);
            var reasons = (pr.items || []).slice(0, 5).map(function (it) {
              return (it.kind === 'offset' ? '(-) ' : '(+) ') + (KL && KL.tripItemLabel ? KL.tripItemLabel(it.label) : it.label) + ' ' + money(it.amount);
            }).join(' · ');
            if (reasons) li.appendChild(el('span', 'row-meta', reasons));
            pairsList.appendChild(li);
          });
        }

        // Render Category Breakdown & Filter
        catBox.innerHTML = '';
        catClearBtn.hidden = !activeCatFilter;
        catClearBtn.onclick = function () { activeCatFilter = ''; refresh(); };
        if (KL && KL.tripSplitCategoriesSummary) {
          var cs = KL.tripSplitCategoriesSummary(nonSettlementItems);
          cs.list.forEach(function (c) {
            if (!c.count && activeCatFilter !== c.key) return;
            var chip = el('span', 'chip' + (activeCatFilter === c.key ? ' active' : ''), c.emoji + ' ' + c.short + ' · ' + money(c.total));
            chip.addEventListener('click', function () {
              activeCatFilter = (activeCatFilter === c.key) ? '' : c.key;
              refresh();
            });
            catBox.appendChild(chip);
          });
        }
        if (!catBox.firstChild) catBox.appendChild(el('span', 'row-meta', 'Add categorized expenses to see breakdown.'));

        // Render All Expenses (filtered by category if selected)
        listEl.innerHTML = '';
        var visibleItems = activeCatFilter ? items.filter(function (e) {
          return !isTripSettlementEntry(e) && KL && KL.tripSplitCategory && KL.tripSplitCategory(e.description).key === activeCatFilter;
        }) : items;
        listHeading.textContent = activeCatFilter ? ('Expenses · ' + (KL.tripSplitCategory('[' + activeCatFilter + ']').short)) : 'All expenses';
        if (!visibleItems.length) {
          listEl.appendChild(el('li', 'empty', activeCatFilter ? 'No expenses in this category.' : 'No expenses yet -- be the first to add one.'));
        } else {
          visibleItems.forEach(function (e) {
            var row = el('li', 'row'); row.setAttribute('data-id', e.id);
            var l = el('div', 'row-l');
            var cleanTitle = (KL && KL.tripItemLabel && !isTripSettlementEntry(e)) ? KL.tripItemLabel(e.description) : e.description;
            l.appendChild(el('span', 'row-desc', cleanTitle));
            var metaText = e.added_by_name + ' · ' + new Date(e.spent_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
            l.appendChild(el('span', 'row-meta', metaText));

            var badgesRow = el('div'); badgesRow.style.display = 'flex'; badgesRow.style.flexWrap = 'wrap'; badgesRow.style.gap = '4px';
            if (isTripSettlementEntry(e)) {
              var sBadge = el('span', 'tag-split', '🤝 Settlement');
              sBadge.style.background = 'rgba(16, 185, 129, 0.15)';
              sBadge.style.color = '#059669';
              badgesRow.appendChild(sBadge);
            } else {
              if (KL && KL.tripSplitCategory) {
                var ct = KL.tripSplitCategory(e.description);
                badgesRow.appendChild(el('span', 'tag-split', ct.emoji + ' ' + ct.short));
              }
              if (Array.isArray(e.split_among) && e.split_among.length) {
                badgesRow.appendChild(el('span', 'tag-split', '👥 Split: ' + e.split_among.join(', ')));
              }
            }
            if (badgesRow.firstChild) l.appendChild(badgesRow);

            row.appendChild(l);
            row.appendChild(el('span', 'row-amt', money(e.amount)));
            var mine = !isTripSettlementEntry(e) && e.member_id && myName &&
              canonicalTripName(e.added_by_name || '').toLowerCase() === canonicalTripName(myName).toLowerCase();
            if (mine) {
              var acts = el('div', 'row-acts');
              if (confirmDeleteId === e.id) {
                acts.appendChild(el('span', 'row-meta', 'Delete this spend?'));
                var yes = el('button', 'btn-mini danger', 'Yes, delete'); yes.type = 'button';
                var no = el('button', 'btn-mini', 'No'); no.type = 'button';
                yes.addEventListener('click', function () {
                  yes.disabled = true;
                  sb.rpc('trip_delete_my_expense', { p_invite_token: token, p_guest_token: membership.guest_token, p_expense_id: e.id })
                    .then(function (res) { if (res.error) throw res.error; confirmDeleteId = null; refresh(); })
                    .catch(function (err) { alert((err && err.message) || 'Could not delete. Try again.'); yes.disabled = false; });
                });
                no.addEventListener('click', function () { confirmDeleteId = null; refresh(); });
                acts.appendChild(yes); acts.appendChild(no);
              } else {
                var eb = el('button', 'btn-mini', '✏️ Edit'); eb.type = 'button';
                var db = el('button', 'btn-mini danger', '🗑️ Delete'); db.type = 'button';
                eb.addEventListener('click', function () { confirmDeleteId = null; editingId = e.id; listEl.replaceChild(editRow(e), row); });
                db.addEventListener('click', function () { confirmDeleteId = e.id; refresh(); });
                acts.appendChild(eb); acts.appendChild(db);
              }
              l.appendChild(acts);
            }
            listEl.appendChild(row);
          });
        }
      }).catch(function () {
        noteEl.textContent = 'Could not load the latest numbers -- showing what we last saw.';
      });
    }

    addBtn.addEventListener('click', function () {
      var amt = parseFloat((amtInput.value || '').replace(/,/g, ''));
      var desc = descInput.value.trim();
      addErr.hidden = true;
      if (!amt || amt <= 0) { addErr.textContent = 'Enter an amount greater than zero.'; addErr.hidden = false; return; }
      if (!desc) { addErr.textContent = 'Add a short description.'; addErr.hidden = false; return; }
      addBtn.disabled = true;

      var isSubset = Array.isArray(selectedSplitNames) && selectedSplitNames.length > 0 && selectedSplitNames.length < knownParticipants.length;
      var splitPayload = isSubset ? selectedSplitNames : null;

      var KLadd = window.KharchaLedger;
      var taggedDesc = (KLadd && KLadd.applyTripCategoryTag) ? KLadd.applyTripCategoryTag(desc, selectedAddCat, 80) : desc;
      var spentIso = (dateInput && dateInput.value) ? new Date(dateInput.value + 'T12:00:00').toISOString() : null;
      sb.rpc('trip_add_expense', {
        p_invite_token: token, p_guest_token: membership.guest_token,
        p_amount: amt, p_description: taggedDesc,
        p_spent_at: spentIso,
        p_split_among: splitPayload
      }).then(function (res) {
        if (res.error) throw res.error;
        amtInput.value = ''; descInput.value = '';
        selectedSplitNames = null;
        refresh();
      }).catch(function (e) {
        addErr.textContent = (e && e.message) || 'Could not save. Try again.';
        addErr.hidden = false;
      }).finally(function () { addBtn.disabled = false; });
    });
    descInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') addBtn.click(); });

    refresh();
    var timer = setInterval(function () { if (!document.hidden) refresh(); }, 20000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        refresh();
        try {
          var pend = JSON.parse(sessionStorage.getItem('kharcha_pending_settlement') || 'null');
          if (pend && Date.now() - pend.ts < 600000) {
            showPendingSettlementPrompt(pend, refresh);
          }
        } catch (e) {}
      }
    });
    window.addEventListener('beforeunload', function () { clearInterval(timer); });
  }

  // Entry point: recognize a returning guest via their saved token, else ask for a name.
  var existing = savedMembership();
  if ((!existing || !existing.guest_token) && urlGuest) existing = { guest_token: urlGuest };
  // Opened as the installed app: the code has done its job, so drop it from the address shown.
  if (urlGuest && isStandalone()) { try { var cu = new URL(location.href); cu.searchParams.delete('g'); history.replaceState(null, '', cu.toString()); } catch (e) {} }
  if (existing && existing.guest_token) {
    join(null, existing.guest_token).then(function (row) {
      saveMembership({ guest_token: row.guest_token, display_name: row.display_name });
      renderTrip(row.trip_name);
    }).catch(function () {
      // Saved token no longer valid (link regenerated, etc.) -- fall back to joining fresh.
      renderJoinForm();
    });
  } else {
    // Still worth checking the token is live before asking for a name, so a dead link fails
    // fast with a clear reason instead of after someone's typed their name. Also gets the trip's
    // real name for the welcome hero, before anyone has joined yet.
    sb.rpc('trip_summary', { p_invite_token: token }).then(function (res) {
      if (res.error) throw res.error;
      renderJoinForm(res.data && res.data[0] && res.data[0].trip_name);
    }).catch(function (e) {
      showError((e && e.message) || "This trip link isn't active anymore. Ask them to resend it.");
    });
  }
})();
