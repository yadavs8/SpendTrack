(function () {
  'use strict';

  var CFG = window.KHARCHA_CONFIG || null;
  var KL = window.KharchaLedger;
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function money(v) {
    return '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._tm);
    toast._tm = setTimeout(function () { t.hidden = true; }, 3000);
  }

  if (!CFG || !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.supabase) {
    $('user-sub').textContent = 'Missing Supabase config (config.js).';
    return;
  }

  var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  var MIRROR_KEY = 'kharcha_trip_mirror_map';
  var CAT_OVERRIDE_KEY = 'kharcha_trip_cat_overrides';

  var state = {
    user: null,
    settings: {},
    dailyRows: [],
    tripsRows: [],
    tripExpensesByTripId: {},
    tripMembersByTripId: {},
    selectedTrip: '',
    activeTab: 'categorize',
    catFilter: '',
    search: '',
    bulkMode: false,
    selectedIds: {},
    openCatRowId: '',
    addCat: 'food',
    addPayer: 'Me',
    addSplit: null,
    editingItem: null,
    editCat: 'other',
    editPayer: 'Me',
    editSplit: null
  };

  /* ---------- Mirror Map & Settings Helpers ---------- */
  function loadMirrorMap() {
    try { return JSON.parse(localStorage.getItem(MIRROR_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveMirrorMap(m) {
    try { localStorage.setItem(MIRROR_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function getSetting(k, fallback) {
    if (state.settings && state.settings[k] !== undefined && state.settings[k] !== null) return state.settings[k];
    try {
      var v = localStorage.getItem(k);
      return v !== null ? v : fallback;
    } catch (e) { return fallback; }
  }
  async function setSetting(k, val) {
    state.settings[k] = val;
    try {
      if (val === null || val === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, String(val));
    } catch (e) {}
    if (!state.user) return;
    await sb.from('kharcha_settings').upsert({
      user_id: state.user.id,
      data: state.settings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
  }
  function loadJsonSetting(k, fallback) {
    var raw = getSetting(k, '');
    if (!raw) return fallback;
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  }
  function getCatOverrides() {
    var o = loadJsonSetting(CAT_OVERRIDE_KEY, {});
    return (o && typeof o === 'object') ? o : {};
  }

  function myDisplayName() {
    var raw = String(getSetting('kharcha_owner_identity', '')).split(',')[0].trim();
    if (!raw || /^(me|me \(you\))$/i.test(raw)) return 'Sanjeev Yadav';
    return raw;
  }
  function isOwnerName(name) {
    var s = String(name || '').trim().toLowerCase();
    var my = myDisplayName().toLowerCase();
    return s === 'me' || s === 'me (you)' || s.indexOf('me (') === 0 || s === my || s === 'sanjeev' || s === 'sanjeev yadav';
  }
  function canonName(name) {
    return isOwnerName(name) ? 'Me' : String(name || '').trim();
  }
  function displayName(name) {
    return isOwnerName(name) ? 'You' : String(name || '').trim();
  }

  function parsePayer(desc) {
    var m = String(desc || '').match(/\[Paid by ([^\]]+)\]/i);
    if (m && m[1]) return canonName(m[1]);
    return 'Me';
  }
  function parseSplit(desc) {
    var m = String(desc || '').match(/\[Split:\s*([^\]]+)\]/i);
    if (!m || !m[1]) return null;
    var out = [];
    m[1].split(',').forEach(function (x) {
      var c = canonName(x);
      if (c && out.indexOf(c) < 0) out.push(c);
    });
    return out.length ? out : null;
  }
  function stripMetaTags(desc) {
    return String(desc || '')
      .replace(/\[Paid by [^\]]+\]/gi, ' ')
      .replace(/\[Split:\s*[^\]]+\]/gi, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function cleanScopePrefix(desc) {
    return String(desc || '')
      .replace(/^[✈\u2708\uFE0F\uD83D\uDEEB\uD83D\uDEEC]+\s*[^:\[]+:\s*/u, '')
      .replace(/^\s*trip\s*:\s*/i, '')
      .trim();
  }

  function getSavedTrips() {
    var arr = loadJsonSetting('kharcha_all_trips', []);
    return Array.isArray(arr) ? arr.filter(Boolean) : [];
  }

  function getAllTripNames() {
    var seen = {}, list = [];
    function add(name) {
      var n = String(name || '').trim();
      if (!n) return;
      var k = n.toLowerCase();
      if (seen[k]) return;
      seen[k] = true;
      list.push(n);
    }
    getSavedTrips().forEach(add);
    state.tripsRows.forEach(function (t) { add(t.name); });
    state.dailyRows.forEach(function (r) {
      var tn = KL.extractTripName(r.description);
      if (tn && tn.toLowerCase() !== 'trip') add(tn);
    });
    if (!list.length) {
      var hasGeneric = state.dailyRows.some(function (r) { return KL.extractTripName(r.description); });
      if (hasGeneric) add('Trip');
    }
    return list;
  }

  function getTripRow(tripName) {
    var low = String(tripName || '').trim().toLowerCase();
    return state.tripsRows.find(function (t) { return String(t.name || '').trim().toLowerCase() === low; }) || null;
  }

  function getFriends(tripName) {
    var set = { 'Me': 'Me' };
    var saved = loadJsonSetting('kharcha_trip_friends_' + tripName, []);
    if (Array.isArray(saved)) {
      saved.forEach(function (f) {
        var c = canonName(f);
        if (c) set[c.toLowerCase()] = c;
      });
    }
    var tr = getTripRow(tripName);
    if (tr) {
      (state.tripMembersByTripId[tr.id] || []).forEach(function (m) {
        var c = canonName(m.display_name);
        if (c) set[c.toLowerCase()] = c;
      });
      (state.tripExpensesByTripId[tr.id] || []).forEach(function (e) {
        var p = canonName(e.added_by_name);
        if (p) set[p.toLowerCase()] = p;
        if (Array.isArray(e.split_among)) {
          e.split_among.forEach(function (n) {
            var c = canonName(n);
            if (c) set[c.toLowerCase()] = c;
          });
        }
      });
    }
    return Object.keys(set).map(function (k) { return set[k]; });
  }

  async function saveFriends(tripName, list) {
    var clean = [];
    list.forEach(function (n) {
      var c = canonName(n);
      if (c && c !== 'Me' && clean.indexOf(c) < 0) clean.push(c);
    });
    await setSetting('kharcha_trip_friends_' + tripName, JSON.stringify(clean));
    // Also update kharcha_all_trips if needed
    var all = getSavedTrips();
    if (!all.some(function (t) { return t.toLowerCase() === tripName.toLowerCase(); })) {
      all.push(tripName);
      await setSetting('kharcha_all_trips', JSON.stringify(all));
    }
  }

  function isIgnoredRow(r) {
    var k = r.kind || '';
    if (k === 'income' || k === 'transfer' || k === 'cash_withdrawal') return true;
    return /^\s*(?:💰|🔁|📈|💵)/u.test(r.description || '');
  }

  /* ---------- Unified Trip Items (Owner daily_expenses + Shared trip_expenses) ---------- */
  function getTripItems(tripName) {
    var filterLow = String(tripName || '').trim().toLowerCase();
    var namedTrips = getAllTripNames().filter(function (t) { return t.toLowerCase() !== 'trip'; });
    var overrides = getCatOverrides();
    var mirrorMap = loadMirrorMap();
    var tr = getTripRow(tripName);
    var sharedRows = tr ? (state.tripExpensesByTripId[tr.id] || []) : [];

    var ownerDaily = state.dailyRows.filter(function (r) {
      if (isIgnoredRow(r)) return false;
      var tn = KL.extractTripName(r.description).toLowerCase();
      if (!tn) return false;
      if (tn !== 'trip') return tn === filterLow;
      if (namedTrips.length <= 1) return true;
      return String(r.description || '').toLowerCase().includes(filterLow);
    });

    var matchedSharedIds = {};
    var items = ownerDaily.map(function (r) {
      var mirrorId = mirrorMap[r.id] || null;
      var matched = mirrorId ? sharedRows.find(function (sr) { return sr.id === mirrorId; }) : null;
      if (!matched) {
        var rTs = Date.parse(r.spent_at);
        var rLabel = KL.tripItemLabel(r.description).toLowerCase();
        matched = sharedRows.find(function (sr) {
          if (sr.member_id || matchedSharedIds[sr.id]) return false;
          if (Math.abs(Number(sr.amount) - Number(r.amount)) >= 0.01) return false;
          var dt = Math.abs(Date.parse(sr.spent_at) - rTs);
          return dt < 60000 || (dt < 86400000 && KL.tripItemLabel(sr.description).toLowerCase() === rLabel);
        }) || null;
      }
      if (matched) matchedSharedIds[matched.id] = true;

      var effectiveDesc = (matched && matched.description && matched.description.length > r.description.length)
        ? matched.description : r.description;
      var catKey = overrides[r.id] || KL.parseExplicitTripCategory(r.description) ||
        (matched && KL.parseExplicitTripCategory(matched.description)) ||
        KL.tripSplitCategory(effectiveDesc).key;

      return {
        id: 'daily:' + r.id,
        dailyId: r.id,
        sharedId: matched ? matched.id : null,
        source: 'daily',
        isGuest: false,
        amount: Number(r.amount),
        rawDesc: r.description,
        sharedDesc: matched ? matched.description : cleanScopePrefix(stripMetaTags(r.description)),
        label: KL.tripItemLabel(effectiveDesc),
        catKey: catKey,
        cat: KL.tripSplitCategory('[' + catKey + '] ' + KL.tripItemLabel(effectiveDesc)),
        payer: parsePayer(r.description),
        splitAmong: (matched && Array.isArray(matched.split_among) && matched.split_among.length)
          ? matched.split_among.map(canonName) : parseSplit(r.description),
        ts: Date.parse(r.spent_at),
        spentAt: r.spent_at,
        synced: !!matched,
        isSettlement: KL.isTripSettlement(r.description)
      };
    });

    sharedRows.forEach(function (sr) {
      if (matchedSharedIds[sr.id]) return;
      // Guest expense or owner shared-only row
      var ov = overrides[sr.id];
      var catKey = ov || KL.tripSplitCategory(sr.description).key;
      items.push({
        id: 'shared:' + sr.id,
        dailyId: null,
        sharedId: sr.id,
        source: sr.member_id ? 'guest' : 'shared_only',
        isGuest: !!sr.member_id,
        amount: Number(sr.amount),
        rawDesc: sr.description,
        sharedDesc: sr.description,
        label: KL.tripItemLabel(sr.description),
        catKey: catKey,
        cat: KL.tripSplitCategory('[' + catKey + '] ' + KL.tripItemLabel(sr.description)),
        payer: canonName(sr.added_by_name),
        splitAmong: (Array.isArray(sr.split_among) && sr.split_among.length) ? sr.split_among.map(canonName) : null,
        ts: Date.parse(sr.spent_at),
        spentAt: sr.spent_at,
        synced: true,
        isSettlement: KL.isTripSettlement(sr.description)
      });
    });

    items.sort(function (a, b) { return b.ts - a.ts; });
    return items;
  }

  /* ---------- Data Fetching ---------- */
  async function fetchAllData() {
    if (!state.user) return;
    // 1. Settings
    var sRes = await sb.from('kharcha_settings').select('data').maybeSingle();
    if (!sRes.error && sRes.data && sRes.data.data) state.settings = sRes.data.data;

    // 2. Daily expenses (paginated up to 3000)
    var allDaily = [];
    for (var page = 0; page < 3; page++) {
      var from = page * 1000, to = from + 999;
      var dRes = await sb.from('daily_expenses')
        .select('id, amount, description, spent_at, kind, method')
        .order('spent_at', { ascending: false })
        .range(from, to);
      if (dRes.error) throw dRes.error;
      if (!dRes.data || !dRes.data.length) break;
      allDaily = allDaily.concat(dRes.data);
      if (dRes.data.length < 1000) break;
    }
    state.dailyRows = allDaily;

    // 3. Trips & shared trip_expenses
    var tRes = await sb.from('trips').select('*').order('created_at', { ascending: false });
    state.tripsRows = (!tRes.error && tRes.data) ? tRes.data : [];
    state.tripExpensesByTripId = {};
    state.tripMembersByTripId = {};

    if (state.tripsRows.length) {
      var ids = state.tripsRows.map(function (t) { return t.id; });
      var teRes = await sb.from('trip_expenses').select('*').in('trip_id', ids).order('spent_at', { ascending: false });
      if (!teRes.error && teRes.data) {
        teRes.data.forEach(function (e) {
          if (!state.tripExpensesByTripId[e.trip_id]) state.tripExpensesByTripId[e.trip_id] = [];
          state.tripExpensesByTripId[e.trip_id].push(e);
        });
      }
      var tmRes = await sb.from('trip_members').select('*').in('trip_id', ids);
      if (!tmRes.error && tmRes.data) {
        tmRes.data.forEach(function (m) {
          if (!state.tripMembersByTripId[m.trip_id]) state.tripMembersByTripId[m.trip_id] = [];
          state.tripMembersByTripId[m.trip_id].push(m);
        });
      }
    }

    var allTrips = getAllTripNames();
    var qTrip = new URLSearchParams(location.search).get('trip');
    if (qTrip && allTrips.some(function (t) { return t.toLowerCase() === qTrip.toLowerCase(); })) {
      state.selectedTrip = allTrips.find(function (t) { return t.toLowerCase() === qTrip.toLowerCase(); });
    } else if (!state.selectedTrip || allTrips.indexOf(state.selectedTrip) < 0) {
      var active = String(getSetting('kharcha_active_trip', '')).trim();
      state.selectedTrip = (active && allTrips.indexOf(active) >= 0) ? active : (allTrips[0] || '');
    }
  }

  /* ---------- Mutations ---------- */
  async function ensureTripRow(tripName, enableInvite) {
    var existing = getTripRow(tripName);
    if (!existing) {
      var res = await sb.rpc('trip_get_or_create', { p_name: tripName });
      if (res.error) throw res.error;
      existing = res.data;
      state.tripsRows.unshift(existing);
    }
    if (enableInvite && (!existing.invite_token || !existing.invite_enabled)) {
      var inv = await sb.rpc('trip_set_invite', { p_trip_id: existing.id, p_enabled: true, p_regenerate: !existing.invite_token });
      if (inv.error) throw inv.error;
      existing = inv.data;
      state.tripsRows = state.tripsRows.map(function (t) { return t.id === existing.id ? existing : t; });
    }
    // Keep owner UPI synced on trip
    var myUpi = String(getSetting('kharcha_my_upi', '')).trim().toLowerCase();
    var row = { owner_name: myDisplayName() };
    if (/^[a-z0-9._-]{2,64}@[a-z][a-z0-9.-]{1,30}$/i.test(myUpi)) row.owner_upi = myUpi;
    await sb.from('trips').update(row).eq('id', existing.id);
    return existing;
  }

  function buildDailyDesc(tripName, catKey, label, payer, splitList) {
    var prefix = '✈️ ' + tripName + ': ';
    var payerTag = (payer && payer !== 'Me') ? (' [Paid by ' + payer + ']') : '';
    var splitTag = (Array.isArray(splitList) && splitList.length) ? (' [Split: ' + splitList.join(', ') + ']') : '';
    var base = prefix + cleanScopePrefix(stripMetaTags(label)) + payerTag + splitTag;
    return KL.applyTripCategoryTag(base, catKey, 60);
  }

  function buildSharedDesc(catKey, label) {
    var clean = cleanScopePrefix(stripMetaTags(label));
    return KL.applyTripCategoryTag(clean, catKey, 80);
  }

  async function updateItemCategory(item, catKey) {
    if (item.isGuest) {
      var ov = getCatOverrides();
      ov[item.sharedId] = catKey;
      await setSetting(CAT_OVERRIDE_KEY, JSON.stringify(ov));
      toast('Category updated');
      return;
    }
    if (item.source === 'daily') {
      var newDailyDesc = KL.applyTripCategoryTag(item.rawDesc, catKey, 60);
      var up = await sb.from('daily_expenses').update({ description: newDailyDesc }).eq('id', item.dailyId);
      if (up.error) throw up.error;
      if (item.sharedId) {
        var tr = await ensureTripRow(state.selectedTrip, false);
        await sb.from('trip_expenses').delete().eq('id', item.sharedId);
        var newSharedDesc = buildSharedDesc(catKey, item.label);
        var added = await sb.rpc('trip_add_owner_expense', {
          p_trip_id: tr.id,
          p_added_by_name: item.payer === 'Me' ? myDisplayName() : item.payer,
          p_amount: item.amount,
          p_description: newSharedDesc,
          p_spent_at: item.spentAt,
          p_split_among: item.splitAmong && item.splitAmong.length ? item.splitAmong.map(function (n) { return n === 'Me' ? myDisplayName() : n; }) : null
        });
        if (!added.error && added.data) {
          var map = loadMirrorMap();
          map[item.dailyId] = added.data.id;
          saveMirrorMap(map);
        }
      }
    } else if (item.source === 'shared_only') {
      var tr2 = await ensureTripRow(state.selectedTrip, false);
      await sb.from('trip_expenses').delete().eq('id', item.sharedId);
      var newSharedDesc2 = buildSharedDesc(catKey, item.label);
      await sb.rpc('trip_add_owner_expense', {
        p_trip_id: tr2.id,
        p_added_by_name: item.payer === 'Me' ? myDisplayName() : item.payer,
        p_amount: item.amount,
        p_description: newSharedDesc2,
        p_spent_at: item.spentAt,
        p_split_among: item.splitAmong && item.splitAmong.length ? item.splitAmong.map(function (n) { return n === 'Me' ? myDisplayName() : n; }) : null
      });
    }
    toast('Tagged as ' + KL.tripSplitCategory('[' + catKey + ']').short);
  }

  async function syncAllToGroup(tripName) {
    if (!tripName) return;
    var tr = await ensureTripRow(tripName, true);
    var items = getTripItems(tripName);
    var unsynced = items.filter(function (i) { return !i.synced && i.source === 'daily'; });
    if (!unsynced.length) {
      toast('All trip expenses are already synced!');
      await fetchAllData();
      render();
      return;
    }
    var map = loadMirrorMap();
    var pushed = 0;
    for (var idx = 0; idx < unsynced.length; idx++) {
      var it = unsynced[idx];
      var sharedDesc = it.isSettlement ? cleanScopePrefix(it.rawDesc) : buildSharedDesc(it.catKey, it.label);
      var res = await sb.rpc('trip_add_owner_expense', {
        p_trip_id: tr.id,
        p_added_by_name: it.payer === 'Me' ? myDisplayName() : it.payer,
        p_amount: it.amount,
        p_description: sharedDesc,
        p_spent_at: it.spentAt,
        p_split_among: it.splitAmong && it.splitAmong.length ? it.splitAmong.map(function (n) { return n === 'Me' ? myDisplayName() : n; }) : null
      });
      if (!res.error && res.data) {
        map[it.dailyId] = res.data.id;
        pushed++;
      }
    }
    saveMirrorMap(map);
    await fetchAllData();
    render();
    toast('Synced ' + pushed + ' expense' + (pushed === 1 ? '' : 's') + ' to shared group');
  }

  function buildShareUrl(tripRow, friends) {
    if (!tripRow || !tripRow.invite_token) return '';
    var base = location.origin + location.pathname.replace(/[^/]*$/, '') + 'trip.html?t=' + encodeURIComponent(tripRow.invite_token);
    var names = friends.map(function (f) { return f === 'Me' ? myDisplayName() : f; });
    if (names.length) base += '&f=' + encodeURIComponent(names.join(','));
    return base;
  }

  /* ---------- Rendering ---------- */
  function renderCategoryChips(container, selectedKey, onPick) {
    container.textContent = '';
    KL.TRIP_SPLIT_CATS.forEach(function (c) {
      var b = el('button', 'chip' + (selectedKey === c.key ? ' active' : ''), c.emoji + ' ' + c.short);
      b.type = 'button';
      b.addEventListener('click', function () { onPick(c.key); });
      container.appendChild(b);
    });
  }

  function renderPersonChips(container, friends, selected, multi, onToggle) {
    container.textContent = '';
    friends.forEach(function (f) {
      var isActive = multi
        ? (!selected || selected.indexOf(f) >= 0)
        : (selected === f);
      var b = el('button', 'chip' + (isActive ? ' active' : ''), displayName(f));
      b.type = 'button';
      b.addEventListener('click', function () { onToggle(f); });
      container.appendChild(b);
    });
  }

  function computeSettlement(tripName, items, friends) {
    var mapped = items.map(function (it) {
      var payee = null;
      if (it.isSettlement) {
        payee = KL.parseTripSettlementPayee(it.rawDesc, 'Me') || (it.splitAmong && it.splitAmong[0]) || null;
      }
      return {
        id: it.id,
        label: it.label,
        amount: it.amount,
        payer: it.payer,
        payee: payee,
        splitAmong: it.splitAmong,
        isSettlement: it.isSettlement
      };
    });
    return KL.tripSettlement(mapped, friends, 'Me');
  }

  function render() {
    var allTrips = getAllTripNames();
    var sel = $('trip-select');
    sel.textContent = '';
    if (!allTrips.length) {
      var opt = el('option', null, 'No trips yet — create one');
      opt.value = '';
      sel.appendChild(opt);
    } else {
      allTrips.forEach(function (t) {
        var o = el('option', null, '✈️ ' + t);
        o.value = t;
        if (t === state.selectedTrip) o.selected = true;
        sel.appendChild(o);
      });
    }

    // Tabs visibility
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === state.activeTab);
    });
    ['categorize', 'settle', 'share', 'add'].forEach(function (tab) {
      $('panel-' + tab).hidden = state.activeTab !== tab;
    });

    var tripName = state.selectedTrip;
    var items = tripName ? getTripItems(tripName) : [];
    var nonSettle = items.filter(function (i) { return !i.isSettlement; });
    var totalSpend = nonSettle.reduce(function (s, i) { return s + i.amount; }, 0);
    var uncatCount = nonSettle.filter(function (i) { return i.catKey === 'other'; }).length;
    var unsyncedCount = items.filter(function (i) { return !i.synced; }).length;

    $('kpi-total').textContent = money(totalSpend);
    $('kpi-count').textContent = String(nonSettle.length);
    $('kpi-uncat').textContent = String(uncatCount);
    $('kpi-unsynced').textContent = String(unsyncedCount);

    var friends = tripName ? getFriends(tripName) : ['Me'];
    renderCategorizeTab(items, nonSettle, totalSpend);
    renderSettleTab(tripName, items, friends);
    renderShareTab(tripName, friends);
    renderAddTab(friends);
  }

  function renderCategorizeTab(items, nonSettle, totalSpend) {
    // Category breakdown
    var catSummary = KL.tripSplitCategoriesSummary(nonSettle.map(function (i) {
      return { amount: i.amount, desc: '[' + i.catKey + '] ' + i.label };
    }));
    var catBars = $('cat-bars');
    catBars.textContent = '';
    $('clear-cat-filter').hidden = !state.catFilter;

    catSummary.list.forEach(function (c) {
      if (!c.count && state.catFilter !== c.key) return;
      var pct = totalSpend > 0 ? Math.round((c.total / totalSpend) * 100) : 0;
      var btn = el('button', 'cat-bar-btn' + (state.catFilter === c.key ? ' active' : ''));
      btn.type = 'button';
      var top = el('div', 'cat-bar-top');
      top.appendChild(el('span', null, c.emoji + ' ' + c.name + ' (' + c.count + ')'));
      top.appendChild(el('strong', null, money(c.total) + ' · ' + pct + '%'));
      var tr = el('div', 'cat-track');
      var fl = el('div', 'cat-fill');
      fl.style.width = Math.max(pct, c.count ? 4 : 0) + '%';
      fl.style.background = c.color;
      tr.appendChild(fl);
      btn.appendChild(top);
      btn.appendChild(tr);
      btn.addEventListener('click', function () {
        state.catFilter = (state.catFilter === c.key) ? '' : c.key;
        render();
      });
      catBars.appendChild(btn);
    });
    if (!catBars.firstChild) {
      catBars.appendChild(el('p', 'muted', 'No categorized expenses yet for this trip.'));
    }

    // Bulk bar
    $('bulk-toggle-btn').textContent = state.bulkMode ? 'Done Selecting' : '☑️ Bulk Categorize';
    $('bulk-bar').hidden = !state.bulkMode;
    var selKeys = Object.keys(state.selectedIds).filter(function (id) { return state.selectedIds[id]; });
    $('bulk-count').textContent = selKeys.length + ' selected';
    var bulkChips = $('bulk-cat-chips');
    bulkChips.textContent = '';
    if (state.bulkMode) {
      KL.TRIP_SPLIT_CATS.forEach(function (c) {
        var b = el('button', 'chip', c.emoji + ' ' + c.short);
        b.type = 'button';
        b.disabled = selKeys.length === 0;
        b.addEventListener('click', async function () {
          var targets = items.filter(function (i) { return state.selectedIds[i.id]; });
          for (var idx = 0; idx < targets.length; idx++) {
            await updateItemCategory(targets[idx], c.key);
          }
          state.selectedIds = {};
          state.bulkMode = false;
          await fetchAllData();
          render();
        });
        bulkChips.appendChild(b);
      });
    }

    // Filter expenses
    var q = state.search.trim().toLowerCase();
    var filtered = items.filter(function (i) {
      if (state.catFilter && (i.isSettlement || i.catKey !== state.catFilter)) return false;
      if (q) {
        var hay = (i.label + ' ' + i.payer + ' ' + i.amount + ' ' + i.cat.name).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    $('filter-label').textContent = state.catFilter ? ('· ' + KL.tripSplitCategory('[' + state.catFilter + ']').short) : '';

    var listEl = $('expense-list');
    listEl.textContent = '';
    if (!filtered.length) {
      listEl.appendChild(el('p', 'muted', state.selectedTrip ? 'No matching expenses found. Try importing untagged spends or adding one.' : 'Create or select a trip above to start.'));
      return;
    }

    filtered.forEach(function (it) {
      var row = el('div', 'exp-row');
      var left = el('div', 'exp-left');
      if (state.bulkMode) {
        var chk = el('input', 'exp-chk');
        chk.type = 'checkbox';
        chk.checked = !!state.selectedIds[it.id];
        chk.addEventListener('change', function () {
          state.selectedIds[it.id] = chk.checked;
          render();
        });
        left.appendChild(chk);
      }

      var body = el('div', 'exp-body');
      body.appendChild(el('div', 'exp-title', it.label));
      var meta = el('div', 'exp-meta');
      var dStr = new Date(it.ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      meta.appendChild(el('span', null, displayName(it.payer) + ' paid · ' + dStr));

      if (!it.isSettlement) {
        var catBtn = el('button', 'badge badge-cat', it.cat.emoji + ' ' + it.cat.short + ' ▾');
        catBtn.type = 'button';
        catBtn.title = 'Tap to change category';
        catBtn.addEventListener('click', function () {
          state.openCatRowId = (state.openCatRowId === it.id) ? '' : it.id;
          render();
        });
        meta.appendChild(catBtn);
      } else {
        meta.appendChild(el('span', 'badge badge-sync', '🤝 Settlement'));
      }

      meta.appendChild(el('span', 'badge ' + (it.synced ? 'badge-sync' : 'badge-local'), it.synced ? (it.isGuest ? 'Friend added' : 'Shared') : 'Not shared yet'));
      if (it.splitAmong && it.splitAmong.length) {
        meta.appendChild(el('span', 'badge badge-split', 'Split: ' + it.splitAmong.map(displayName).join(', ')));
      }
      body.appendChild(meta);

      if (state.openCatRowId === it.id) {
        var picker = el('div', 'inline-cat-picker');
        KL.TRIP_SPLIT_CATS.forEach(function (c) {
          var cb = el('button', 'chip' + (it.catKey === c.key ? ' active' : ''), c.emoji + ' ' + c.short);
          cb.type = 'button';
          cb.addEventListener('click', async function () {
            state.openCatRowId = '';
            await updateItemCategory(it, c.key);
            await fetchAllData();
            render();
          });
          picker.appendChild(cb);
        });
        body.appendChild(picker);
      }

      left.appendChild(body);
      row.appendChild(left);

      var right = el('div', 'exp-right');
      right.appendChild(el('div', 'exp-amt', money(it.amount)));
      var acts = el('div', 'exp-acts');
      var editBtn = el('button', 'secondary btn-sm', 'Edit');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () { openEditModal(it); });
      acts.appendChild(editBtn);
      right.appendChild(acts);
      row.appendChild(right);

      listEl.appendChild(row);
    });
  }

  function renderSettleTab(tripName, items, friends) {
    var settlement = computeSettlement(tripName, items, friends);
    var hero = $('settle-hero');
    hero.textContent = '';
    var me = settlement.people.find(function (p) { return p.name === 'Me'; });
    if (!me || (!settlement.transfers.length && !items.length)) {
      hero.className = 'settle-hero settle-even';
      hero.appendChild(el('p', 'settle-big', '🎉 Everything is settled up!'));
      hero.appendChild(el('p', 'muted', 'Add expenses or friends to calculate splits.'));
    } else if (me.net < -0.5) {
      hero.className = 'settle-hero settle-owe';
      hero.appendChild(el('p', 'settle-big', '🔴 You owe ' + money(-me.net) + ' in total'));
      hero.appendChild(el('p', null, 'You paid ' + money(me.paid) + ' · Your fair share is ' + money(me.share)));
    } else if (me.net > 0.5) {
      hero.className = 'settle-hero settle-owed';
      hero.appendChild(el('p', 'settle-big', '🟢 You get back ' + money(me.net) + ' in total'));
      hero.appendChild(el('p', null, 'You paid ' + money(me.paid) + ' · Your fair share is ' + money(me.share)));
    } else {
      hero.className = 'settle-hero settle-even';
      hero.appendChild(el('p', 'settle-big', '🎉 You are all settled up!'));
      hero.appendChild(el('p', 'muted', 'You paid ' + money(me.paid) + ' · Your fair share is ' + money(me.share)));
    }

    var tList = $('transfers-list');
    tList.textContent = '';
    if (!settlement.transfers.length) {
      tList.appendChild(el('p', 'muted', 'No pending payments — everyone is square.'));
    } else {
      settlement.transfers.forEach(function (tr) {
        var row = el('div', 'transfer-row');
        var info = el('div');
        info.appendChild(el('strong', null, displayName(tr.from) + ' → ' + displayName(tr.to)));
        info.appendChild(el('div', 'muted', money(Math.round(tr.amount))));
        row.appendChild(info);

        var btns = el('div', null);
        btns.style.display = 'flex';
        btns.style.gap = '6px';
        btns.style.flexWrap = 'wrap';

        if (tr.from === 'Me') {
          var payB = el('button', 'primary btn-sm', '⚡ Pay UPI');
          payB.type = 'button';
          payB.addEventListener('click', function () {
            var vKey = 'kharcha_vpa_' + tr.to.toLowerCase();
            var vpa = String(getSetting(vKey, '')).trim();
            if (!vpa) {
              vpa = prompt('Enter ' + tr.to + "'s UPI ID (e.g. name@okhdfcbank):") || '';
              vpa = vpa.trim();
              if (!vpa) return;
              setSetting(vKey, vpa);
            }
            window.open(KL.upiPayLink(vpa, tr.to, Math.round(tr.amount), tripName + ' settlement'), '_blank');
          });
          btns.appendChild(payB);
        }
        if (tr.to === 'Me') {
          var askB = el('button', 'btn-wa btn-sm', '📲 Remind');
          askB.type = 'button';
          askB.addEventListener('click', function () {
            var myUpi = String(getSetting('kharcha_my_upi', '')).trim();
            var msg = KL.settleMessage(tr.from, Math.round(tr.amount), tripName + ' trip', myUpi);
            window.open(KL.whatsappLink(msg), '_blank');
          });
          btns.appendChild(askB);
        }
        var doneB = el('button', 'btn-ok btn-sm', '✓ Mark Settled');
        doneB.type = 'button';
        doneB.addEventListener('click', async function () {
          if (!confirm('Record settlement of ' + money(Math.round(tr.amount)) + ' from ' + displayName(tr.from) + ' to ' + displayName(tr.to) + '?')) return;
          await recordSettlement(tripName, tr.from, tr.to, Math.round(tr.amount));
        });
        btns.appendChild(doneB);

        row.appendChild(btns);
        tList.appendChild(row);
      });
    }

    var bList = $('balances-list');
    bList.textContent = '';
    settlement.people.forEach(function (p) {
      var row = el('div', 'transfer-row');
      var info = el('div');
      info.appendChild(el('strong', null, displayName(p.name)));
      info.appendChild(el('div', 'muted', 'Paid ' + money(p.paid) + ' · Share ' + money(p.share)));
      row.appendChild(info);
      var netR = Math.round(p.net);
      var badge = el('span', 'badge ' + (netR > 0 ? 'badge-sync' : netR < 0 ? 'badge-danger' : 'badge-split'));
      badge.style.background = netR < 0 ? 'var(--danger-soft)' : '';
      badge.style.color = netR < 0 ? 'var(--danger)' : '';
      badge.textContent = netR > 0 ? ('+' + money(netR) + ' gets back') : netR < 0 ? ('-' + money(-netR) + ' owes') : 'Settled';
      row.appendChild(badge);
      bList.appendChild(row);
    });

    var pList = $('pairs-list');
    pList.textContent = '';
    if (!settlement.pairs.length) {
      pList.appendChild(el('p', 'muted', 'All pairs are balanced.'));
    } else {
      settlement.pairs.forEach(function (pr) {
        var box = el('div', 'pair-box');
        var head = el('div');
        head.style.display = 'flex';
        head.style.justifyContent = 'space-between';
        head.appendChild(el('strong', null, displayName(pr.from) + ' owes ' + displayName(pr.to)));
        head.appendChild(el('strong', null, money(pr.amount)));
        box.appendChild(head);
        var ul = el('ul', 'pair-items');
        pr.items.slice(0, 8).forEach(function (it) {
          ul.appendChild(el('li', null, (it.kind === 'offset' ? '(-) ' : '(+) ') + it.label + ' — ' + money(it.amount)));
        });
        if (pr.items.length > 8) ul.appendChild(el('li', null, '…and ' + (pr.items.length - 8) + ' more'));
        box.appendChild(ul);
        pList.appendChild(box);
      });
    }
  }

  async function recordSettlement(tripName, from, to, amt) {
    var payerTag = from === 'Me' ? '' : (' [Paid by ' + from + ']');
    var targetName = to === 'Me' ? 'Me' : to;
    var desc = ('✈️ ' + tripName + ': 🤝 Settlement to ' + targetName + payerTag).slice(0, 60);
    var nowIso = new Date().toISOString();
    var ins = await sb.from('daily_expenses').insert({ amount: amt, description: desc, spent_at: nowIso }).select().single();
    if (ins.error) { toast('Failed: ' + ins.error.message); return; }

    var tr = await ensureTripRow(tripName, false);
    var sRes = await sb.rpc('trip_add_owner_expense', {
      p_trip_id: tr.id,
      p_added_by_name: from === 'Me' ? myDisplayName() : from,
      p_amount: amt,
      p_description: ('🤝 Settlement to ' + (to === 'Me' ? myDisplayName() : to)).slice(0, 80),
      p_spent_at: nowIso,
      p_split_among: [to === 'Me' ? myDisplayName() : to]
    });
    if (!sRes.error && sRes.data) {
      var map = loadMirrorMap();
      map[ins.data.id] = sRes.data.id;
      saveMirrorMap(map);
    }
    await fetchAllData();
    render();
    toast('Settlement recorded!');
  }

  function renderShareTab(tripName, friends) {
    $('my-upi-input').value = String(getSetting('kharcha_my_upi', '')).trim();
    var tr = tripName ? getTripRow(tripName) : null;
    var url = tr ? buildShareUrl(tr, friends) : '';
    $('share-url-input').value = url || 'Click "Sync All to Group" or enable link to generate';
    $('link-status-note').textContent = tr && tr.invite_token
      ? (tr.invite_enabled ? '🟢 Active — friends can open & add' : '⏸️ Paused')
      : 'Not generated yet';
    $('toggle-link-btn').textContent = (tr && tr.invite_enabled) ? 'Pause Link' : 'Enable Link';

    var fl = $('friends-list');
    fl.textContent = '';
    friends.forEach(function (f) {
      var row = el('div', 'transfer-row');
      row.appendChild(el('strong', null, f === 'Me' ? (myDisplayName() + ' (You)') : f));
      if (f !== 'Me') {
        var rm = el('button', 'btn-danger btn-sm', 'Remove');
        rm.type = 'button';
        rm.addEventListener('click', async function () {
          var next = friends.filter(function (x) { return x !== f; });
          await saveFriends(tripName, next);
          render();
          toast('Removed ' + f);
        });
        row.appendChild(rm);
      } else {
        row.appendChild(el('span', 'badge badge-sync', 'Organiser'));
      }
      fl.appendChild(row);
    });
  }

  function renderAddTab(friends) {
    if (!$('add-date').value) $('add-date').value = new Date().toISOString().slice(0, 10);
    renderCategoryChips($('add-cat-chips'), state.addCat, function (k) {
      state.addCat = k;
      renderAddTab(friends);
    });
    renderPersonChips($('add-payer-chips'), friends, state.addPayer, false, function (p) {
      state.addPayer = p;
      renderAddTab(friends);
    });
    renderPersonChips($('add-split-chips'), friends, state.addSplit, true, function (p) {
      if (!state.addSplit) state.addSplit = friends.filter(function (x) { return x !== p; });
      else {
        var idx = state.addSplit.indexOf(p);
        if (idx >= 0 && state.addSplit.length > 1) state.addSplit.splice(idx, 1);
        else if (idx < 0) state.addSplit.push(p);
        if (state.addSplit.length === friends.length) state.addSplit = null;
      }
      renderAddTab(friends);
    });
    $('add-split-note').textContent = (!state.addSplit || state.addSplit.length === friends.length)
      ? '(Everyone equally)' : '(' + state.addSplit.map(displayName).join(', ') + ')';
  }

  /* ---------- Edit Modal ---------- */
  function openEditModal(it) {
    state.editingItem = it;
    state.editCat = it.catKey;
    state.editPayer = it.payer;
    state.editSplit = it.splitAmong ? it.splitAmong.slice() : null;
    $('edit-amt').value = String(it.amount);
    $('edit-desc').value = it.label;
    $('edit-date').value = new Date(it.ts).toISOString().slice(0, 10);
    $('edit-amt').disabled = it.isGuest;
    $('edit-desc').disabled = it.isGuest;
    $('edit-date').disabled = it.isGuest;
    renderEditChips();
    $('edit-modal').hidden = false;
  }

  function renderEditChips() {
    var friends = getFriends(state.selectedTrip);
    renderCategoryChips($('edit-cat-chips'), state.editCat, function (k) {
      state.editCat = k;
      renderEditChips();
    });
    renderPersonChips($('edit-payer-chips'), friends, state.editPayer, false, function (p) {
      if (state.editingItem && state.editingItem.isGuest) return;
      state.editPayer = p;
      renderEditChips();
    });
    renderPersonChips($('edit-split-chips'), friends, state.editSplit, true, function (p) {
      if (state.editingItem && state.editingItem.isGuest) return;
      if (!state.editSplit) state.editSplit = friends.filter(function (x) { return x !== p; });
      else {
        var idx = state.editSplit.indexOf(p);
        if (idx >= 0 && state.editSplit.length > 1) state.editSplit.splice(idx, 1);
        else if (idx < 0) state.editSplit.push(p);
        if (state.editSplit.length === friends.length) state.editSplit = null;
      }
      renderEditChips();
    });
    $('edit-split-note').textContent = (!state.editSplit || state.editSplit.length === friends.length)
      ? '(Everyone equally)' : '(' + state.editSplit.map(displayName).join(', ') + ')';
  }

  /* ---------- Import Untagged Modal ---------- */
  function renderImportList() {
    var q = ($('import-search').value || '').trim().toLowerCase();
    var candidates = state.dailyRows.filter(function (r) {
      if (isIgnoredRow(r) || KL.extractTripName(r.description)) return false;
      if (q && !String(r.description).toLowerCase().includes(q) && !String(r.amount).includes(q)) return false;
      return true;
    }).slice(0, 60);

    var box = $('import-list');
    box.textContent = '';
    if (!candidates.length) {
      box.appendChild(el('p', 'muted', 'No untagged expenses found matching that search.'));
      return;
    }
    candidates.forEach(function (r) {
      var lbl = el('label', 'transfer-row');
      lbl.style.cursor = 'pointer';
      lbl.style.fontWeight = '400';
      var left = el('div');
      left.style.display = 'flex';
      left.style.gap = '10px';
      left.style.alignItems = 'center';
      var chk = el('input', 'imp-chk');
      chk.type = 'checkbox';
      chk.value = r.id;
      chk.style.width = '18px';
      chk.style.height = '18px';
      var txt = el('div');
      txt.appendChild(el('strong', null, cleanScopePrefix(r.description)));
      txt.appendChild(el('div', 'muted', new Date(r.spent_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })));
      left.appendChild(chk);
      left.appendChild(txt);
      lbl.appendChild(left);
      lbl.appendChild(el('strong', null, money(r.amount)));
      box.appendChild(lbl);
    });
  }

  /* ---------- Event Wiring ---------- */
  var authMode = 'otp', otpSent = false;
  function renderAuthUI() {
    $('auth-code-wrap').hidden = !(authMode === 'otp' && otpSent);
    $('auth-pass-wrap').hidden = authMode !== 'password';
    $('auth-submit').textContent = authMode === 'password' ? 'Sign in' : (otpSent ? 'Verify 6-digit code' : 'Email me a sign-in code');
    $('auth-mode-toggle').textContent = authMode === 'otp' ? 'Use password instead' : 'Use 6-digit email code instead';
  }
  $('auth-mode-toggle').addEventListener('click', function () {
    authMode = authMode === 'otp' ? 'password' : 'otp';
    otpSent = false;
    $('auth-err').hidden = true;
    $('auth-info').hidden = true;
    renderAuthUI();
  });
  $('auth-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var email = $('auth-email').value.trim();
    $('auth-err').hidden = true;
    $('auth-info').hidden = true;
    if (!email) { $('auth-err').textContent = 'Enter your email.'; $('auth-err').hidden = false; return; }
    $('auth-submit').disabled = true;
    try {
      var res;
      if (authMode === 'password') {
        res = await sb.auth.signInWithPassword({ email: email, password: $('auth-pass').value });
        if (res.error) throw res.error;
      } else if (!otpSent) {
        res = await sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false } });
        if (res.error) throw res.error;
        otpSent = true;
        renderAuthUI();
        $('auth-info').textContent = 'Sent a 6-digit code to ' + email + '. Enter it below.';
        $('auth-info').hidden = false;
        $('auth-code').focus();
        return;
      } else {
        var code = $('auth-code').value.trim();
        res = await sb.auth.verifyOtp({ email: email, token: code, type: 'email' });
        if (res.error) throw res.error;
      }
      await bootSession(res.data.session);
    } catch (e) {
      $('auth-err').textContent = (e && e.message) || 'Sign-in failed.';
      $('auth-err').hidden = false;
    } finally {
      $('auth-submit').disabled = false;
    }
  });

  $('signout-btn').addEventListener('click', async function () {
    await sb.auth.signOut();
    location.reload();
  });
  $('refresh-btn').addEventListener('click', async function () {
    await fetchAllData();
    render();
    toast('Refreshed from SpendTrack');
  });

  $('trip-select').addEventListener('change', function () {
    state.selectedTrip = this.value;
    state.catFilter = '';
    state.selectedIds = {};
    state.openCatRowId = '';
    render();
  });
  $('new-trip-btn').addEventListener('click', async function () {
    var name = (prompt('New trip name (e.g. Goa Trip):') || '').trim().slice(0, 40);
    if (!name) return;
    var all = getSavedTrips();
    if (!all.some(function (t) { return t.toLowerCase() === name.toLowerCase(); })) {
      all.push(name);
      await setSetting('kharcha_all_trips', JSON.stringify(all));
    }
    await ensureTripRow(name, true);
    state.selectedTrip = name;
    await fetchAllData();
    render();
    toast('Created ' + name);
  });

  $('sync-all-btn').addEventListener('click', async function () {
    if (!state.selectedTrip) return;
    this.disabled = true;
    try { await syncAllToGroup(state.selectedTrip); }
    finally { this.disabled = false; }
  });

  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      state.activeTab = this.getAttribute('data-tab');
      render();
    });
  });

  $('search-input').addEventListener('input', function () {
    state.search = this.value;
    render();
  });
  $('clear-cat-filter').addEventListener('click', function () {
    state.catFilter = '';
    render();
  });
  $('bulk-toggle-btn').addEventListener('click', function () {
    state.bulkMode = !state.bulkMode;
    state.selectedIds = {};
    render();
  });
  $('bulk-clear-btn').addEventListener('click', function () {
    state.bulkMode = false;
    state.selectedIds = {};
    render();
  });
  $('select-uncat-btn').addEventListener('click', function () {
    state.bulkMode = true;
    state.selectedIds = {};
    getTripItems(state.selectedTrip).forEach(function (it) {
      if (!it.isSettlement && it.catKey === 'other') state.selectedIds[it.id] = true;
    });
    render();
  });

  // Share tab actions
  $('copy-link-btn').addEventListener('click', async function () {
    if (!state.selectedTrip) return;
    var tr = await ensureTripRow(state.selectedTrip, true);
    var url = buildShareUrl(tr, getFriends(state.selectedTrip));
    await fetchAllData();
    render();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      toast('Group link copied!');
    } else prompt('Copy link:', url);
  });
  $('wa-share-btn').addEventListener('click', async function () {
    if (!state.selectedTrip) return;
    var tr = await ensureTripRow(state.selectedTrip, true);
    var url = buildShareUrl(tr, getFriends(state.selectedTrip));
    await fetchAllData();
    render();
    var msg = 'Join our "' + state.selectedTrip + '" group on SpendTrack — view categorized expenses, add yours, and settle up: ' + url;
    window.open(KL.whatsappLink(msg), '_blank');
  });
  $('toggle-link-btn').addEventListener('click', async function () {
    var tr = await ensureTripRow(state.selectedTrip, false);
    await sb.rpc('trip_set_invite', { p_trip_id: tr.id, p_enabled: !tr.invite_enabled, p_regenerate: false });
    await fetchAllData();
    render();
  });
  $('regen-link-btn').addEventListener('click', async function () {
    if (!confirm('Reset the link? The old link will stop working for friends.')) return;
    var tr = await ensureTripRow(state.selectedTrip, false);
    await sb.rpc('trip_set_invite', { p_trip_id: tr.id, p_enabled: true, p_regenerate: true });
    await fetchAllData();
    render();
    toast('New group link generated');
  });
  $('save-upi-btn').addEventListener('click', async function () {
    var v = $('my-upi-input').value.trim().toLowerCase();
    if (v && !/^[a-z0-9._-]{2,64}@[a-z][a-z0-9.-]{1,30}$/i.test(v)) {
      toast('Enter a valid UPI ID (e.g. name@okicici)');
      return;
    }
    await setSetting('kharcha_my_upi', v);
    if (state.selectedTrip) await ensureTripRow(state.selectedTrip, false);
    toast('Saved UPI ID');
  });
  $('add-friend-btn').addEventListener('click', async function () {
    var name = $('add-friend-input').value.trim().slice(0, 40);
    if (!name || !state.selectedTrip) return;
    var friends = getFriends(state.selectedTrip);
    if (!friends.some(function (f) { return f.toLowerCase() === name.toLowerCase(); })) {
      friends.push(name);
      await saveFriends(state.selectedTrip, friends);
      toast('Added ' + name);
    }
    $('add-friend-input').value = '';
    render();
  });
  $('add-friend-input').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); $('add-friend-btn').click(); } });

  // Add Expense
  $('add-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    $('add-err').hidden = true;
    var tripName = state.selectedTrip;
    if (!tripName) { $('add-err').textContent = 'Select or create a trip first.'; $('add-err').hidden = false; return; }
    var amt = parseFloat(($('add-amt').value || '').replace(/,/g, ''));
    var descText = $('add-desc').value.trim();
    if (!amt || amt <= 0) { $('add-err').textContent = 'Enter a valid amount.'; $('add-err').hidden = false; return; }
    if (!descText) { $('add-err').textContent = 'Enter a description.'; $('add-err').hidden = false; return; }
    var dVal = $('add-date').value;
    var spentAt = dVal ? new Date(dVal + 'T12:00:00').toISOString() : new Date().toISOString();
    var dailyDesc = buildDailyDesc(tripName, state.addCat, descText, state.addPayer, state.addSplit);
    var sharedDesc = buildSharedDesc(state.addCat, descText);

    $('add-submit-btn').disabled = true;
    try {
      var ins = await sb.from('daily_expenses').insert({ amount: amt, description: dailyDesc, spent_at: spentAt }).select().single();
      if (ins.error) throw ins.error;
      var tr = await ensureTripRow(tripName, false);
      var sRes = await sb.rpc('trip_add_owner_expense', {
        p_trip_id: tr.id,
        p_added_by_name: state.addPayer === 'Me' ? myDisplayName() : state.addPayer,
        p_amount: amt,
        p_description: sharedDesc,
        p_spent_at: spentAt,
        p_split_among: state.addSplit ? state.addSplit.map(function (n) { return n === 'Me' ? myDisplayName() : n; }) : null
      });
      if (!sRes.error && sRes.data) {
        var map = loadMirrorMap();
        map[ins.data.id] = sRes.data.id;
        saveMirrorMap(map);
      }
      $('add-amt').value = '';
      $('add-desc').value = '';
      state.addSplit = null;
      await fetchAllData();
      state.activeTab = 'categorize';
      render();
      toast('Added & synced ' + money(amt));
    } catch (e) {
      $('add-err').textContent = (e && e.message) || 'Could not save.';
      $('add-err').hidden = false;
    } finally {
      $('add-submit-btn').disabled = false;
    }
  });

  // Edit Modal handlers
  function closeEditModal() { $('edit-modal').hidden = true; state.editingItem = null; }
  $('edit-close-btn').addEventListener('click', closeEditModal);
  $('edit-cancel-btn').addEventListener('click', closeEditModal);
  $('edit-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var it = state.editingItem;
    if (!it) return;
    if (it.isGuest) {
      await updateItemCategory(it, state.editCat);
      closeEditModal();
      render();
      return;
    }
    var amt = parseFloat(($('edit-amt').value || '').replace(/,/g, ''));
    var label = $('edit-desc').value.trim();
    var dVal = $('edit-date').value;
    if (!amt || amt <= 0 || !label) return;
    var spentAt = dVal ? new Date(dVal + 'T12:00:00').toISOString() : it.spentAt;

    if (it.source === 'daily') {
      var newDailyDesc = buildDailyDesc(state.selectedTrip, state.editCat, label, state.editPayer, state.editSplit);
      var up = await sb.from('daily_expenses').update({ amount: amt, description: newDailyDesc, spent_at: spentAt }).eq('id', it.dailyId);
      if (up.error) { toast(up.error.message); return; }
      if (it.sharedId) {
        var tr = await ensureTripRow(state.selectedTrip, false);
        await sb.from('trip_expenses').delete().eq('id', it.sharedId);
        var added = await sb.rpc('trip_add_owner_expense', {
          p_trip_id: tr.id,
          p_added_by_name: state.editPayer === 'Me' ? myDisplayName() : state.editPayer,
          p_amount: amt,
          p_description: buildSharedDesc(state.editCat, label),
          p_spent_at: spentAt,
          p_split_among: state.editSplit ? state.editSplit.map(function (n) { return n === 'Me' ? myDisplayName() : n; }) : null
        });
        if (!added.error && added.data) {
          var map = loadMirrorMap();
          map[it.dailyId] = added.data.id;
          saveMirrorMap(map);
        }
      }
    } else if (it.source === 'shared_only') {
      var tr2 = await ensureTripRow(state.selectedTrip, false);
      await sb.from('trip_expenses').delete().eq('id', it.sharedId);
      await sb.rpc('trip_add_owner_expense', {
        p_trip_id: tr2.id,
        p_added_by_name: state.editPayer === 'Me' ? myDisplayName() : state.editPayer,
        p_amount: amt,
        p_description: buildSharedDesc(state.editCat, label),
        p_spent_at: spentAt,
        p_split_among: state.editSplit ? state.editSplit.map(function (n) { return n === 'Me' ? myDisplayName() : n; }) : null
      });
    }
    closeEditModal();
    await fetchAllData();
    render();
    toast('Saved changes');
  });

  $('edit-delete-btn').addEventListener('click', async function () {
    var it = state.editingItem;
    if (!it || !confirm('Delete "' + it.label + '" (' + money(it.amount) + ')?')) return;
    if (it.dailyId) await sb.from('daily_expenses').delete().eq('id', it.dailyId);
    if (it.sharedId) await sb.from('trip_expenses').delete().eq('id', it.sharedId);
    closeEditModal();
    await fetchAllData();
    render();
    toast('Deleted');
  });

  // Import Modal handlers
  $('import-btn').addEventListener('click', function () {
    if (!state.selectedTrip) { toast('Create or select a trip first'); return; }
    $('import-trip-name').textContent = state.selectedTrip;
    $('import-search').value = '';
    renderImportList();
    $('import-modal').hidden = false;
  });
  $('import-close-btn').addEventListener('click', function () { $('import-modal').hidden = true; });
  $('import-cancel-btn').addEventListener('click', function () { $('import-modal').hidden = true; });
  $('import-search').addEventListener('input', renderImportList);
  $('import-confirm-btn').addEventListener('click', async function () {
    var ids = Array.from(document.querySelectorAll('.imp-chk:checked')).map(function (c) { return c.value; });
    if (!ids.length) { $('import-modal').hidden = true; return; }
    var count = 0;
    for (var i = 0; i < ids.length; i++) {
      var row = state.dailyRows.find(function (r) { return r.id === ids[i]; });
      if (!row) continue;
      var autoCat = KL.tripSplitCategory(row.description).key;
      var newDesc = buildDailyDesc(state.selectedTrip, autoCat, row.description, 'Me', null);
      var up = await sb.from('daily_expenses').update({ description: newDesc }).eq('id', row.id);
      if (!up.error) count++;
    }
    $('import-modal').hidden = true;
    await fetchAllData();
    render();
    toast('Imported ' + count + ' expense' + (count === 1 ? '' : 's') + ' into ' + state.selectedTrip);
  });

  /* ---------- Boot ---------- */
  async function bootSession(session) {
    if (!session || !session.user) {
      $('auth-card').hidden = false;
      $('app-shell').hidden = true;
      $('top-actions').hidden = true;
      renderAuthUI();
      return;
    }
    state.user = session.user;
    $('auth-card').hidden = true;
    $('app-shell').hidden = false;
    $('top-actions').hidden = false;
    $('user-sub').textContent = 'Connected to SpendTrack (' + (session.user.email || 'signed in') + ')';
    await fetchAllData();
    render();
  }

  sb.auth.getSession().then(function (res) {
    return bootSession(res && res.data && res.data.session);
  }).catch(function () {
    bootSession(null);
  });
})();
