/* SpendTrack v118: Trips home. One banner per trip ("Manali Trip"); tap it for a short, day-by-day flow of the trip's
   spends, the people on it (add them from your phone's contacts), what each person owes, and the trip's own share link.
   The full trip tools (budget, categories, add spend, settle-up) are one tap away under "More trip tools".
   Runs after app.js and only uses what app.js exposes (window.__kharcha). */
(function () {
  'use strict';
  var K = new Proxy({}, { get: function (_, k) { return (window.__kharcha || {})[k]; } });
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function money(v) { return K.money(Math.round(v * 100) / 100); }
  var ui = { trip: null, tools: false, sel: null, open: null, editing: null, person: null, calOpen: false };
  var dayF = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  var shortF = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

  /* ---------- look of a trip, from its name ---------- */
  var THEMES = [
    [/manali|shimla|ladakh|\bleh\b|spiti|kasol|himachal|uttarakhand|rishikesh|kedarnath|badrinath|mussoorie|nainital|auli|kashmir|gulmarg|srinagar|darjeeling|sikkim|gangtok|tawang|mountain|trek|hill/i, '🏔️', 'linear-gradient(135deg,#0f172a 0%,#1e3a8a 45%,#60a5fa 100%)'],
    [/goa|kerala|andaman|gokarna|pondicherry|puducherry|varkala|alibaug|beach|maldives|bali|phuket|lakshadweep|diu/i, '🏖️', 'linear-gradient(135deg,#0e7490 0%,#06b6d4 50%,#fde68a 100%)'],
    [/jaipur|udaipur|jaisalmer|jodhpur|rajasthan|agra|pushkar|desert|hampi|khajuraho/i, '🏜️', 'linear-gradient(135deg,#7c2d12 0%,#ea580c 50%,#fcd34d 100%)'],
    [/varanasi|banaras|haridwar|amritsar|tirupati|vaishno|shirdi|puri|dwarka|mathura|vrindavan|ayodhya|temple|yatra/i, '🛕', 'linear-gradient(135deg,#7f1d1d 0%,#f97316 55%,#fde047 100%)'],
    [/mumbai|delhi|bangalore|bengaluru|hyderabad|chennai|kolkata|pune|dubai|singapore|london|paris|city/i, '🌆', 'linear-gradient(135deg,#1e1b4b 0%,#7c3aed 55%,#f472b6 100%)']
  ];
  function themeOf(name) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i][0].test(name || '')) return { icon: THEMES[i][1], bg: THEMES[i][2] };
    return { icon: '✈️', bg: 'linear-gradient(135deg,#064e3b 0%,#059669 55%,#a7f3d0 100%)' };
  }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); }
  function hue(n) { var h = 0, s = String(n || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function avatar(n, cls) { var a = el('span', 'th-av' + (cls ? ' ' + cls : ''), n === 'Me' ? 'Me' : initials(n)); a.style.background = 'hsl(' + hue(n) + ' 65% 88%)'; a.style.color = 'hsl(' + hue(n) + ' 55% 28%)'; a.title = n; return a; }
  function label(desc) {
    var KL = window.KharchaLedger;
    var t = KL && KL.tripItemLabel ? KL.tripItemLabel(desc) : String(desc || '');
    return String(t || desc || '').replace(/\s*\[[^\]]*\]\s*/g, ' ').trim();
  }
  var TRIP_COLORS = { stay: '#2563eb', fuel: '#dc2626', food: '#ea580c', beverages: '#9333ea' };
  // Trip-specific first (Stay / Fuel / Food / Drinks), then the everyday categories (Travel, Shopping...).
  function catOf(desc) {
    var KL = window.KharchaLedger;
    var t = KL && KL.tripItemCategory ? KL.tripItemCategory(desc) : null;
    if (t && t.key !== 'other') return { icon: t.emoji, label: t.name.replace(/ Expenses$/, ''), color: TRIP_COLORS[t.key] || '#64748b' };
    var c = KL && KL.categoryOf ? KL.categoryOf(label(desc)) : null;
    if (c && c.key !== 'other' && c.key !== 'person') return c;
    return { icon: '🎟️', label: 'Activities & other', color: '#0d9488' };
  }
  function phoneDigits(tel) { var d = String(tel || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; if (d.length === 11 && d[0] === '0') d = '91' + d.slice(1); return d.length >= 11 ? d : ''; }

  /* ---------- contacts: the phone app's picker, Chrome's picker, or typing a name ---------- */
  var APK_URL = 'https://github.com/yadavs8/SpendTrack/releases/download/apk-latest/Kharcha-Book.apk';
  function inApp() { return !!window.KharchaNative; }
  function nativePick() { return !!(window.KharchaNative && typeof window.KharchaNative.pickContact === 'function'); }
  // Inside the phone app only the app's own picker works (the WebView has a contacts object that cannot open anything).
  function contactMode() {
    if (nativePick()) return 'native';
    if (inApp()) return 'update';
    if (navigator.contacts && typeof navigator.contacts.select === 'function') return 'web';
    return '';
  }
  function canPick() { return contactMode() !== ''; }
  function pickContacts() {
    if (nativePick()) {
      return new Promise(function (resolve, reject) {
        window.__kharchaContactPicked = function (c) { window.__kharchaContactPicked = null; resolve(c && c.name ? [{ name: c.name, tel: c.tel || '' }] : []); };
        try { window.KharchaNative.pickContact(); } catch (e) { reject(e); }
      });
    }
    return navigator.contacts.select(['name', 'tel'], { multiple: true }).then(function (list) {
      return (list || []).map(function (c) { return { name: (c.name && c.name[0]) || '', tel: (c.tel && c.tel[0]) || '' }; }).filter(function (c) { return c.name; });
    });
  }
  function addPeople(trip, people) {
    var api = K.tripsApi, cur = api.friends(trip).filter(function (f) { return f !== 'Me'; }), added = [];
    people.forEach(function (p) {
      var n = String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!n) return;
      if (cur.some(function (f) { return f.toLowerCase() === n.toLowerCase(); })) { if (p.tel) api.setPhone(n, p.tel); return; }
      cur.push(n); added.push(n); if (p.tel) api.setPhone(n, p.tel);
    });
    if (added.length) { api.setFriends(trip, cur); K.toast(added.join(', ') + (added.length === 1 ? ' added to ' : ' added to ') + trip + '. Spends split equally.'); }
    render();
  }

  /* ---------- sharing the trip's own link ---------- */
  function shareLink(trip, toName) {
    var api = K.tripsApi;
    api.link(trip).then(function (link) {
      var msg = 'Join our "' + trip + '" trip on SpendTrack. See what has been spent and add your own: ' + link;
      var tel = toName ? phoneDigits(api.phones()[toName]) : '';
      if (tel) { window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(msg), '_blank'); return; }
      if (!toName && navigator.share && !(window.KharchaNative)) { navigator.share({ title: trip, text: msg }).catch(function () {}); return; }
      window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
    }).catch(function (err) { K.toast((err && err.message) || 'Could not make the trip link.'); });
  }
  function copyLink(trip) {
    K.tripsApi.link(trip).then(function (link) {
      var done = function () { K.toast('Trip link copied'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { window.prompt('Copy the trip link', link); });
      else window.prompt('Copy the trip link', link);
    }).catch(function (err) { K.toast((err && err.message) || 'Could not make the trip link.'); });
  }


  // Opening a trip adds one back step: the phone's back button, the banner, "All trips" or the Trips tab close it.
  var tripBack = null;
  function openTrip(name) {
    ui.trip = name; ui.tools = false; K.tripsApi.select(name); window.scrollTo({ top: 0 });
    if (!tripBack && window.KharchaBack) { tripBack = function (fromBack) { tripBack = null; if (fromBack === true) { ui.trip = null; ui.tools = false; render(); } }; window.KharchaBack.open(tripBack); }
    render();
  }
  function closeTrip() {
    ui.trip = null; ui.tools = false; ui.sel = null; ui.open = null; ui.editing = null; ui.person = null;
    if (tripBack && window.KharchaBack) { var f = tripBack; tripBack = null; window.KharchaBack.done(f); }
    render(); window.scrollTo({ top: 0 });
  }
  window.__tripsHome = { inTrip: function () { return !!ui.trip; }, back: closeTrip };

  /* ---------- the trip as a calendar: every trip day a box, coloured by spend, pictures of what it went on ---------- */
  function tripCalendar(items) {
    if (!items.length) return null;
    var DAY = 86400000, first = Infinity, last = 0;
    items.forEach(function (e) { first = Math.min(first, e.ts); last = Math.max(last, e.ts); });
    var f0 = new Date(first), l0 = new Date(last);
    var start = new Date(f0.getFullYear(), f0.getMonth(), f0.getDate()).getTime(), end = new Date(l0.getFullYear(), l0.getMonth(), l0.getDate()).getTime();
    var days = [], byKey = {};
    for (var t = start, i = 0; t <= end && i < 62; t += DAY, i++) { var d = new Date(t); var k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); var o = { ts: t, n: i + 1, p: 0, items: [] }; days.push(o); byKey[k] = o; }
    items.forEach(function (e) { var d = new Date(e.ts); var o = byKey[d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate()]; if (o) { o.p += Math.round(e.amount * 100); o.items.push(e); } });
    var max = Math.max.apply(null, days.map(function (d) { return d.p; })) || 1, hot = days.filter(function (d) { return d.p === max && d.p > 0; })[0];
    var card = el('section', 'th-card');
    var h = el('div', 'th-card-h'); h.appendChild(el('span', null, '📅 Trip calendar')); h.appendChild(el('small', 'th-muted', 'Tap a day')); card.appendChild(h);
    var grid = el('div', 'th-cal');
    var wd = new Intl.DateTimeFormat('en-IN', { weekday: 'short' }), dn = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
    days.forEach(function (d, idx) {
      var lvl = d.p ? Math.min(4, 1 + Math.floor((d.p / max) * 4 - 0.0001)) : 0;
      var c = el('button', 'th-cd lvl' + lvl + (d === hot ? ' hot' : '')); c.type = 'button';
      c.style.animationDelay = Math.min(idx * 40, 600) + 'ms';
      c.appendChild(el('span', 'th-cd-day', 'Day ' + d.n));
      c.appendChild(el('span', 'th-cd-date', wd.format(new Date(d.ts)) + ' ' + dn.format(new Date(d.ts))));
      if (d.p) {
        var seen = {}, icons = '';
        d.items.slice().sort(function (a, b) { return b.amount - a.amount; }).forEach(function (e) { var ct = catOf(e.desc); if (!seen[ct.label] && Object.keys(seen).length < 3) { seen[ct.label] = 1; icons += ct.icon; } });
        c.appendChild(el('span', 'th-cd-ic', icons));
        c.appendChild(el('b', 'th-cd-amt', money(d.p / 100)));
      } else c.appendChild(el('span', 'th-cd-none', 'No spends'));
      c.addEventListener('click', function () { dayCard(d); });
      grid.appendChild(c);
    });
    card.appendChild(grid);
    // what the trip went on
    var cats = {}, tot = 0;
    items.forEach(function (e) { var ct = catOf(e.desc); var k = ct.label; cats[k] = cats[k] || { c: ct, p: 0, n: 0 }; cats[k].p += Math.round(e.amount * 100); cats[k].n++; tot += Math.round(e.amount * 100); });
    var list = Object.keys(cats).map(function (k) { return cats[k]; }).sort(function (a, b) { return b.p - a.p; });
    var bars = el('div', 'th-cats');
    list.forEach(function (x) {
      var r = el('div', 'th-cat'); var top = el('div', 'th-cat-top');
      top.appendChild(el('span', null, x.c.icon + ' ' + x.c.label + ' · ' + x.n)); top.appendChild(el('b', null, money(x.p / 100)));
      var tr = el('div', 'th-cat-track'), fl = el('div', 'th-cat-fill'); fl.style.setProperty('--w', Math.max(4, Math.round((x.p / tot) * 100)) + '%'); fl.style.background = x.c.color; tr.appendChild(fl);
      r.appendChild(top); r.appendChild(tr); bars.appendChild(r);
    });
    card.appendChild(bars);
    return card;
  }
  function dayCard(d) {
    var title = 'Day ' + d.n + ' · ' + dayF.format(new Date(d.ts));
    if (window.KharchaDaySheet) window.KharchaDaySheet(d.ts, d.items, title);
  }



  /* ---------- trip mode: on / paused / ended, in plain words ---------- */
  function modeCard(trip, n) {
    var api = K.tripsApi, md = api.mode(), card = el('section', 'th-mode');
    var on = md.name === trip && !md.paused, paused = md.name === trip && md.paused, other = md.name && md.name !== trip;
    card.classList.add(on ? 'on' : paused ? 'paused' : 'off');
    var t = el('div', 'th-mode-t');
    t.appendChild(el('b', null, on ? '🟢 Trip mode is ON' : paused ? '⏸️ Trip mode is paused' : '⚪ Trip mode is off'));
    t.appendChild(el('span', null, on ? 'Every payment is logged to ' + trip + (n > 1 ? ' and split equally between ' + n + ' people.' : '.')
      : paused ? 'Payments go to Personal or Family as usual until you resume.'
      : other ? 'Trip mode is on for ' + md.name + '. Switch it here to log payments to ' + trip + ' instead.'
      : 'Turn it on when you set off: every payment is then logged to this trip by itself.'));
    card.appendChild(t);
    var acts = el('div', 'th-mode-acts');
    function btn(txt, cls, fn) { var b = el('button', 'th-act ' + cls, txt); b.type = 'button'; b.addEventListener('click', fn); acts.appendChild(b); }
    if (on) { btn('⏸️ Pause', '', function () { api.pause(true); }); btn('■ End trip', 'danger', function () { endTrip(trip); }); }
    else if (paused) { btn('▶️ Resume', 'primary', function () { api.pause(false); }); btn('■ End trip', 'danger', function () { endTrip(trip); }); }
    else btn(other ? '▶️ Switch trip mode here' : '▶️ Start trip mode', 'primary', function () { api.start(trip); checkIn(trip, true); });
    card.appendChild(acts);
    // where you are now, for "Filled petrol in Gurgaon" style labels
    var pl = api.places(trip), last = pl.length ? pl[pl.length - 1] : null;
    var where = el('button', 'th-where'); where.type = 'button';
    where.appendChild(el('span', null, last ? '📍 Now in ' + last.place : '📍 Where are you? Add your town'));
    where.appendChild(el('small', null, last ? 'Update' : 'Labels spends with the place'));
    where.addEventListener('click', function () { checkIn(trip, false); });
    card.appendChild(where);
    // v129: every check-in can be taken off (a wrong town spoils the "Filled petrol in ..." labels)
    if (pl.length && api.removePlace) {
      var chips = el('div', 'th-places');
      pl.slice(-6).forEach(function (x, j) {
        var idx = pl.length - Math.min(6, pl.length) + j;
        var c = el('span', 'th-place'); c.appendChild(document.createTextNode('📍 ' + x.place));
        var xb = el('button', 'th-place-x', '×'); xb.type = 'button'; xb.setAttribute('aria-label', 'Remove check-in ' + x.place);
        xb.addEventListener('click', function () { api.removePlace(trip, idx); });
        c.appendChild(xb); chips.appendChild(c);
      });
      card.appendChild(chips);
    }
    return card;
  }
  function endTrip(trip) {
    K.confirmBox({ title: 'End ' + trip + '?', message: 'New payments will go to Personal or Family again. Everything already on the trip stays, and you can still see and settle it here.', confirmText: 'End trip',
      onConfirm: function () { K.tripsApi.end(); } });
  }
  // Your town: from the phone's location when allowed (looked up on OpenStreetMap), else typed in.
  function checkIn(trip, quiet) {
    var api = K.tripsApi;
    function ask() {
      var v = window.prompt('Which town are you in? (for example Gurgaon, Chandigarh, Manali)');
      if (v && v.trim()) api.addPlace(trip, v.trim());
    }
    if (!navigator.geolocation) { if (!quiet) ask(); return; }
    navigator.geolocation.getCurrentPosition(function (pos) {
      var u = 'https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=' + pos.coords.latitude.toFixed(3) + '&lon=' + pos.coords.longitude.toFixed(3);
      fetch(u, { headers: { 'Accept-Language': 'en' } }).then(function (r) { return r.json(); }).then(function (j) {
        var a = (j && j.address) || {}, town = a.city || a.town || a.village || a.suburb || a.county || a.state_district || '';
        if (town) { api.addPlace(trip, town); K.toast('📍 ' + town); } else if (!quiet) ask();
      }).catch(function () { if (!quiet) ask(); });
    }, function () { if (!quiet) ask(); }, { timeout: 8000, maximumAge: 600000 });
  }
  // The diary title for one trip spend (Filled petrol in Gurgaon, Breakfast in Chandigarh ...), or '' to keep its own name.
  function diaryTitles(items, trip) {
    var KL = window.KharchaLedger, out = {}, fuel = 0, places = K.tripsApi.places ? K.tripsApi.places(trip) : [];
    if (!KL || !KL.tripDiaryLabel) return out;
    items.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (e) {
      var tc = KL.tripItemCategory ? KL.tripItemCategory(e.desc) : { key: 'other' };
      var r = KL.tripDiaryLabel(e, { kind: tc.key, fuelBefore: fuel, places: places });
      if (tc.key === 'fuel') fuel++;
      out[e.id] = r.title;
    });
    return out;
  }

  /* ---------- screens ---------- */
  function tripStats(name) {
    var s = K.tripsApi.summary(name);
    var items = (s.entries || []).filter(function (e) { return !K.tripsApi.isSettlement(e); });
    var last = items.reduce(function (m, e) { return Math.max(m, e.ts); }, 0), first = items.reduce(function (m, e) { return Math.min(m, e.ts); }, Infinity);
    return { s: s, items: items, last: last, first: isFinite(first) ? first : 0 };
  }
  function banner(name, st, big) {
    var th = themeOf(name), b = el(big ? 'div' : 'button', 'th-banner' + (big ? ' big' : '')); if (!big) b.type = 'button';
    b.style.background = th.bg;
    b.appendChild(el('span', 'th-art', th.icon));
    var tx = el('div', 'th-tx');
    var md = K.tripsApi.mode ? K.tripsApi.mode() : {};
    if (md.name === name) tx.appendChild(el('span', 'th-live' + (md.paused ? ' paused' : ''), md.paused ? '⏸ PAUSED' : '● LIVE'));
    tx.appendChild(el('b', 'th-name', name));
    var days = st.first && st.last ? Math.round((new Date(new Date(st.last).toDateString()).getTime() - new Date(new Date(st.first).toDateString()).getTime()) / 86400000) + 1 : (st.s.daysCount || 0);
    tx.appendChild(el('span', 'th-meta', st.items.length ? (st.first ? shortF.format(new Date(st.first)) + (st.last && shortF.format(new Date(st.last)) !== shortF.format(new Date(st.first)) ? ' – ' + shortF.format(new Date(st.last)) : '') + ' · ' : '') + days + (days === 1 ? ' day' : ' days') : 'No spends yet'));
    b.appendChild(tx);
    var r = el('div', 'th-r');
    r.appendChild(el('b', 'th-amt', money(st.s.totalSpent || 0)));
    var avs = el('div', 'th-avs');
    (st.s.participants || ['Me']).slice(0, 4).forEach(function (p) { avs.appendChild(avatar(p, 'sm')); });
    if ((st.s.participants || []).length > 4) avs.appendChild(el('span', 'th-av sm more', '+' + ((st.s.participants || []).length - 4)));
    r.appendChild(avs);
    b.appendChild(r);
    return b;
  }

  function renderList(root) {
    var api = K.tripsApi, trips = api.list();
    var head = el('div', 'th-head'); head.appendChild(el('h2', 'th-title', 'Your trips'));
    var hActs = el('div'); hActs.style.display = 'flex'; hActs.style.gap = '8px';
    var hub = el('button', 'th-new', '⚖️ Splitwise Hub'); hub.type = 'button';
    hub.addEventListener('click', function () { location.href = 'split.html'; });
    var nb = el('button', 'th-new', '+ New trip'); nb.type = 'button';
    nb.addEventListener('click', function () { var b = $('trip-new-btn'); if (b) b.click(); });
    hActs.appendChild(hub); hActs.appendChild(nb); head.appendChild(hActs); root.appendChild(head);
    if (!trips.length) {
      var e = el('div', 'th-empty'); e.appendChild(el('span', 'th-art', '🧳'));
      e.appendChild(el('b', null, 'Plan your first trip')); e.appendChild(el('p', null, 'Add friends from your contacts, log spends as you go, and everyone sees the same day-by-day list from one link.'));
      root.appendChild(e); return;
    }
    trips.map(function (t) { return { t: t, st: tripStats(t) }; }).sort(function (a, b) { return (b.st.last || 0) - (a.st.last || 0); }).forEach(function (x) {
      var b = banner(x.t, x.st, false);
      b.addEventListener('click', function () { openTrip(x.t); });
      root.appendChild(b);
    });
  }

  // v168: "pay each person directly" is the default; fewest payments is one tap away
  function settleMode() { try { return localStorage.getItem('kharcha_settle_mode') === 'fewest' ? 'fewest' : 'direct'; } catch (e) { return 'direct'; } }
  function setSettleMode(m) { try { localStorage.setItem('kharcha_settle_mode', m); } catch (e) {} }
  function renderTrip(root, trip) {
    var api = K.tripsApi, st = tripStats(trip), s = st.s;
    var back = el('button', 'th-back', '‹ All trips'); back.type = 'button';
    back.addEventListener('click', function () { closeTrip(); });
    root.appendChild(back);
    var hb = banner(trip, st, true);
    hb.classList.add('tap'); hb.title = 'Tap to close this trip';
    hb.addEventListener('click', function (ev) { if (ev.target.closest('button')) return; closeTrip(); });   // tap the banner again: back to all trips
    var people = s.participants || ['Me'];
    // v166: your real share (spends that are only someone else's, like Rahul's dues, are not in it), not total ÷ people
    var meBal = (s.balances || []).filter(function (b) { return b.name === 'Me'; })[0];
    if (people.length > 1 && s.totalSpent && meBal) hb.appendChild(el('span', 'th-share', 'Your share ' + money(Math.round(meBal.share))));
    root.appendChild(hb);
    // v166: who pays whom -- every payment that settles the trip, with Pay / Ask / Settled
    var wc = el('section', 'th-card th-who');
    var wh = el('div', 'th-card-h'); wh.appendChild(el('b', null, '💸 Who pays whom')); wc.appendChild(wh);
    // v167: fewest payments (default), or each person pays everyone they owe directly (netted per pair)
    var direct = settleMode() === 'direct';
    var sw = el('div', 'th-seg');
    [['direct', 'Pay each person directly'], ['fewest', 'Fewest payments']].forEach(function (o) {
      var b = el('button', 'th-seg-b' + ((direct ? 'direct' : 'fewest') === o[0] ? ' on' : ''), o[1]); b.type = 'button';
      b.addEventListener('click', function () { setSettleMode(o[0]); render(); });
      sw.appendChild(b);
    });
    wc.appendChild(sw);
    var payList = direct ? (s.pairs || []).map(function (x) { return { from: x.from, to: x.to, amount: x.amount, items: x.items }; }) : (s.transfers || []);
    wc.appendChild(el('p', 'th-muted th-seg-note', direct ? 'Everyone pays each person they owe, after netting what the two owe each other. More payments, each easy to follow.' : 'The fewest payments that settle everyone. Amounts per person are the same either way.'));
    if (!payList.length) wc.appendChild(el('p', 'th-muted', 'Everyone is square. 🎉'));
    // v169: grouped by payer -- "Rahul pays ₹X in total", then to whom; biggest payer first
    var outBy = {};
    payList.forEach(function (x) { outBy[x.from] = (outBy[x.from] || 0) + Math.round(x.amount * 100); });
    payList = payList.slice().sort(function (a, b) { return (outBy[b.from] - outBy[a.from]) || (b.amount - a.amount); });
    var lastFrom = null;
    payList.forEach(function (x) {
      if (x.from !== lastFrom) {
        lastFrom = x.from;
        var gh = el('div', 'th-pay-h');
        gh.appendChild(el('b', null, (x.from === 'Me' ? 'You pay' : x.from + ' pays')));
        gh.appendChild(el('b', 'owe', money(outBy[x.from] / 100) + ' in total'));
        wc.appendChild(gh);
      }
      var row = el('div', 'th-tr th-tr-act' + (x.from === 'Me' || x.to === 'Me' ? ' mine' : ''));
      var who = el('span', 'th-tr-t');
      who.appendChild(el('b', null, '→ ' + (x.to === 'Me' ? 'you' : x.to)));
      who.appendChild(el('span', 'th-tr-amt', money(Math.round(x.amount * 100) / 100)));
      if (direct && x.items && x.items.length) {   // what it is for (+ what the other owes back)
        var KLi = window.KharchaLedger;
        who.appendChild(el('small', 'th-tr-why', x.items.slice(0, 4).map(function (it) {
          return (it.kind === 'offset' ? '− ' : '') + (KLi && KLi.tripItemLabel ? KLi.tripItemLabel(it.label) : it.label) + ' ' + money(Math.round(it.amount * 100) / 100);
        }).join(' · ') + (x.items.length > 4 ? ' · +' + (x.items.length - 4) + ' more' : '')));
      }
      row.appendChild(who);
      var acts2 = el('span', 'th-tr-btns');
      function btn2(txt, cls, fn) { var b = el('button', 'th-tr-b ' + cls, txt); b.type = 'button'; b.addEventListener('click', function (ev) { ev.stopPropagation(); fn(); }); acts2.appendChild(b); }
      if (api.pay && x.from === 'Me') btn2('⚡ Pay', 'pay', function () { api.pay(trip, x.to, x.amount); });
      if (api.ask && x.to === 'Me') btn2('📲 Ask', 'ask', function () { api.ask(trip, x.from, x.amount); });
      if (api.settle) btn2('✓ Settled', 'done', function () { api.settle(trip, x.from, x.to, x.amount); });
      row.appendChild(acts2); wc.appendChild(row);
    });
    (s.balances || []).filter(function (b) { return payList.length && !payList.some(function (x) { return x.from === b.name; }); }).forEach(function (b) {
      var nh = el('div', 'th-pay-h th-pay-none');
      nh.appendChild(el('b', null, (b.name === 'Me' ? 'You pay' : b.name + ' pays') + ' nobody'));
      nh.appendChild(el('b', b.net > 0.5 ? 'get' : '', b.net > 0.5 ? 'gets back ' + money(Math.round(b.net * 100) / 100) : 'square'));
      wc.appendChild(nh);
    });
    root.appendChild(wc);
    root.appendChild(spentCard(s, people));


    // actions
    var acts = el('div', 'th-acts');
    var add = el('button', 'th-act primary', '＋ Add spend'); add.type = 'button';
    add.addEventListener('click', function () { ui.tools = true; render(); setTimeout(function () { var f = $('trip-exp-amt') || document.querySelector('#trips-sec input'); if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); } }, 60); });
    var sh = el('button', 'th-act', '🔗 Share link'); sh.type = 'button'; sh.addEventListener('click', function () { shareLink(trip); });
    var cp = el('button', 'th-act', '📋 Copy link'); cp.type = 'button'; cp.addEventListener('click', function () { copyLink(trip); });
    var sp = el('button', 'th-act', '🏷️ Categorize & Split'); sp.type = 'button'; sp.addEventListener('click', function () { location.href = 'split.html?trip=' + encodeURIComponent(trip); });
    var rn = el('button', 'th-act', '✏️ Rename'); rn.type = 'button'; rn.addEventListener('click', function () { ui.trip = null; api.rename(trip); });
    var dl = el('button', 'th-act danger', '🗑️ Delete trip'); dl.type = 'button'; dl.setAttribute('data-self-confirm', '');
    dl.addEventListener('click', function () { api.remove(trip, function () { closeTrip(); }); });
    acts.appendChild(add); acts.appendChild(sp); acts.appendChild(sh); acts.appendChild(cp); acts.appendChild(rn); if (api.remove) acts.appendChild(dl);
    var actsRow = acts;

    // people
    var pc = el('section', 'th-card');
    var ph = el('div', 'th-card-h'); ph.appendChild(el('b', null, '👥 People'));
    pc.appendChild(ph);
    var plist = el('div', 'th-people'), phones = api.phones();
    var bal = {}; (s.balances || []).forEach(function (b) { bal[b.name] = b; });
    people.forEach(function (p) {
      var row = el('div', 'th-person tap' + (ui.person === p ? ' on' : ''));
      row.setAttribute('role', 'button'); row.tabIndex = 0;
      row.addEventListener('click', function (ev) { if (ev.target.closest('button')) return; ui.person = ui.person === p ? null : p; render(); });
      row.appendChild(avatar(p));
      var t = el('div', 'th-p-t'); t.appendChild(el('b', null, p === 'Me' ? 'You' : p));
      var b = bal[p], net = b ? Math.round(b.net) : 0;
      t.appendChild(el('span', 'th-p-net' + (net > 0 ? ' get' : net < 0 ? ' owe' : ''), b ? 'Paid ' + money(b.paid) + (net > 0 ? ' · gets back ' + money(net) : net < 0 ? ' · owes ' + money(-net) : ' · settled') : ''));
      row.appendChild(t);
      if (p !== 'Me') {
        var send = el('button', 'th-mini', phoneDigits(phones[p]) ? '💬 Send link' : '🔗 Link'); send.type = 'button';
        send.addEventListener('click', function () { shareLink(trip, p); });
        row.appendChild(send);
        var rm = el('button', 'th-x', '×'); rm.type = 'button'; rm.setAttribute('aria-label', 'Remove ' + p + ' from this trip');
        rm.addEventListener('click', function () {
          var paid = b && b.paid > 0;
          K.confirmBox({ title: 'Remove ' + p + ' from ' + trip + '?', message: paid ? p + ' paid ' + money(b.paid) + ' on this trip. Those spends stay; the split is worked out again without ' + p + '.' : 'The split is worked out again without ' + p + '. You can undo this.', confirmText: 'Remove',
            onConfirm: function () { api.removeFriend(trip, p); } });
        });
        row.appendChild(rm);
      }
      plist.appendChild(row);
    });
    pc.appendChild(plist);
    if (ui.person && people.indexOf(ui.person) >= 0) pc.appendChild(personBreakdown(s, people, ui.person));
    else pc.appendChild(el('p', 'th-muted th-p-hint', 'Tap a name to see where they spent, what they share and whom they pay.'));
    var addRow = el('div', 'th-add-people');
    var nameIn = el('input', 'input th-name-in'); nameIn.placeholder = canPick() ? 'or type a name' : 'Friend\'s name'; nameIn.maxLength = 40;
    var mode = contactMode();
    if (mode) {
      var pick = el('button', 'th-act', '📇 Add from contacts'); pick.type = 'button';
      pick.addEventListener('click', function () {
        if (mode === 'update') {
          K.confirmBox({ title: 'Update the phone app', message: 'Picking friends from contacts needs the latest SpendTrack app. It installs over this one and keeps all your data. You can type a name for now.', confirmText: 'Download update',
            onConfirm: function () { window.open(APK_URL, '_blank'); } });
          return;
        }
        pick.disabled = true;
        pickContacts().then(function (list) { if (list.length) addPeople(trip, list); })
          .catch(function () { K.toast('Could not open contacts. Type the name instead.'); try { nameIn.focus(); } catch (e) {} })
          .then(function () { pick.disabled = false; });
      });
      addRow.appendChild(pick);
    }
    var addB = el('button', 'th-act', 'Add'); addB.type = 'button';
    var doAdd = function () { var v = nameIn.value.trim(); if (v) { addPeople(trip, [{ name: v }]); nameIn.value = ''; } };
    addB.addEventListener('click', doAdd); nameIn.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') doAdd(); });
    addRow.appendChild(nameIn); addRow.appendChild(addB);
    pc.appendChild(addRow);
    root.appendChild(pc);

    root.appendChild(actsRow);
    root.appendChild(modeCard(trip, people.length));
    var tc = tripCalendar(st.items);
    if (tc) {   // v166: folded until tapped, to keep the page calm
      var tcf = el('section', 'th-card th-fold' + (ui.calOpen ? ' open' : ''));
      var tch = el('div', 'th-card-h tap'); tch.appendChild(el('b', null, '📅 Trip calendar & categories')); tch.appendChild(el('span', 'th-muted', ui.calOpen ? '▾' : '▸'));
      tch.addEventListener('click', function () { ui.calOpen = !ui.calOpen; render(); });
      tcf.appendChild(tch); if (ui.calOpen) tcf.appendChild(tc);
      root.appendChild(tcf);
    }

    // day-by-day flow
    var fc = el('section', 'th-card');
    var selecting = ui.sel && ui.sel.trip === trip, picked = selecting ? ui.sel.ids : {};
    var fh = el('div', 'th-card-h'); fh.appendChild(el('span', null, '🗓️ Day by day'));
    if (st.items.length) {
      var fr = el('div', 'th-fh-r');
      if (!selecting) fr.appendChild(el('small', 'th-muted', 'Tap a spend to move it'));
      var selB = el('button', 'th-sel-b', selecting ? 'Done' : '☑️ Select'); selB.type = 'button';
      selB.addEventListener('click', function () { ui.sel = selecting ? null : { trip: trip, ids: {} }; ui.open = null; render(); });
      fr.appendChild(selB); fh.appendChild(fr);
    }
    fc.appendChild(fh);
    if (selecting) fc.appendChild(selectBar(trip, st.items, picked));
    if (!st.items.length) fc.appendChild(el('p', 'th-muted', 'No spends yet. Tap “Add spend”, or friends can add from the trip link.'));
    var byDay = {}, order = [];
    var diary = diaryTitles(st.items, trip);
    st.items.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (e) {
      var d = new Date(e.ts), k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
      if (!byDay[k]) { byDay[k] = { ts: e.ts, p: 0, items: [] }; order.push(k); }
      byDay[k].p += Math.round(e.amount * 100); byDay[k].items.push(e);
    });
    var t0 = st.first ? new Date(new Date(st.first).getFullYear(), new Date(st.first).getMonth(), new Date(st.first).getDate()).getTime() : 0;
    order.forEach(function (k, i) {
      var g = byDay[k], day = el('div', 'th-day');
      var gd = new Date(g.ts), dnum = t0 ? Math.round((new Date(gd.getFullYear(), gd.getMonth(), gd.getDate()).getTime() - t0) / 86400000) + 1 : i + 1;   // same Day numbers as the trip calendar
      var dh = el('div', 'th-day-h');
      dh.appendChild(el('span', 'th-dot', String(dnum)));
      var dt = el('div', 'th-day-t'); dt.appendChild(el('b', null, 'Day ' + dnum)); dt.appendChild(el('span', null, dayF.format(new Date(g.ts))));
      dh.appendChild(dt); dh.appendChild(el('b', 'th-day-amt', money(g.p / 100)));
      day.appendChild(dh);
      g.items.forEach(function (e) {
        var c = catOf(e.desc), r = el('div', 'th-item');
        var ic = el('span', 'th-ic', c.icon); ic.style.background = c.color + '1f'; r.appendChild(ic);
        var own = label(e.desc).slice(0, 40) || 'Spend', nice = diary[e.id];
        var t = el('div', 'th-it-t'); t.appendChild(el('b', null, nice || own));
        var who = api.payer(e.desc); t.appendChild(el('span', null, (who === 'Me' ? 'You paid' : who + ' paid') + ' · ' + (nice ? own : c.label) + ' · ' + new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date(e.ts))));
        r.appendChild(t); r.appendChild(el('b', 'th-it-a', money(e.amount)));
        r.setAttribute('role', 'button'); r.tabIndex = 0; r.classList.add('tap');
        if (selecting) {
          var cb = el('input', 'th-cb'); cb.type = 'checkbox'; cb.checked = !!picked[e.id]; cb.tabIndex = -1; cb.setAttribute('aria-label', 'Select ' + (nice || own));
          r.insertBefore(cb, r.firstChild);
          if (picked[e.id]) r.classList.add('picked');
          r.addEventListener('click', function () { if (picked[e.id]) delete picked[e.id]; else picked[e.id] = e; render(); });
        } else {
          if (ui.open === e.id) r.classList.add('open');
          r.setAttribute('aria-expanded', ui.open === e.id ? 'true' : 'false');
          r.addEventListener('click', function () { ui.open = ui.open === e.id ? null : e.id; ui.editing = null; render(); });
        }
        day.appendChild(r);
        if (!selecting && ui.open === e.id) day.appendChild(fixRow(trip, e, who));
      });
      fc.appendChild(day);
    });
    root.appendChild(fc);

    var more = el('button', 'th-tools', ui.tools ? 'Hide trip tools ▴' : 'More trip tools: budget, categories, add & settle ▾'); more.type = 'button';
    more.addEventListener('click', function () { ui.tools = !ui.tools; render(); });
    root.appendChild(more);
  }

  /* ---------- v155: fix spends that are not part of the trip ----------
     Trip mode logs every payment the phone sees, so a normal bill or a grocery run can land on the trip.
     Tap a spend: move it to Personal or Family (it leaves the split), or delete it. "Select" does many at once. */
  // v160: the choices open right under the spend, in the list. No pop-up: on some phones pop-ups were drawn
  // behind the page, so their buttons could not be reached. Moves happen at once and can be undone.
  function fixRow(trip, e, who) {
    var api = K.tripsApi, movable = api.canMove ? api.canMove(e) : !e.isGuestEntry;
    var box = el('div', 'th-fix');
    if (ui.editing === e.id && api.editSpend) return editBox(trip, e, box);
    box.appendChild(el('div', 'th-fix-q', (who === 'Me' ? 'You paid' : who + ' paid') + ' on ' + dayF.format(new Date(e.ts)) + '.' + (movable ? ' Change it, or move it out of ' + trip + ' (you can undo):' : ' A friend added it from the trip link: you can change it or delete it for everyone.')));
    var acts = el('div', 'th-acts');
    function btn(txt, cls, fn, selfConfirm, keepOpen) {
      var b = el('button', 'th-act ' + cls, txt); b.type = 'button';
      if (selfConfirm) b.setAttribute('data-self-confirm', '');   // Undo covers it; no extra pop-up
      b.addEventListener('click', function (ev) { ev.stopPropagation(); if (!keepOpen) ui.open = null; fn(); });
      acts.appendChild(b);
    }
    if (api.editSpend) btn('✏️ Edit', 'primary', function () { ui.editing = e.id; render(); }, true, true);
    if (movable && api.moveSpends) {
      btn('👤 Personal', '', function () { api.moveSpends([e], 'personal'); }, true);
      btn('🏠 Family', '', function () { api.moveSpends([e], 'family'); }, true);
    }
    btn('🗑️ Delete', 'danger', function () { api.deleteSpend(e); }, !e.isGuestEntry);   // a friend's spend cannot be undone: that one still asks
    btn('Cancel', 'ghost', function () { render(); }, true);
    box.appendChild(acts);
    return box;
  }
  // v166: one person's side of the trip: where they spent, what they share, what is only theirs, whom they pay
  function tripMapped(s) {
    var KL = window.KharchaLedger, api = K.tripsApi;
    return (s.entries || []).map(function (e) {
      var settle = api.isSettlement(e);
      return { id: e.id, label: KL.tripItemLabel ? KL.tripItemLabel(e.desc) : e.desc, amount: e.amount, ts: e.ts,
        payer: api.payer(e.desc), splitAmong: e.splitAmong || (K.parseTripSplit ? K.parseTripSplit(e.desc) : null),
        isSettlement: settle, payee: settle && KL.parseTripSettlementPayee ? KL.parseTripSettlementPayee(e.desc, 'Me') : null };
    });
  }
  // v168: What everyone spent -- each person's spends and who each was split among, at the top of the trip
  function spentCard(s, people) {
    var KL = window.KharchaLedger, card = el('section', 'th-card th-spent');
    var h = el('div', 'th-card-h'); h.appendChild(el('b', null, '🧾 What everyone spent')); card.appendChild(h);
    if (!KL || !KL.tripPersonView) return card;
    var mapped = tripMapped(s), nm = function (n) { return n === 'Me' ? 'You' : n; };
    (s.balances || []).slice().sort(function (a, b) { return b.paid - a.paid; }).forEach(function (b) {
      var v = KL.tripPersonView(mapped, people, 'Me', b.name);
      var g = el('div', 'th-sp-g');
      var gh = el('div', 'th-sp-h');
      gh.appendChild(avatar(b.name));
      var t = el('div', 'th-sp-ht'); t.appendChild(el('b', null, nm(b.name)));
      t.appendChild(el('small', null, v.paidItems.length ? 'paid ' + money(v.paid) + ' · ' + v.paidItems.length + (v.paidItems.length === 1 ? ' spend' : ' spends') + ' · share ' + money(Math.round(v.share)) : 'paid nothing yet · share ' + money(Math.round(v.share))));
      gh.appendChild(t);
      gh.appendChild(el('span', 'th-sp-net ' + (v.net > 0.5 ? 'get' : v.net < -0.5 ? 'owe' : ''), v.net > 0.5 ? 'gets ' + money(Math.round(v.net)) : v.net < -0.5 ? 'owes ' + money(Math.round(-v.net)) : 'square'));
      g.appendChild(gh);
      var all = !!(ui.spentOpen || {})[b.name], items = all ? v.paidItems : v.paidItems.slice(0, 3);
      items.forEach(function (x) {
        var r = el('div', 'th-sp-i'), l = el('div', 'th-sp-il');
        l.appendChild(el('span', null, x.label));
        var w = x.everyone ? 'split among everyone (' + x.splitWith.length + ')' : x.splitWith.length === 1 ? 'only for ' + nm(x.splitWith[0]) : 'split among ' + x.splitWith.map(nm).join(', ');
        l.appendChild(el('small', null, (x.ts ? shortF.format(new Date(x.ts)) + ' · ' : '') + w + (x.splitWith.length > 1 ? ' · ' + money(x.perHead) + ' each' : '')));
        r.appendChild(l); r.appendChild(el('b', null, money(x.amount)));
        g.appendChild(r);
      });
      if (v.paidItems.length > 3) {
        var more = el('button', 'th-sp-more', all ? 'Show less' : 'Show all ' + v.paidItems.length + ' spends'); more.type = 'button';
        more.addEventListener('click', function () { ui.spentOpen = ui.spentOpen || {}; ui.spentOpen[b.name] = !all; render(); });
        g.appendChild(more);
      }
      card.appendChild(g);
    });
    return card;
  }
  function personBreakdown(s, people, person) {
    var KL = window.KharchaLedger, api = K.tripsApi, box = el('div', 'th-pd');
    if (!KL || !KL.tripPersonView) return box;
    var mapped = tripMapped(s);
    var v = KL.tripPersonView(mapped, people, 'Me', person, { direct: settleMode() === 'direct' });
    var nm = function (n) { return n === 'Me' ? 'You' : n; }, who = nm(v.name);
    var sf = function (ts) { return ts ? shortF.format(new Date(ts)) : ''; };
    var head = el('div', 'th-pd-h');
    head.appendChild(el('b', null, who));
    head.appendChild(el('span', 'th-pd-net ' + (v.net > 0.5 ? 'get' : v.net < -0.5 ? 'owe' : ''), v.net > 0.5 ? 'gets back ' + money(v.net) : v.net < -0.5 ? 'owes ' + money(-v.net) : 'all square ✓'));
    box.appendChild(head);
    var stats = el('div', 'th-pd-stats');
    [['Paid', v.paid], ['Share', v.share]].forEach(function (x) { var c = el('div'); c.appendChild(el('small', null, x[0])); c.appendChild(el('b', null, money(x[1]))); stats.appendChild(c); });
    box.appendChild(stats);
    function line(sec, title, amt, meta, tone) {
      var r = el('div', 'th-pd-line'); var l = el('div', 'th-pd-l'); l.appendChild(el('span', null, title)); if (meta) l.appendChild(el('small', null, meta));
      r.appendChild(l); r.appendChild(el('b', 'th-pd-a' + (tone ? ' ' + tone : ''), amt)); sec.appendChild(r);
    }
    function sec(title, cls) { var x = el('div', 'th-pd-sec' + (cls ? ' ' + cls : '')); x.appendChild(el('div', 'th-pd-st', title)); box.appendChild(x); return x; }
    if (v.pays.length || v.gets.length) {
      var w = sec('💸 To settle', 'settle');
      v.pays.forEach(function (x) { line(w, who + ' → ' + nm(x.to), money(x.amount), '', 'owe'); });
      v.gets.forEach(function (x) { line(w, nm(x.from) + ' → ' + who, money(x.amount), '', 'get'); });
    }
    if (v.ownItems.length) {
      var o = sec('🎯 Only for ' + who + ' · ' + money(v.ownItems.reduce(function (a, x) { return a + x.amount; }, 0)), 'own');
      v.ownItems.forEach(function (x) { line(o, x.label, money(x.amount), 'paid by ' + nm(x.payer) + ' · ' + sf(x.ts)); });
    }
    var pd = sec('🧾 Paid by ' + who + ' (' + v.paidItems.length + ')');
    if (!v.paidItems.length) pd.appendChild(el('p', 'th-muted', 'Nothing yet.'));
    v.paidItems.forEach(function (x) {
      var w2 = x.everyone ? 'everyone (' + x.splitWith.length + ')' : x.splitWith.length === 1 ? 'only ' + nm(x.splitWith[0]) : x.splitWith.map(nm).join(', ');
      line(pd, x.label, money(x.amount), sf(x.ts) + ' · for ' + w2 + (x.splitWith.length > 1 ? ' · ' + money(x.perHead) + ' each' : ''));
    });
    var sh = sec('🍽️ ' + who + '\'s share of others\' spends (' + v.shareItems.length + ')');
    if (!v.shareItems.length) sh.appendChild(el('p', 'th-muted', 'Nothing yet.'));
    v.shareItems.forEach(function (x) { line(sh, x.label, money(x.myShare), 'paid by ' + nm(x.payer) + ' · ' + money(x.amount) + ' ÷ ' + x.splitWith.length + ' · ' + sf(x.ts)); });
    if (v.settled.length) {
      var d = sec('✅ Already settled');
      v.settled.forEach(function (x) { line(d, nm(x.from) + ' paid ' + nm(x.to), money(x.amount), sf(x.ts), 'get'); });
    }
    return box;
  }

  // v164: change a trip spend's amount or what it was for, right in the list
  function editBox(trip, e, box) {
    var api = K.tripsApi;
    box.appendChild(el('div', 'th-fix-q', e.isGuestEntry ? 'Change this spend for everyone on the trip:' : 'Change this spend (you can undo):'));
    var amt = el('input', 'input th-ed-amt'); amt.type = 'number'; amt.inputMode = 'decimal'; amt.step = '0.01'; amt.min = '0'; amt.value = Number(e.amount);
    var lab = el('input', 'input th-ed-lab'); lab.maxLength = 60; lab.value = label(e.desc) || '';
    [amt, lab].forEach(function (i) { i.addEventListener('click', function (ev) { ev.stopPropagation(); }); });
    var row = el('div', 'th-ed'); row.appendChild(amt); row.appendChild(lab); box.appendChild(row);
    var err = el('div', 'th-fix-q th-ed-err'); err.hidden = true; box.appendChild(err);
    var acts = el('div', 'th-acts');
    var save = el('button', 'th-act primary', 'Save'); save.type = 'button'; save.setAttribute('data-self-confirm', '');
    var cancel = el('button', 'th-act ghost', 'Cancel'); cancel.type = 'button'; cancel.setAttribute('data-self-confirm', '');
    save.addEventListener('click', function (ev) {
      ev.stopPropagation(); err.hidden = true; save.disabled = true;
      api.editSpend(e, amt.value, lab.value).then(function () { ui.editing = null; ui.open = null; render(); })
        .catch(function (x) { err.textContent = (x && x.message) || 'Could not save. Try again.'; err.hidden = false; save.disabled = false; });
    });
    cancel.addEventListener('click', function (ev) { ev.stopPropagation(); ui.editing = null; render(); });
    acts.appendChild(save); acts.appendChild(cancel); box.appendChild(acts);
    setTimeout(function () { try { amt.focus(); } catch (x) {} }, 30);
    return box;
  }

  function selectBar(trip, items, picked) {
    var api = K.tripsApi, bar = el('div', 'th-selbar' + (window.KharchaNative ? ' native' : ''));
    var list = items.filter(function (e) { return picked[e.id]; });
    var tot = list.reduce(function (s, e) { return s + Math.round(e.amount * 100); }, 0) / 100;
    var top = el('div', 'th-selbar-t');
    top.appendChild(el('b', null, list.length ? list.length + ' selected · ' + money(tot) : 'Tap the spends that are not part of the trip'));
    var all = el('button', 'th-sel-b', list.length === items.length ? 'Clear' : 'All'); all.type = 'button';
    all.addEventListener('click', function () {
      var clear = list.length === items.length;
      Object.keys(picked).forEach(function (k) { delete picked[k]; });
      if (!clear) items.forEach(function (e) { picked[e.id] = e; });
      render();
    });
    top.appendChild(all); bar.appendChild(top);
    var acts = el('div', 'th-acts');
    var movable = list.filter(function (e) { return api.canMove ? api.canMove(e) : !e.isGuestEntry; });
    function done() { ui.sel = null; render(); }
    function btn(txt, cls, enabled, fn) { var b = el('button', 'th-act ' + cls, txt); b.type = 'button'; b.disabled = !enabled; b.addEventListener('click', fn); acts.appendChild(b); }
    // v160: no confirm pop-up (it could be hidden behind the page on some phones): it happens at once, with Undo.
    btn('👤 Personal', 'primary', movable.length > 0, function () { api.moveSpends(movable, 'personal'); done(); });
    btn('🏠 Family', '', movable.length > 0, function () { api.moveSpends(movable, 'family'); done(); });
    var guests = list.filter(function (e) { return e.isGuestEntry; }).length;
    btn('🗑️ Delete', 'danger', list.length > 0, function () {
      var go = function () { api.deleteSpends ? api.deleteSpends(list) : list.forEach(api.deleteSpend); done(); };
      if (!guests) { go(); return; }   // your own spends: Undo brings them back
      K.confirmBox({ title: 'Delete ' + list.length + ' spends?', isDanger: true, message: guests + ' of them were added by friends from the trip link: those go for everyone and cannot be undone.', confirmText: 'Delete', onConfirm: go });
    });
    if (!guests) acts.lastChild.setAttribute('data-self-confirm', '');
    if (list.length > movable.length) bar.appendChild(el('small', 'th-muted', (list.length - movable.length) + ' added by friends from the trip link can only be deleted.'));
    bar.appendChild(acts);
    return bar;
  }

  var lastHtml = null;
  function render() {
    var sec = $('trips-sec'); if (!sec || !K.tripsApi) return;
    var root = $('trips-home');
    if (!root) { root = el('div', 'trips-home'); root.id = 'trips-home'; sec.insertBefore(root, sec.firstChild); lastHtml = null; }
    if (ui.trip && K.tripsApi.list().indexOf(ui.trip) < 0) ui.trip = null;
    // v157: the app re-renders often (each background refresh). Rebuilding the page every time replaced the
    // buttons under your finger, so a tap that landed mid-rebuild did nothing. Swap only when something changed.
    if (ui.editing && root.querySelector('.th-ed input') && ui.trip) return;   // v164: don't redraw over an open edit
    var fresh = el('div');
    if (ui.trip) renderTrip(fresh, ui.trip); else renderList(fresh);
    var html = fresh.innerHTML;
    if (html !== lastHtml || !root.firstChild) {
      lastHtml = html; root.textContent = '';
      while (fresh.firstChild) root.appendChild(fresh.firstChild);
    }
    sec.classList.toggle('th-on', true);
    sec.classList.toggle('th-tools-open', !!(ui.trip && ui.tools));
  }
  document.addEventListener('kharcha:render', function () { var sec = $('trips-sec'); if (sec && !sec.hidden) render(); });
  // re-render when the Trips page is opened
  var mo = new MutationObserver(function () { var sec = $('trips-sec'); if (sec && !sec.hidden) render(); });
  function watch() { var sec = $('trips-sec'); if (sec) mo.observe(sec, { attributes: true, attributeFilter: ['hidden'] }); else setTimeout(watch, 300); }
  watch();
})();
