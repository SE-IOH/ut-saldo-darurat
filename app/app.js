/* Saldo Darurat usability-test prototype engine */
(function () {
  'use strict';
  const C = window.UTCONFIG, R = window.UTSCREENS, ST = window.UTSTORE;
  const fmt = R.fmt;
  const $ = (s, el) => (el || document).querySelector(s);
  const SCR = Object.fromEntries(C.SCREENS.map(s => [s.id, s]));
  const isOverlay = id => SCR[id] && SCR[id].kind !== 'page';
  const clone = o => JSON.parse(JSON.stringify(o));
  const QS = new URLSearchParams(location.search);
  const RENDER = QS.has('render');

  // ------------------------------------------------------------------ device + scaling
  const device = $('#device');
  let scale = 1, VH = 800;
  const MOBILE = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
  if (MOBILE) document.body.classList.add('mobile');
  function layout() {
    if (RENDER) return;
    if (MOBILE) {
      scale = window.innerWidth / 360; VH = Math.round(window.innerHeight / scale);
      device.style.transform = `scale(${scale})`; device.style.left = '0px'; device.style.top = '0px';
    } else {
      VH = 780; scale = Math.min(1, (window.innerHeight - 40) / VH);
      device.style.transform = `scale(${scale})`;
      device.style.left = Math.round((window.innerWidth - 360 * scale) / 2) + 'px';
      device.style.top = Math.round((window.innerHeight - VH * scale) / 2) + 'px';
    }
    device.style.height = VH + 'px';
  }
  window.addEventListener('resize', layout);
  // On-screen keyboard: Android Chrome and iPhone Safari lay the keyboard over the page without making it smaller,
  // so a sheet pinned to the bottom (feedback questions, moderator form) would sit under it. Lift those above it.
  function kbInset() {
    const vv = window.visualViewport; if (!vv || RENDER) return;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const open = kb > 80;
    device.style.setProperty('--kb', (open ? kb / scale : 0) + 'px'); device.classList.toggle('kb', open);
    const a = document.activeElement;
    if (open && a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && a.closest('#ut, #mod')) setTimeout(() => a.scrollIntoView({ block: 'center' }), 60);
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', kbInset); visualViewport.addEventListener('scroll', kbInset); }
  document.addEventListener('focusin', () => setTimeout(kbInset, 350));
  document.addEventListener('focusout', () => setTimeout(kbInset, 350));

  // ------------------------------------------------------------------ state
  let S = null;            // app state (balances etc.)
  let NAV = [];            // [{id, p}]
  const freshUi = () => ({ hlOpen: true, homeChip: 'sd', unread: false, notifs: [] });
  function setState(start) { S = Object.assign(clone(start), freshUi()); S.history = (S.history || []).map((h, i) => Object.assign({ ts: Date.now() - (S.history.length - i) * 3600e3 * 2 }, h)); }
  function top() { return NAV[NAV.length - 1]; }

  // ------------------------------------------------------------------ render
  const layersEl = $('#layers');
  let lastScreenKey = null;
  function renderLayers(nav, opts) {
    opts = opts || {};
    let pi = 0; nav.forEach((n, i) => { if (!isOverlay(n.id)) pi = i; });
    const html = nav.slice(pi).map(n => {
      const r = R.render[n.id](S, n.p || {});
      return `<div class="layer ${r.cls}" data-screen="${n.id}">${r.html}</div>`;
    }).join('');
    layersEl.innerHTML = html;
    // restore page scroll
    const pageEntry = nav[pi]; const sc = layersEl.querySelector('.layer.page .scroll');
    if (sc && pageEntry && pageEntry.sy && !opts.noScroll) sc.scrollTop = pageEntry.sy;
    if (sc) sc.addEventListener('scroll', () => { pageEntry.sy = sc.scrollTop; }, { passive: true });
  }
  function render(focusId) {
    // keep the live <input> node (and the phone keyboard) when re-rendering
    const ae = document.activeElement;
    const keep = ae && ae.tagName === 'INPUT' && ae.id && layersEl.contains(ae) ? ae : null;
    renderLayers(NAV);
    if (keep) {
      const nu = document.getElementById(keep.id);
      if (nu) { const v = nu.value; nu.replaceWith(keep); if (keep.value !== v) { keep.value = v; try { keep.setSelectionRange(v.length, v.length); } catch (e) { } } keep.focus({ preventScroll: true }); }
    } else if (focusId) { const el = document.getElementById(focusId); if (el) el.focus({ preventScroll: true }); }
    if (top().id === 'pin' && !keep && !MOBILE) setTimeout(() => { const i = $('#pinin'); if (i) i.focus({ preventScroll: true }); }, 60);
    const t = top(); const key = t.id + '|' + NAV.length + '|' + (t.k || '');
    if (key !== lastScreenKey) { lastScreenKey = key; onScreen(t); }
  }
  let kSeq = 0;
  function go(id, p) { NAV.push({ id, p: p || {}, k: ++kSeq }); render(); }
  function reset(list) { NAV = list.map(x => ({ id: x[0], p: x[1] || {}, k: ++kSeq })); render(); }
  function back() {
    if (NAV.length > 1) { NAV.pop(); render(); }
  }
  function pageParams(id) { for (let i = NAV.length - 1; i >= 0; i--) if (NAV[i].id === id) return NAV[i].p; return {}; }

  // ------------------------------------------------------------------ app toast + push
  let toastT;
  function appToast(msg) {
    const old = $('.apptoast'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'apptoast'; d.textContent = msg; device.appendChild(d);
    clearTimeout(toastT); toastT = setTimeout(() => d.remove(), 2200);
  }
  let pushT;
  function showPush(n) {
    const old = $('.push'); if (old) old.remove();
    const b = document.createElement('button'); b.className = 'push';
    b.setAttribute('data-act', 'push'); b.setAttribute('data-hit', 'Notifikasi push DSE'); b.setAttribute('data-arg', n.id);
    b.innerHTML = `<div class="ph"><i></i>iSimpel+ • now</div><b>${R.notifTitle(n)}</b><span>${R.notifBody(n)}</span>`;
    device.appendChild(b);
    clearTimeout(pushT); pushT = setTimeout(() => b.remove(), 8000);
  }

  // ------------------------------------------------------------------ business logic
  let procBusy = false;
  // what the PIN confirms, from the screen before it (in case the PIN sheet lost its "next")
  function inferNext() {
    for (let i = NAV.length - 1; i >= 0; i--) {
      const id = NAV[i].id;
      if (id === 'sd_terms') return 'activate'; if (id === 'wd_confirm') return 'withdraw';
      if (id === 'pulsa_confirm') return 'pulsa'; if (id === 'topup_confirm') return 'topup';
    }
    return null;
  }
  // leave "Memproses" safely and go back to the step before the PIN
  let procBackup = null; // state + screens just before "Memproses", to roll back to on failure
  function recoverProcessing(reason) {
    procBusy = false;
    if (procBackup) { S = procBackup.S; NAV = procBackup.NAV.map(n => Object.assign({}, n, { k: ++kSeq })); procBackup = null; }
    while (NAV.length > 1 && (top().id === 'processing' || top().id === 'pin')) NAV.pop();
    log({ type: 'error', what: 'processing_recovered', reason: String(reason || '').slice(0, 300) });
    try { render(); } catch (e) { NAV = [{ id: 'home', p: {}, k: ++kSeq }]; try { render(); } catch (x) { } }
    appToast('Transaksi belum berhasil. Silakan coba lagi.');
  }
  function finishAfterPin(next) {
    if (procBusy) return;
    next = next || inferNext();
    if (!next) { recoverProcessing('no next step'); return; }
    procBusy = true;
    procBackup = { S: clone(S), NAV: clone(NAV) };
    const pinIdx = NAV.length - 1;
    NAV[pinIdx] = { id: 'processing', p: {}, k: ++kSeq }; render();
    setTimeout(() => {
      try { doFinish(next); procBackup = null; } catch (e) { recoverProcessing((e && e.message) || e); }
      procBusy = false;
    }, 1500);
  }
  function doFinish(next) {
    {
      const now = Date.now();
      if (next === 'activate') {
        S.status = 'active';
        reset([['home'], ['sd_offer'], ['sd_active']]);
      } else if (next === 'withdraw') {
        const p = pageParams('wd_confirm'); const c = R.wdCalc(p.amt);
        S.sd += c.amt; S.bill = c.total; S.billOrig = c.total; S.status = 'bill'; S.loanType = c.amt >= C.LIMIT ? 'full' : 'partial';
        S.history.push({ k: 'wd', amt: c.amt, val: c.total, ts: now }); S.lastWd = c.amt;
        log({ type: 'biz', what: 'withdraw', amt: c.amt, fee: c.fee });
        reset([['home'], ['wd_success', { amt: c.amt, fee: c.fee, ts: now }]]);
      } else if (next === 'pulsa') {
        const p = pageParams('pulsa'); const price = p.price || p.nom; const sp = R.pulsaSplit(S, price, p.wallet);
        S.mobo -= sp.mobo; S.sd -= sp.sd; S.komisiIm3 -= sp.kom;
        if (sp.sd > 0) S.history.push({ k: 'pulsa', amt: p.nom, val: sp.sd, ts: now });
        S.lastPulsa = { nom: p.nom, sd: sp.sd, mobo: sp.mobo, kom: sp.kom };
        log({ type: 'biz', what: 'pulsa', amt: p.nom, mobo: sp.mobo, sd: sp.sd, kom: sp.kom });
        reset([['home'], ['pulsa_success', { price, nom: p.nom, mobo: sp.mobo, sd: sp.sd, wallet: p.wallet || 'mobo', phone: (p.phone || '').replace(/\D/g, ''), ts: now }]]);
      } else if (next === 'topup') {
        // no PIN for top-up: paying the VA leads straight to "Isi Ulang Saldo Berhasil" (Figma R1-05 > R1-06)
        const p = pageParams('topup'); const r = applyTopup(p.nom, p.wallet || 'mobo', 'online');
        reset([['home'], ['topup_success', Object.assign({ nom: p.nom, bank: p.bank || 'bca', wname: (p.wallet || 'mobo') === 'mobo' ? 'Saldo MOBO' : 'Saldo 3Sakti', ts: now }, r)]]);
      }
    }
  }
  // watchdog: "Memproses" must never stay on screen
  let procSince = 0;
  setInterval(() => {
    if (RENDER || !NAV.length) return;
    if (top().id === 'processing' || layersEl.querySelector('[data-screen="processing"]')) { if (!procSince) procSince = Date.now(); else if (Date.now() - procSince > 6000) { procSince = 0; recoverProcessing('watchdog'); } }
    else procSince = 0;
  }, 1000);
  // record unexpected errors so they can be seen in the data
  window.addEventListener('error', e => { try { log({ type: 'error', what: 'js', reason: String(e.message || '').slice(0, 300), at: (e.filename || '').split('/').pop() + ':' + e.lineno }); } catch (x) { } });
  window.addEventListener('unhandledrejection', e => { try { log({ type: 'error', what: 'promise', reason: String((e.reason && e.reason.message) || e.reason || '').slice(0, 300) }); } catch (x) { } });
  function applyTopup(nom, wallet, ch) {
    const wasBill = S.status === 'bill';
    const pay = wasBill ? Math.min(nom, S.bill) : 0; const recv = nom - pay;
    if (wasBill) {
      S.bill -= pay;
      S.history.push({ k: 'pay', amt: nom, val: pay, ch, billAfter: S.bill, ts: Date.now() });
      if (S.bill <= 0) { S.bill = 0; S.billOrig = 0; S.status = 'active'; S.loanType = null; }
    }
    if (wallet === 'sakti') S.sakti += recv; else S.mobo += recv;
    log({ type: 'biz', what: 'topup', ch, amt: nom, pay, recv, billAfter: S.bill });
    return { pay, recv, wasBill };
  }
  function dse(amt) {
    const r = applyTopup(amt, 'mobo', 'dse');
    const n = { id: 'n' + Date.now().toString(36), amt, pay: r.pay, recv: r.recv, billAfter: S.bill, ts: Date.now(), read: false };
    S.notifs.push(n); S.unread = true;
    if (UT.task) UT.task.nid = n.id;
    showPush(n); render(); log({ type: 'push', nid: n.id, amt });
  }

  const ACT = {
    go(arg) { if (arg === 'sd_withdraw' && S.status === 'bill') { go('sd_detail'); return; } go(arg); },
    back() { back(); },
    close() { if (top().id === 'sd_active') { reset([['home']]); return; } if (isOverlay(top().id)) back(); else reset([['home']]); },
    home() { reset([['home']]); },
    tab(arg) { reset([[arg]]); },
    oos() { appToast('Maaf, fitur ini sedang tidak tersedia'); },
    noop() { },
    hl() { S.hlOpen = !S.hlOpen; render(); },
    chip(a) { S.homeChip = a; render(); },
    sdmenu() { go(S.status === 'offer' ? 'sd_offer' : 'sd_detail'); },
    agree() { const p = top().p; p.agree = !p.agree; render(); },
    activate() { if (top().p.agree) go('pin', { next: 'activate' }); },
    pinfocus() { if (MOBILE) return; const i = $('#pinin'); if (i) i.focus(); },
    // on-screen keypad (phones never open the system keyboard for the PIN)
    pinkey(k) { const p = top().p; p.digits = k === 'del' ? (p.digits || '').slice(0, -1) : ((p.digits || '') + k).slice(0, 6); pinUpdate(); },
    pinsubmit() { const p = top().p; if (top().id === 'pin' && (p.digits || '').length) finishAfterPin(p.next); },
    withdrawNow() { reset([['home'], ['sd_withdraw']]); },
    wdpct(a) { const [pc, v] = a.split(':').map(Number); const p = top().p; p.pct = pc; p.amt = v; render(); },
    wdfocus() { const i = $('#wdamt'); if (i) i.focus(); },
    wdnext() { const p = top().p; const c = R.wdCalc(p.amt); if (c.amt > 0 && !c.over) go('wd_confirm', { amt: c.amt }); },
    wdconfirm() { go('pin', { next: 'withdraw' }); },
    topup(w) { go('topup', { wallet: w === 'sakti' ? 'sakti' : 'mobo', bank: 'bca' }); },
    twallet(k) { top().p.wallet = k; render(); },
    tnom(a) { const [n, l] = String(a).split(':'); const p = top().p; p.nom = Number(n); p.last = !!l; render(); },
    bank(k) { NAV.pop(); top().p.bank = k; render(); },
    topupnext() { if (top().p.nom) go('topup_confirm', clone(top().p)); },
    topupconfirm() { go('topup_va', Object.assign(clone(top().p), { vts: Date.now() })); },
    vahow(k) { const p = top().p; p.how = (p.how == null ? 'ib' : p.how) === k ? '' : k; render(); },
    vadet() { go('va_detail', { src: clone(top().p) }); },
    vacopy() { try { const w = navigator.clipboard && navigator.clipboard.writeText('771241242145'); if (w && w.catch) w.catch(() => { }); } catch (e) { } appToast('Nomor VA disalin'); },
    vapaid() {
      if (!NAV.find(n => n.id === 'topup_va') || procBusy) return;
      while (NAV.length > 1 && top().id !== 'topup_va') NAV.pop();
      procBackup = { S: clone(S), NAV: clone(NAV) };
      try { doFinish('topup'); procBackup = null; } catch (e) { recoverProcessing((e && e.message) || e); }
    },
    nom0() { appToast('Masukkan nomor penerima terlebih dahulu'); },
    nom(a) {
      const [n, l] = String(a).split(':'); const p = top().p; p.nom = Number(n); p.last = !!l;
      const row = R.NOMS.find(x => x[0] === p.nom); p.price = l ? R.LASTNOM[1] : (row ? row[1] : p.nom); render();
    },
    phfocus() { const i = $('#phone'); if (i) i.focus(); },
    phclear() { top().p.phone = ''; render('phone'); },
    wallet(k) { NAV.pop(); top().p.wallet = k; render(); },
    pulsapay() {
      const p = top().p; const sp = R.pulsaSplit(S, p.price || p.nom, p.wallet);
      if (!sp.ok) { appToast('Saldo tidak cukup. Pilih metode pembayaran lain.'); return; }
      go('pulsa_confirm', clone(p));
    },
    pulsaconfirm() { go('pin', { next: 'pulsa' }); },
    txd(i) { go('tx_detail', { i: Number(i) }); },
    notif(id) { const n = S.notifs.find(x => x.id === id); if (n) n.read = true; S.unread = S.notifs.some(x => !x.read); go('notif_detail', { nid: id }); },
    push(id) { const b = $('.push'); if (b) b.remove(); go('notif_list'); }
  };

  // update the PIN boxes in place so the sheet does not re-animate (no flicker)
  function pinUpdate() {
    const d = top().p.digits || ''; const box = $('.pinbox');
    if (!box) { render(); return; }
    box.querySelectorAll('i').forEach((el, i) => { el.className = i < d.length ? 'f' : (i === d.length ? 'cur' : ''); });
    const b = $('[data-act="pinsubmit"]'); if (b) b.disabled = !d.length;
  }
  // inputs (typed values): update params without losing focus
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'pinin') {
      const v = el.value.replace(/\D/g, '').slice(0, 6); el.value = '';
      const p = top().p; p.digits = ((p.digits || '') + v).slice(0, 6); pinUpdate();
    } else if (el.id === 'wdamt') {
      const v = Math.min(Number(el.value.replace(/\D/g, '')) || 0, 99999999); const p = top().p; p.amt = v; p.pct = null; render('wdamt');
    } else if (el.id === 'phone') {
      top().p.phone = el.value.replace(/[^\d ]/g, '').slice(0, 16); render('phone');
    }
    saveSession();
  });
  document.addEventListener('keydown', e => {
    if (e.target && e.target.id === 'pinin' && e.key === 'Backspace') { const p = top().p; p.digits = (p.digits || '').slice(0, -1); pinUpdate(); e.preventDefault(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') { e.preventDefault(); MOD.open(); }
  });
  document.addEventListener('click', e => {
    if (RENDER) return;
    const a = e.target.closest('[data-act]');
    if (!a || !device.contains(a) || a.closest('#ut') || a.closest('#mod')) return;
    if (a.disabled) return;
    if (dropped && Date.now() - dropped.up < 500 && a.contains(dropped.target)) { const d = dropped; dropped = null; recordTap(d.x, d.y, d.target); }
    const fn = ACT[a.getAttribute('data-act')];
    if (fn) { e.preventDefault(); fn(a.getAttribute('data-arg')); saveSession(); }
  });
  // Android back button
  if (!RENDER) {
    history.replaceState({ ut: 1 }, ''); history.pushState({ ut: 2 }, '');
    window.addEventListener('popstate', () => { history.pushState({ ut: 2 }, ''); if (UT.mode === 'run' || UT.mode === 'done') { if (NAV.length > 1) ACT.close(); } });
  }

  // ------------------------------------------------------------------ tracking
  let SESSION = null; let seq = 0; let buf = [];
  function snapshot() { const s = clone(S); delete s.history; s.h = S.history.length; return s; }
  function log(ev) {
    if (!SESSION || RENDER) return;
    ev.id = SESSION.sid + '-' + (++seq); ev.sid = SESSION.sid; ev.t = Date.now();
    ev.task = UT.task ? UT.task.id : null; ev.ph = UT.mode === 'run' ? 't' : (UT.mode === 'done' ? 'x' : 'o');
    buf.push(ev); saveSession();
    if (buf.length >= 40) commit();
  }
  // Full screen: a permission prompt (microphone) or a system gesture drops the browser out of full screen,
  // and a page may only go back in on a tap. So the moderator's choice is remembered and the next tap restores it.
  const FS = {
    want: localStorage.getItem('ut_fs') === '1',
    save() { try { localStorage.setItem('ut_fs', this.want ? '1' : '0'); } catch (e) { } },
    enter() { const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => { }); }
  };
  if (!RENDER && document.fullscreenEnabled) {
    document.addEventListener('click', () => { if (FS.want && !document.fullscreenElement) FS.enter(); }, true);
    document.addEventListener('fullscreenchange', () => setTimeout(layout, 300));
  }
  function commit() {
    if (SESSION && remoteDirty) { remoteDirty = false; ST.enqueue({ session: sessionRecord() }); }
    if (buf.length) { ST.enqueue({ events: buf }); buf = []; }
    if (ST.pendingCount()) ST.flush().then(MOD.refreshSync);
  }
  setInterval(commit, 4000);

  // ------------------------------------------------------------------ voice recording
  const REC = window.UTREC;
  const recOk = () => !!(REC && REC.supported());
  function recDot(st) {
    let d = $('#sbRec');
    if (!d) { const t = $('.statusbar .t'); if (!t) return; d = document.createElement('i'); d.id = 'sbRec'; d.title = 'Suara sedang direkam'; t.appendChild(d); }
    d.style.display = st && st.recording ? '' : 'none';
  }
  if (REC) {
    REC.setLogger(ev => { if (SESSION && REC.state().sid === SESSION.sid) log(ev); });
    REC.onChange(st => { recDot(st); if (mod.classList.contains('on')) MOD.refreshRec(); });
  }
  // start recording for this session if the moderator turned it on (used on start and on resume)
  function recResume() {
    if (!recOk() || !SESSION || !SESSION.audio || !SESSION.audio.on || RENDER) return;
    REC.start(SESSION.sid).catch(e => { SESSION.audio.lastError = e.message; remoteDirty = true; appToast('Rekaman suara belum aktif. Buka panel moderator.'); });
  }
  // stop recording, then send finished recordings to Drive (when an Apps Script URL is set)
  function recFinish() {
    if (!recOk()) return Promise.resolve();
    return REC.stop().then(() => REC.uploadPending()).then(() => { if (mod.classList.contains('on')) MOD.refreshRec(); });
  }
  window.addEventListener('online', () => ST.flush().then(MOD.refreshSync));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') commit(); });

  // "Menunggu Pembayaran": the payment completes by itself a few seconds after the screen opens
  const VA_AUTO = 2000; let vaT = null, vaKey = null;
  function vaSchedule(t) {
    if (t.id !== 'topup_va' && t.id !== 'va_detail') { clearTimeout(vaT); vaKey = null; return; }
    const pg = NAV.find(n => n.id === 'topup_va'); if (!pg || vaKey === pg.k) return;
    vaKey = pg.k; clearTimeout(vaT);
    const left = Math.max(1000, VA_AUTO - (Date.now() - (pg.p.vts || Date.now())));
    vaT = setTimeout(() => { if (NAV.find(n => n.k === vaKey)) { log({ type: 'biz', what: 'va_paid_auto' }); ACT.vapaid(); } vaKey = null; }, left);
  }
  setInterval(() => { const el = document.getElementById('vaTimer'); const pg = NAV.find(n => n.id === 'topup_va'); if (el && pg) el.textContent = R.vaClock(R.VA_WAIT - (Date.now() - (pg.p.vts || Date.now()))); }, 1000);
  function onScreen(t) {
    if (RENDER) return;
    vaSchedule(t);
    let pi = 0; NAV.forEach((n, i) => { if (!isOverlay(n.id)) pi = i; });
    const base = NAV[pi];
    const p = clone(t.p || {}); delete p.digits;
    const bp = clone(base.p || {}); delete bp.digits;
    log({ type: 'screen', screen: t.id, p, base: base.id !== t.id ? base.id : null, bp: base.id !== t.id ? bp : null, st: snapshot(), vh: VH });
    UT.checkEnd(t);
  }
  // Taps: finger down and up in (almost) the same spot. Never counted as a tap:
  //  - any scroll while the finger is down (vertical or the horizontal chip/card rows)
  //  - the browser taking over the gesture to scroll (pointercancel)
  //  - a touch that stops a scroll that is still sliding (momentum): the app does nothing then either
  //  - a long press
  let pd = null, lastScroll = 0, dropped = null;
  const FLING_MS = 160, SLOP = 10;
  device.addEventListener('scroll', () => { lastScroll = Date.now(); if (pd) pd.scrolled = true; }, true);
  device.addEventListener('pointerdown', e => {
    if (RENDER || e.target.closest('#ut') || e.target.closest('#mod') || e.target.closest('#sbhot')) { pd = null; return; }
    pd = { x: e.clientX, y: e.clientY, t: Date.now(), target: e.target, fling: Date.now() - lastScroll < FLING_MS, scrolled: false };
  }, true);
  device.addEventListener('pointercancel', () => { pd = null; }, true);
  device.addEventListener('pointerup', e => {
    if (!pd) return; const d = pd; pd = null;
    // kept for a moment: if the browser still treats it as a click on a button, it was a real tap after all
    if (d.scrolled || d.fling) { dropped = Object.assign(d, { up: Date.now() }); return; }
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) / scale > SLOP || Date.now() - d.t > 1200) return;
    recordTap(d.x, d.y, d.target);
  }, true);
  function recordTap(cx, cy, target) {
    const rect = device.getBoundingClientRect();
    const x = Math.round((cx - rect.left) / scale), vy = Math.round((cy - rect.top) / scale);
    const t = top(); if (!t) return;
    const a = target.closest('[data-act]');
    const isPush = a && a.classList.contains('push');
    const inInput = target.closest('input,textarea');
    let hit = a ? a.getAttribute('data-hit') : (inInput ? 'Kolom input' : null);
    const disabled = a && a.disabled;
    const mis = !a && !inInput || !!disabled;
    if (disabled) hit += ' (nonaktif)';
    let zone, y;
    const layer = target.closest('.layer');
    if (isPush) { zone = 'v'; y = vy; }
    else if (isOverlay(t.id)) { zone = 'o'; y = VH - vy; }
    else {
      const sc = layer && layer.querySelector('.scroll');
      if (target.closest('.scroll')) { const sr = sc.getBoundingClientRect(); zone = 's'; y = Math.round((cy - sr.top) / scale + sc.scrollTop); }
      else if (target.closest('.sticky')) { zone = 'b'; y = VH - vy; }
      else { zone = 't'; y = vy; }
    }
    log({ type: 'tap', screen: isPush ? 'push' : t.id, x, y, zone, vy, hit, mis });
  }

  // ------------------------------------------------------------------ session persistence
  const SKEY = 'ut_session';
  let remoteDirty = false;
  // everything needed to put the participant back exactly where they were
  function snapState() {
    return {
      S: S ? clone(S) : null,
      NAV: NAV.map(n => { const p = Object.assign({}, n.p || {}); delete p.digits; return { id: n.id, p }; }),
      mode: UT.mode, task: UT.task ? clone(UT.task) : null, t0: UT.t0 || null, fab: UT.fab, last: Date.now()
    };
  }
  function sessionRecord() {
    const tasks = UT.tasks(); const cur = tasks[UT.idx];
    return Object.assign({}, SESSION, {
      progress: { idx: UT.idx, total: tasks.length, cur: cur ? cur.id : null, done: Object.values(UT.results).filter(x => x === 'done').length, screen: top() ? top().id : null, mode: UT.mode, last: Date.now() },
      resume: { seq, idx: UT.idx, results: UT.results, tipSeen: UT.tipSeen, snap: snapState() }
    });
  }
  function saveSession() {
    if (!SESSION) return;
    try { localStorage.setItem(SKEY, JSON.stringify({ s: SESSION, seq, idx: UT.idx, results: UT.results, tipSeen: UT.tipSeen, snap: snapState() })); } catch (e) { }
    remoteDirty = true;
  }
  // Resume a session: from this device after an accidental close, or from the list of unfinished sessions
  function resumeFrom(saved, remote) {
    try { resumeInner(saved, remote); }
    catch (e) {
      log({ type: 'error', what: 'resume_failed', reason: String((e && e.message) || e).slice(0, 300) });
      try { MOD.close(); UT.brief(); } catch (x) { }
    }
    // a session must always have the task layer running
    if (SESSION && UT.mode === 'idle') UT.brief();
  }
  function resumeInner(saved, remote) {
    procBusy = false;
    SESSION = saved.s; seq = (saved.seq || 0) + (remote ? 5000 : 0);
    UT.idx = saved.idx || 0; UT.results = saved.results || {}; UT.tipSeen = !!saved.tipSeen;
    clearTimeout(UT.dseT); const pb = $('.push'); if (pb) pb.remove();
    MOD.close();
    const sn = saved.snap;
    if (UT.idx >= UT.tasks().length) { UT.finish(); return; }
    recResume();
    if (!sn || !sn.S || ['brief', 'idle', undefined, null].includes(sn.mode)) { UT.brief(); appToast('Sesi dilanjutkan'); return; }
    if (sn.fab) UT.fab = sn.fab;
    S = sn.S; S.history = S.history || []; S.notifs = S.notifs || [];
    NAV = (sn.NAV && sn.NAV.length ? sn.NAV : [{ id: 'home', p: {} }]).map(n => ({ id: n.id, p: n.p || {}, k: ++kSeq }));
    // never resume inside PIN entry or "Memproses": go back to the step before it
    while (NAV.length > 1 && (top().id === 'processing' || top().id === 'pin')) NAV.pop();
    const t = sn.task || UT.tasks()[UT.idx];
    UT.task = t ? Object.assign({}, t) : null;
    const gap = Math.max(0, Date.now() - (sn.last || Date.now()));
    if (sn.mode === 'run' && UT.task) {
      UT.mode = 'run'; UT.t0 = (sn.t0 || Date.now()) + gap; lastScreenKey = null;
      log({ type: 'task_resume', tid: UT.task.id, gap, by: remote ? 'list' : 'reload' });
      render(); UT.showFab(false);
      if (UT.task.dse && !UT.task.nid) { const amt = UT.task.dse, id = UT.task.id; UT.dseT = setTimeout(() => { if (UT.task && UT.task.id === id && UT.mode === 'run') dse(amt); }, 2000); }
    } else if (sn.mode === 'done' && UT.task) {
      UT.mode = 'done'; renderLayers(NAV); lastScreenKey = top().id + '|' + NAV.length + '|' + (top().k || ''); UT.showDone(UT.task);
    } else if (sn.mode === 'after' && UT.task) {
      renderLayers(NAV); UT.afterTask(UT.task);
    } else if (sn.mode === 'end') { UT.finish(); return; }
    else UT.brief();
    saveSession(); commit();
    appToast('Sesi dilanjutkan');
  }
  function loadSession() { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } }

  // ------------------------------------------------------------------ usability task layer
  const ut = $('#ut');
  const SV = {
    min: '<svg viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
    task: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4.5V3h6v1.5M9 10h6M9 14h4"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="#5B2BB5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 10h6M9 14h4"/></svg>',
    skip: '<svg viewBox="0 0 24 24" fill="none" stroke="#C62828" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l9 7-9 7zM18 5v14"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="#5B2BB5"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>'
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let CFGM = C.merged(ST.cachedConfig());

  const UT = {
    idx: 0, task: null, mode: 'idle', results: {}, fab: { side: 'r', y: 520 }, tipSeen: false, menuOpen: false,
    tasks() { return CFGM.tasks; },
    prog() {
      return `<div class="ut-prog">${this.tasks().map((t, i) => `<i class="${i < this.idx ? 'd' : (i === this.idx ? 'c' : '')}"></i>`).join('')}</div>`;
    },
    head(t) {
      const sc = C.SCENARIOS[t.scenario];
      return `<span class="ut-k">Tugas ${this.idx + 1} dari ${this.tasks().length}${t.steps ? ` · Langkah ${t.step}/${t.steps}` : ''}</span>
        <div class="ut-title">${esc(t.title)}</div><div class="ut-text">${esc(t.text)}</div>`;
    },
    brief() {
      const t = this.tasks()[this.idx]; this.task = null; this.mode = 'brief';
      clearTimeout(this.dseT); const pb = $('.push'); if (pb) pb.remove();
      // show the starting screen behind the drawer
      setState(t.start); NAV = [{ id: t.startScreen || 'home', p: {}, k: ++kSeq }]; lastScreenKey = null; renderLayers(NAV);
      ut.innerHTML = `<div class="ut-scrim"></div><div class="ut-sheet"><div class="ut-grab"></div><div class="ut-body">${this.head(t)}</div>
        <button class="ut-btn" id="utStart">Mulai Tugas</button></div>`;
      $('#utStart').onclick = () => this.start();
      saveSession();
    },
    start() {
      const t = this.tasks()[this.idx]; this.task = Object.assign({}, t); this.mode = 'run';
      this.t0 = Date.now(); lastScreenKey = null;
      log({ type: 'task_start', screen: t.startScreen || 'home', tid: t.id, scenario: t.scenario });
      render();
      this.showFab(true);
      if (t.dse) { const amt = t.dse; this.dseT = setTimeout(() => { if (this.task && this.task.id === t.id && this.mode === 'run') dse(amt); }, 2000); }
    },
    showFab(firstOfTask) {
      ut.innerHTML = '';
      const f = document.createElement('button'); f.className = 'ut-fab ' + this.fab.side; f.innerHTML = SV.task;
      f.setAttribute('aria-label', 'Tugas');
      ut.appendChild(f); this.placeFab(f);
      this.dragFab(f);
      if (!this.tipSeen && firstOfTask) {
        this.tipSeen = true; saveSession();
        const tip = document.createElement('div'); tip.className = 'ut-tip';
        tip.innerHTML = `<b>Tugas ada di sini</b>Ketuk tombol ungu ini untuk melihat tugas lagi, mengulang tugas, atau menandai kalau Anda kesulitan.<br><button>Mengerti</button>`;
        ut.appendChild(tip);
        const pos = () => { const left = this.fab.side === 'r' ? 360 - 26 - 230 : 34; tip.style.left = Math.max(8, left) + 'px'; tip.style.top = Math.max(40, this.fab.y - 16) + 'px'; };
        pos(); tip.querySelector('button').onclick = () => tip.remove();
        setTimeout(() => tip.remove(), 7000);
      }
    },
    placeFab(f) {
      f.classList.remove('l', 'r'); f.classList.add(this.fab.side);
      f.style.left = (this.fab.side === 'r' ? 360 - 26 : -26) + 'px';
      f.style.top = Math.min(Math.max(40, this.fab.y), VH - 70) + 'px';
    },
    dragFab(f) {
      let st = null;
      f.addEventListener('pointerdown', e => { st = { x: e.clientX, y: e.clientY, fy: this.fab.y, moved: false }; f.setPointerCapture(e.pointerId); e.stopPropagation(); });
      f.addEventListener('pointermove', e => {
        if (!st) return; const dx = (e.clientX - st.x) / scale, dy = (e.clientY - st.y) / scale;
        if (!st.moved && Math.hypot(dx, dy) < 6) return;
        st.moved = true; f.classList.add('drag');
        const baseLeft = this.fab.side === 'r' ? 360 - 26 : -26;
        f.style.left = Math.min(334, Math.max(-26, baseLeft + dx)) + 'px';
        f.style.top = Math.min(VH - 70, Math.max(40, st.fy + dy)) + 'px';
      });
      let dragged = false;
      f.addEventListener('pointerup', e => {
        if (!st) return; const moved = st.moved; st = null; f.classList.remove('drag');
        dragged = moved;
        if (moved) {
          const l = parseFloat(f.style.left); this.fab.side = l + 26 > 180 ? 'r' : 'l'; this.fab.y = parseFloat(f.style.top);
          this.placeFab(f); saveSession();
        }
      });
      f.addEventListener('pointercancel', () => { st = null; f.classList.remove('drag'); });
      // open on click (after pointerup) so the same tap cannot also close the menu
      f.addEventListener('click', e => { e.stopPropagation(); if (dragged) { dragged = false; return; } this.viewTask(); });
    },
    openMenu(f) {
      const tip = $('.ut-tip'); if (tip) tip.remove();
      const catcher = document.createElement('div'); catcher.className = 'ut-catch';
      const m = document.createElement('div'); m.className = 'ut-menu';
      m.innerHTML = `<button data-u="view">${SV.eye}Lihat tugas</button><button data-u="skip">${SV.skip}Menyerah</button>`;
      ut.appendChild(catcher); ut.appendChild(m);
      const y = Math.min(this.fab.y, VH - 130);
      m.style.top = y + 'px'; if (this.fab.side === 'r') m.style.right = '36px'; else m.style.left = '36px';
      const close = () => { m.remove(); catcher.remove(); };
      catcher.onclick = close;
      m.onclick = e => {
        const b = e.target.closest('button'); if (!b) return; close();
        if (b.dataset.u === 'view') this.viewTask(); else this.confirmGiveUp();
      };
      log({ type: 'ut', what: 'fab_menu' });
    },
    viewTask() {
      const t = this.task; log({ type: 'ut', what: 'view_task' });
      ut.innerHTML = `<div class="ut-scrim"></div><div class="ut-sheet"><div class="ut-grab"></div><button class="ut-min" id="utMin">${SV.min}</button><div class="ut-body">${this.head(t)}
        ${t.gaveUp ? '<div class="ut-flag">Ditandai menyerah. Lanjutkan tugas dengan bantuan moderator.</div>' : ''}</div>
        <button class="ut-btn" id="utCont">Lanjutkan Tugas</button>
        <div class="ut-row2"><button class="ut-btn ghost" id="utRestart">Ulangi tugas</button>${t.gaveUp ? '<button class="ut-btn ghost warn" id="utSkip">Lewati tugas</button>' : '<button class="ut-btn ghost warn" id="utGiveUp">Menyerah</button>'}</div></div>`;
      $('#utRestart').onclick = () => this.confirmRestart();
      const g = $('#utGiveUp'); if (g) g.onclick = () => this.confirmGiveUp();
      const sk = $('#utSkip'); if (sk) sk.onclick = () => this.confirmSkip();
      $('#utMin').onclick = $('#utCont').onclick = () => this.showFab(false);
      $('.ut-scrim').onclick = () => this.showFab(false);
    },
    // the participant can't finish alone: mark it, then the moderator guides them to the end of the task
    confirmGiveUp() {
      ut.innerHTML = `<div class="ut-scrim"></div><div class="ut-sheet"><div class="ut-grab"></div>
        <div class="ut-title">Tandai menyerah?</div><div class="ut-text">Tidak apa-apa kalau tugas ini sulit. Tugas tetap dilanjutkan, dan moderator akan membantu sampai selesai.</div>
        <button class="ut-btn" id="utGuYes">Ya, tandai menyerah</button>
        <div class="ut-row2"><button class="ut-btn ghost" id="utGuNo">Kembali ke tugas</button><button class="ut-btn ghost warn" id="utGuSkip">Lewati tugas</button></div></div>`;
      $('#utGuNo').onclick = () => this.viewTask();
      $('#utGuSkip').onclick = () => this.confirmSkip();
      $('#utGuYes').onclick = () => {
        this.task.gaveUp = true; this.task.gaveUpAt = Date.now();
        log({ type: 'task_giveup', tid: this.task.id, dur: Date.now() - this.t0, screen: top().id });
        saveSession(); commit(); this.showFab(false);
      };
    },
    // start the same task over: its first screen and starting balances; the clock keeps counting the total
    confirmRestart() {
      ut.innerHTML = `<div class="ut-scrim"></div><div class="ut-sheet"><div class="ut-grab"></div>
        <div class="ut-title">Ulangi tugas dari awal?</div><div class="ut-text">Aplikasi kembali ke layar dan saldo awal tugas ini.</div>
        <button class="ut-btn" id="utRsYes">Ya, ulangi tugas</button><button class="ut-btn ghost" id="utRsNo">Kembali ke tugas</button></div>`;
      $('#utRsNo').onclick = () => this.viewTask();
      $('#utRsYes').onclick = () => this.restart();
    },
    restart() {
      const t = this.tasks()[this.idx]; const cur = this.task;
      clearTimeout(this.dseT); const pb = $('.push'); if (pb) pb.remove();
      cur.restarts = (cur.restarts || 0) + 1; cur.nid = null;
      log({ type: 'task_restart', tid: cur.id, n: cur.restarts, dur: Date.now() - this.t0, screen: top().id });
      setState(t.start); NAV = [{ id: t.startScreen || 'home', p: {}, k: ++kSeq }]; lastScreenKey = null;
      render(); this.showFab(false); saveSession(); commit();
      if (t.dse) { const amt = t.dse; this.dseT = setTimeout(() => { if (this.task && this.task.id === t.id && this.mode === 'run') dse(amt); }, 2000); }
    },
    confirmSkip(fromSheet) {
      ut.innerHTML = `<div class="ut-scrim"></div><div class="ut-sheet"><div class="ut-grab"></div>
        <div class="ut-title">Lewati tugas ini?</div><div class="ut-text">Tugas ini dicatat tidak selesai, lalu lanjut ke pertanyaan dan tugas berikutnya.</div>
        <button class="ut-btn" id="utSkipYes">Ya, lewati tugas</button><button class="ut-btn ghost" id="utSkipNo">Kembali ke tugas</button></div>`;
      $('#utSkipNo').onclick = () => this.viewTask();
      $('#utSkipYes').onclick = () => this.endTask('skip');
    },
    checkEnd(t) {
      if (this.mode !== 'run' || !this.task) return;
      if (t.id !== this.task.end) return;
      if (this.task.dse && (!this.task.nid || t.p.nid !== this.task.nid)) return;
      // tasks 5 and 6: reaching "Berhasil" only counts when the result is right (bill paid / MOBO received)
      if (!C.goalMet(this.task, S)) {
        log({ type: 'biz', what: 'goal_not_met', goal: this.task.goal, got: C.goalGot(this.task, S), bill: S.bill, mobo: S.mobo });
        return;
      }
      this.endTask('done');
    },
    endTask(how) {
      clearTimeout(this.dseT);
      const t = this.task; const dur = Date.now() - this.t0;
      log({ type: how === 'done' ? 'task_complete' : 'task_skip', tid: t.id, scenario: t.scenario, dur, screen: top().id });
      this.results[t.id] = how; saveSession();
      if (how === 'done') {
        this.mode = 'done'; saveSession(); this.showDone(t);
      } else { this.mode = 'after'; this.afterTask(t); }
      commit();
    },
    showDone(t) {
      t.assisted = !!t.gaveUp;   // help is recorded through "Menyerah", no separate tick
      ut.innerHTML = `<div class="ut-toast"><span class="ok">${SV.ok}</span><div class="utx"><b>Tugas selesai!</b></div><button id="utNext">Lanjut</button></div>`;
      this.dragToast($('.ut-toast'));
      $('#utNext').onclick = () => {
        log({ type: 'task_assist', tid: t.id, assisted: !!t.assisted, gaveUp: !!t.gaveUp, restarts: t.restarts || 0 });
        log({ type: 'ut', what: 'continue' }); this.afterTask(t);
      };
    },
    dragToast(el) {
      if (!el) return;
      const clamp = y => Math.min(VH - el.offsetHeight - 8, Math.max(36, y));
      // always appears at the top; a drag moves it for this time only
      let st = null;
      el.addEventListener('pointerdown', e => { el._moved = false; if (e.target.closest('button, label, input')) return; st = { y: e.clientY, top: el.offsetTop }; el.setPointerCapture(e.pointerId); el.classList.add('drag'); e.stopPropagation(); });
      el.addEventListener('pointermove', e => { if (!st) return; if (Math.abs(e.clientY - st.y) > 4) el._moved = true; el.style.top = clamp(st.top + (e.clientY - st.y) / scale) + 'px'; el.style.bottom = 'auto'; });
      // a tap (no drag) counts as a click: pointer capture can stop the browser from sending one on touch screens
      const end = e => {
        if (!st) return; st = null; el.classList.remove('drag'); this.toastY = parseFloat(el.style.top);
        if (e.type === 'pointerup' && !el._moved && typeof el.onclick === 'function') { el._tapAt = Date.now(); el.onclick({ viaTap: true }); }
      };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    },
    afterTask(t) {
      this.mode = 'after'; saveSession();
      if (t.feedback) this.feedback(t); else this.next();
    },
    feedback(t) {
      const qs = CFGM.questions[t.scenario] || [];
      const sc = C.SCENARIOS[t.scenario];
      const ans = { rating: 0, a: {} };
      ut.innerHTML = `<div class="ut-scrim"></div><div class="ut-sheet" style="max-height:92%"><div class="ut-grab"></div><button class="ut-min" id="utMin" aria-label="Kecilkan">${SV.min}</button><div class="ut-body" style="padding-right:40px">
        <span class="ut-k">${SV.star} Masukan · ${esc(sc ? sc.title : t.scenario)}</span>
        <div class="ut-q"><label>${esc(C.ratingFor(t.scenario, CFGM))}</label>
          <div class="ut-rate">${[1, 2, 3, 4, 5].map(n => `<button data-r="${n}">${n}</button>`).join('')}</div>
          <div class="ut-rl"><span>${C.RATING_LABELS[0]}</span><span>${C.RATING_LABELS[4]}</span></div></div>
        ${qs.map(q => q.type === 'rating'
          ? `<div class="ut-q" data-q="${esc(q.id)}"><label>${esc(q.q)}</label><div class="ut-rate qr">${[1, 2, 3, 4, 5].map(n => `<button data-o="${n}">${n}</button>`).join('')}</div>
              <div class="ut-rl"><span>${C.RATING_LABELS[0]}</span><span>${C.RATING_LABELS[4]}</span></div></div>`
          : q.type === 'choice'
          ? `<div class="ut-q" data-q="${esc(q.id)}"><label>${esc(q.q)}</label><div class="opts">${(q.options || []).map(o => `<button data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`
          : `<div class="ut-q" data-q="${esc(q.id)}"><label>${esc(q.q)}</label><textarea placeholder="Tulis jawaban Anda di sini"></textarea></div>`).join('')}
        </div><button class="ut-btn" id="utSend" disabled>Kirim</button></div>`;
      const fSheet = ut.querySelector('.ut-sheet'), fScrim = ut.querySelector('.ut-scrim');
      const bar = document.createElement('div'); bar.className = 'ut-toast'; bar.style.display = 'none';
      bar.innerHTML = `<div class="utx"><b>Masukan belum dikirim</b>Klik untuk melanjutkan.</div><button id="utOpenFb">Buka</button>`;
      ut.appendChild(bar); let barDrag = false;
      $('#utMin').onclick = () => { log({ type: 'ut', what: 'feedback_min' }); fSheet.style.display = 'none'; fScrim.style.display = 'none'; bar.style.display = 'flex'; if (!barDrag) { barDrag = true; this.dragToast(bar); } };
      bar.onclick = e => { if (bar._moved) return; if (!(e && e.viaTap) && Date.now() - (bar._tapAt || 0) < 700) return; if (bar.style.display === 'none') return; log({ type: 'ut', what: 'feedback_open' }); bar.style.display = 'none'; fScrim.style.display = ''; fSheet.style.display = ''; };
      ut.querySelectorAll('.ut-rate:not(.qr) button').forEach(b => b.onclick = () => {
        ut.querySelectorAll('.ut-rate:not(.qr) button').forEach(x => x.classList.remove('on')); b.classList.add('on'); ans.rating = Number(b.dataset.r); $('#utSend').disabled = false;
      });
      ut.querySelectorAll('.ut-q[data-q] .opts button, .ut-q[data-q] .qr button').forEach(b => b.onclick = () => {
        const box = b.closest('.ut-q'); box.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); ans.a[box.dataset.q] = b.dataset.o;
      });
      $('#utSend').onclick = () => {
        ut.querySelectorAll('.ut-q[data-q] textarea').forEach(ta => { ans.a[ta.closest('.ut-q').dataset.q] = ta.value.trim(); });
        log({ type: 'feedback', scenario: t.scenario, tid: t.id, rating: ans.rating, ratingQ: C.ratingFor(t.scenario, CFGM), answers: qs.map(q => ({ id: q.id, q: q.q, type: q.type || 'text', a: ans.a[q.id] || '' })) });
        commit(); this.next();
      };
    },
    next() {
      this.idx++; this.task = null; saveSession();
      if (this.idx >= this.tasks().length) return this.finish();
      this.brief();
    },
    finish() {
      this.mode = 'end'; this.task = null;
      SESSION.status = 'done'; SESSION.endedAt = Date.now(); ST.enqueue({ session: SESSION }); commit(); saveSession(); recFinish();
      ut.innerHTML = `<div class="ut-scrim" style="background:#fff"></div><div class="ut-sheet" style="top:0;border-radius:0;justify-content:center;animation:none"><div class="ut-done">
        <div class="big">${SV.star}</div><div class="ut-title">Terima kasih!</div><div class="ut-text">Semua tugas sudah selesai. Masukan Anda sangat membantu kami membuat aplikasi yang lebih mudah dipakai.</div>
        <div class="ut-text" style="margin-top:16px;font-size:13px;color:#888">Silakan kembalikan ponsel ke moderator.</div>
        <button class="ut-btn" id="utHome">Kembali ke halaman awal</button></div></div>`;
      $('#utHome').onclick = () => {
        localStorage.removeItem(SKEY);
        SESSION = null; this.idx = 0; this.results = {}; this.tipSeen = false; this.mode = 'idle'; this.task = null; ut.innerHTML = '';
        setState(C.TASKS[0].start); NAV = [{ id: 'home', p: {}, k: ++kSeq }]; lastScreenKey = null; renderLayers(NAV);
        MOD.resetForm(); MOD.open();
      };
    }
  };
  function needsPin(t) { return t.expected && t.expected.indexOf('pin') >= 0; }

  // ------------------------------------------------------------------ moderator panel (hidden)
  const mod = $('#mod');
  // picture for the guide: press and hold the clock, then the PIN pad
  const GUIDE_FIG = `<svg class="gfig" viewBox="0 0 300 168" role="img" aria-label="Klik dan tahan jam di pojok kiri atas sampai layar PIN muncul, lalu masukkan PIN moderator">
    <defs><clipPath id="gfPhone"><rect x="8" y="10" width="126" height="150" rx="16"/></clipPath></defs>
    <g clip-path="url(#gfPhone)">
      <rect x="8" y="10" width="126" height="150" fill="#fff"/>
      <rect x="8" y="10" width="126" height="30" fill="#FFD400"/>
      <rect x="20" y="78" width="102" height="9" rx="4.5" fill="#EEE"/><rect x="20" y="93" width="74" height="9" rx="4.5" fill="#EEE"/>
      <rect x="20" y="110" width="102" height="9" rx="4.5" fill="#EEE"/>
      <rect x="20" y="134" width="102" height="16" rx="8" fill="#5B2BB5"/>
    </g>
    <rect x="8" y="10" width="126" height="150" rx="16" fill="none" stroke="#2E1A5C" stroke-width="3"/>
    <rect x="11" y="15" width="48" height="23" rx="11.5" fill="#EC008C" opacity=".18"/><rect x="15" y="18" width="40" height="17" rx="8.5" fill="#fff" stroke="#EC008C" stroke-width="2.5"/>
    <text x="35" y="29.5" font-size="10" font-weight="800" fill="#1F1F20" text-anchor="middle">18:30</text>
    <path d="M35 38 V52" stroke="#EC008C" stroke-width="2" stroke-linecap="round"/>
    <rect x="14" y="52" width="84" height="20" rx="10" fill="#EC008C"/><text x="56" y="66" font-size="10.5" font-weight="800" fill="#fff" text-anchor="middle">Klik &amp; tahan</text>
    <path d="M144 84 H160" stroke="#5B2BB5" stroke-width="3" stroke-linecap="round"/><path d="M156 78 L163 84 L156 90" fill="none" stroke="#5B2BB5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="170" y="10" width="122" height="150" rx="16" fill="#2E1A5C"/>
    <text x="231" y="34" font-size="11" font-weight="800" fill="#fff" text-anchor="middle">PIN moderator</text>
    <g fill="#fff">${[0, 1, 2, 3].map(i => `<circle cx="${204 + i * 18}" cy="48" r="4"/>`).join('')}</g>
    <g fill="rgba(255,255,255,.18)">${[0, 1, 2].map(r => [0, 1, 2].map(c => `<circle cx="${201 + c * 30}" cy="${74 + r * 26}" r="10"/>`).join('')).join('')}</g>
    <g fill="#fff" font-size="10" font-weight="700" text-anchor="middle">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => `<text x="${201 + (i % 3) * 30}" y="${78 + Math.floor(i / 3) * 26}">${n}</text>`).join('')}</g>
  </svg>`;
  const MOD = {
    form: { name: '', outlet: '', role: 'Pemilik', city: '', moderator: localStorage.getItem('ut_mod_name') || '', rec: localStorage.getItem('ut_rec_on') === '1', consent: false },
    // a PIN is asked each time the panel opens, so a participant or a stray visitor can't get in
    open() {
      mod.classList.add('on'); this.draw();
      if (this.unlocked || $('#device > .utpin')) return;
      const running = SESSION && SESSION.status === 'active';
      window.UTPIN.ask({ into: $('#device'), title: 'PIN moderator', sub: 'Panel ini hanya untuk moderator.',
        cancel: running ? () => this.close() : null, onOk: () => { this.unlocked = true; } });
    },
    close() { mod.classList.remove('on'); this.unlocked = false; },
    // moderator guide, shown after the form is filled in; its button starts the session
    showGuide() {
      const old = $('#mGuide'); if (old) old.remove();
      const g = document.createElement('div'); g.id = 'mGuide';
      g.innerHTML = `<div class="mh"><h2>Panduan moderator</h2><p>Bacakan dan lakukan sebelum ponsel diserahkan ke peserta.</p></div>
        <div class="gb">${C.GUIDE.map(sec => `<details class="box gsec"><summary><h4>${esc(sec.title)}</h4><i class="chev"></i></summary><ol>${sec.items.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>`).join('')}
          <details class="box gsec"><summary><h4>Kembali ke panel moderator</h4><i class="chev"></i></summary>${GUIDE_FIG}
            <ol><li>Di layar mana pun, <b>klik dan tahan jam di pojok kiri atas</b> sampai layar input PIN muncul.</li><li>Masukkan PIN moderator. Panel moderator terbuka dan tugas peserta tetap tersimpan.</li><li>Ketuk <b>Lanjutkan sesi</b> atau <b>Tutup</b> untuk kembali ke tugas.</li></ol></details></div>
        <div class="gf"><div class="err" id="mGErr"></div><button class="mbtn" id="mGo">Mulai sesi</button><button class="mbtn sec" id="mGBack">Kembali ke form</button></div>`;
      mod.appendChild(g);
      $('#mGBack').onclick = () => g.remove();
      $('#mGo').onclick = () => {
        const f = this.form, b = $('#mGo');
        if (f.rec) {
          const sid = newSid(); b.disabled = true; b.textContent = 'Menyalakan mikrofon…';
          REC.start(sid).then(() => { g.remove(); MOD.names[sid] = f.name; startSession(Object.assign({}, f), sid); f.role = 'Pemilik'; f.consent = false; })
            .catch(e => { b.disabled = false; b.textContent = 'Mulai sesi'; $('#mGErr').textContent = e.message + ' Kembali ke form dan pilih Nonaktif untuk mulai tanpa rekaman.'; });
          return;
        }
        g.remove(); startSession(Object.assign({}, f)); f.role = 'Pemilik';
      };
    },
    // sessions recorded on this phone before it was linked to the Google Sheet
    localBox() {
      if (ST.mode() !== 'sheet') return '';
      const L = ST.localOnly(); if (!L.sessions.length) return '';
      return `<div class="lclbox"><b>${L.sessions.length} sesi hanya tersimpan di ponsel ini</b><span>Sesi ini dijalankan sebelum ponsel terhubung ke Google Sheet: ${esc(L.sessions.map(x => x.name || x.outlet).join(', '))}.</span>
        <button class="mbtn" id="mPushLocal">Kirim ke Google Sheet</button><div class="err" id="mPushMsg"></div></div>`;
    },
    refreshSync() { const el = $('#modSync'); if (el) el.textContent = ST.pendingCount() ? ST.pendingCount() + ' data menunggu dikirim' : 'Semua data terkirim'; },
    // keep what the moderator has typed: any redraw (full screen, connection test, background refresh) starts from it
    keepForm() {
      const f = this.form; const v = id => { const el = document.getElementById(id); return el ? el.value : null; };
      [['name', 'mName'], ['outlet', 'mOutlet'], ['city', 'mCity'], ['moderator', 'mMod']].forEach(([k, id]) => { const x = v(id); if (x !== null) f[k] = x; });
      const ep = v('mEp'); if (ep !== null) this.epDraft = ep;
    },
    // next participant: clear the form, including fields still in the (hidden) panel, so keepForm can't bring them back
    resetForm() {
      Object.assign(this.form, { name: '', outlet: '', city: '', role: 'Pemilik' });
      ['mName', 'mOutlet', 'mCity'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    },
    draw() {
      this.keepForm();
      const ep = this.epDraft != null ? this.epDraft : ST.endpoint();
      // one box for everything this phone sends: session data and voice recordings go out with one button
      const rec = recOk();
      let conn = `<div class="box"><h4>Penyimpanan data &amp; rekaman</h4>
        <div class="stat"><span>Mode</span><b>${ST.modeLabel()}</b></div>
        <div class="stat"><span>Data sesi</span><b id="modSync"></b></div>
        <div class="sub-h">Tes mikrofon</div>${this.micBox()}
        ${rec ? `<div class="sub-h">Rekaman suara di ponsel ini</div><div id="mRecList"><div class="note" style="margin:0">Memuat…</div></div>
          ${ST.mode() === 'sheet' ? '' : '<div class="note">Rekaman disimpan di ponsel ini. Setelah URL Apps Script diisi, rekaman otomatis diunggah ke Google Drive saat sesi selesai.</div>'}` : ''}
        <button class="mbtn" id="mSync">${rec && ST.mode() === 'sheet' ? 'Kirim data &amp; rekaman sekarang' : 'Kirim data sekarang'}</button><div class="err" id="mSyncMsg"></div>
        ${this.localBox()}
        <label>URL Apps Script (dari tim riset)</label><input type="url" id="mEp" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(ep)}" placeholder="https://script.google.com/macros/s/.../exec">
        <button class="mbtn sec" id="mEpSave">Simpan & tes koneksi</button><div class="err" id="mEpMsg"></div></div>`;
      let body;
      if (!SESSION || SESSION.status !== 'active') {
        const f = this.form;
        body = `<div class="box"><h4>Daftar peserta</h4><div class="note" style="margin:0 0 8px">Lanjutkan sesi yang dijeda atau tertutup tidak sengaja. Peserta akan kembali ke layar dan tugas terakhirnya.</div><div id="mResume"><div class="note">Memuat…</div></div></div><div class="box"><h4>Sesi baru</h4>
          <label>Nama peserta</label><input type="text" id="mName" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(f.name)}" placeholder="mis. Budi Santoso">
          <label>Nama toko</label><input type="text" id="mOutlet" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(f.outlet)}" placeholder="mis. Toko Berkah Cell">
          <label>Peran peserta</label><div class="seg" id="mRole">${['Pemilik', 'Frontliner'].map(r => `<button class="${f.role === r ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}</div>
          <label>Kota</label><input type="text" id="mCity" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(f.city)}" placeholder="mis. Bekasi">
          <label>Nama moderator</label><input type="text" id="mMod" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(f.moderator)}" placeholder="Nama Anda">
          <label>Rekam suara</label><div class="seg" id="mRec"><button class="${f.rec ? 'on' : ''}" data-v="1">Aktif</button><button class="${f.rec ? '' : 'on'}" data-v="0">Nonaktif</button></div>
          <div id="mRecBox" style="${f.rec ? '' : 'display:none'}">
            <button class="ck${f.consent ? ' on' : ''}" id="mConsent"><span class="cb"></span><span>Peserta sudah setuju suaranya direkam untuk keperluan riset.</span></button>
            <div class="note">Tes mikrofon ada di kotak Penyimpanan data &amp; rekaman di bawah.</div>
          </div>
          <button class="mbtn" id="mStart">Mulai sesi</button><div class="err" id="mErr"></div>
          <div class="note">Setelah sesi dimulai, berikan ponsel ke peserta. Panel ini bisa dibuka lagi dengan klik dan tahan jam di pojok kiri atas layar sampai layar input PIN muncul.</div></div>
          ${document.fullscreenEnabled ? `<div class="box"><button class="mbtn sec" id="mFull">${document.fullscreenElement ? 'Keluar dari layar penuh' : 'Layar penuh'}</button><div class="note">Gunakan layar penuh supaya prototipe terasa seperti aplikasi asli.</div></div>` : ''}`;
      } else {
        const tasks = UT.tasks();
        body = `<div class="box"><h4>Sesi berjalan</h4>
          ${SESSION.name ? `<div class="stat"><span>Peserta</span><b>${esc(SESSION.name)}</b></div>` : ''}<div class="stat"><span>Toko</span><b>${esc(SESSION.outlet)}</b></div><div class="stat"><span>Peran</span><b>${esc(SESSION.role)}</b></div>
          <div class="stat"><span>Kota</span><b>${esc(SESSION.city)}</b></div><div class="stat"><span>Tugas sekarang</span><b>${UT.idx < tasks.length ? (UT.idx + 1) + '. ' + tasks[UT.idx].id : 'Selesai'}</b></div>
          <div class="stat"><span>Progres</span><b>${tasks.filter(t => UT.results[t.id] === 'done').length} dari ${tasks.length} tugas selesai</b></div>
          <button class="mbtn sec" id="mPick">Pilih tugas</button>
          <div class="note">Pindah tugas akan mengulang saldo sesuai awal tugas itu.</div>
          <button class="mbtn" id="mResumeCur">Lanjutkan sesi</button><div id="mEndBox" style="display:none"><label>Catatan penghentian sesi</label><textarea id="mEndNote" rows="2" placeholder="mis. Peserta harus melayani pelanggan"></textarea><button class="mbtn sec" id="mEndCancel">Batal</button></div><button class="mbtn warn" id="mEnd">Akhiri sesi</button></div>
          <div class="box"><h4>Rekam suara</h4><div id="mRecNow"></div>
            <div id="mRecCons" style="display:none"><button class="ck" id="mConsent2"><span class="cb"></span><span>Peserta sudah setuju suaranya direkam untuk keperluan riset.</span></button></div>
            <button class="mbtn sec" id="mRecToggle"></button></div>
          <div class="box"><h4>Peserta lain</h4><div class="note" style="margin:0">Sesi ini dijeda dan tetap bisa dilanjutkan dari daftar peserta.</div><button class="mbtn sec" id="mNew">Mulai sesi peserta baru</button></div>
          ${document.fullscreenEnabled ? `<div class="box"><button class="mbtn sec" id="mFull">${document.fullscreenElement ? 'Keluar dari layar penuh' : 'Layar penuh'}</button></div>` : ''}`;
      }
      if (!SESSION || SESSION.status !== 'active') setTimeout(() => this.loadResume(), 0);
      const keepGuide = $('#mGuide');
      mod.innerHTML = `<div class="mh"><h2>Panel Moderator</h2><p>Hanya untuk moderator · v${C.version}</p>${SESSION && SESSION.status === 'active' ? '<button class="x" id="mClose">Tutup</button>' : ''}</div><div class="mb">${body}${conn}<div class="box"><a class="mbtn sec" style="margin-top:0;display:flex;align-items:center;justify-content:center;text-decoration:none" href="dashboard/index.html">Buka dashboard</a></div></div>`;
      if (keepGuide) mod.appendChild(keepGuide);   // a background refresh must not close the guide
      this.refreshSync(); this.bind(); this.refreshRec();
    },
    // microphone check block (shared by the new-session and running-session views)
    micBox() {
      const pr = REC ? REC.problems() : ['Perekam suara tidak tersedia.'];
      const f = recOk() ? REC.format() : null;
      return `<div class="mic">
        ${pr.length ? `<div class="err" style="margin-top:10px">${esc(pr[0])}</div>` : ''}
        <button class="mbtn sec" id="mMicTest"${pr.length ? ' disabled' : ''}>Tes mikrofon (3 detik)</button>
        <div class="lv"><i id="mMicLv"></i></div>
        <div class="note" id="mMicMsg">Minta peserta bicara seperti biasa di posisi duduk saat tes. Rekaman tes langsung diputar ulang dan tidak disimpan.${f ? ' Format: ' + esc(f.label) + '.' : ''}</div>
      </div>`;
    },
    refreshRec() {
      if (!recOk()) return;
      const now = $('#mRecNow');
      if (now && SESSION) {
        const st = REC.state(); const on = SESSION.audio && SESSION.audio.on;
        const mins = st.since ? Math.floor((Date.now() - st.since) / 60000) : 0;
        now.innerHTML = st.recording && st.sid === SESSION.sid
          ? `<div class="stat"><span>Status</span><b class="recon">● Merekam · bagian ${st.part} · ${mins} mnt</b></div>`
          : `<div class="stat"><span>Status</span><b>${on ? 'Belum merekam' : 'Nonaktif'}</b></div>${st.error || (SESSION.audio && SESSION.audio.lastError) ? `<div class="err">${esc(st.error || SESSION.audio.lastError)}</div>` : ''}`;
        const tg = $('#mRecToggle'); if (tg) tg.textContent = on ? 'Matikan rekam suara' : 'Nyalakan rekam suara';
        const cons = $('#mRecCons'); if (cons) cons.style.display = !on && !(SESSION.audio && SESSION.audio.consent) ? '' : 'none';
      }
      const list = $('#mRecList'); if (!list) return;
      REC.summary().then(ss => {
        if (!list.isConnected) return;
        if (!ss.length) { list.innerHTML = '<div class="note" style="margin:0">Belum ada rekaman.</div>'; return; }
        const lab = s => s.states.recording ? '<b class="recon">● Merekam</b>' : s.states.uploading ? `<b>Mengunggah ${s.progress || 0}%</b>`
          : s.states.failed ? '<b style="color:#C62828">Gagal unggah, coba lagi</b>' : s.states.pending ? `<b>${ST.mode() === 'sheet' ? 'Menunggu unggah' : 'Tersimpan di ponsel'}</b>` : '<b style="color:#1b7f4b">Terunggah ke Drive</b>';
        list.innerHTML = ss.slice(0, 12).map(s => `<div class="rs"><div class="rs-t"><b>${esc(this.nameOf(s.sid))}</b><span>${Math.round(s.dur / 60000)} mnt · ${(s.bytes / 1048576).toFixed(1)} MB · ${s.parts} bagian</span>${lab(s)}</div>
          ${s.states.pending || s.states.failed || s.states.recording ? `<div class="rs-b"><button data-play="${esc(s.sid)}">Putar</button><button data-dl="${esc(s.sid)}">Unduh</button></div>` : ''}</div>`).join('')
          + (ss.some(s => s.states.pending || s.states.failed) && ST.mode() === 'sheet' ? '<div class="note">Hapus data browser atau ganti ponsel hanya setelah semua rekaman berstatus "Terunggah ke Drive".</div>' : '');
        list.querySelectorAll('[data-play]').forEach(b => b.onclick = () => this.playLocal(b.dataset.play, b));
        list.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => this.downloadLocal(b.dataset.dl, b));
      }).catch(() => { });
    },
    names: {},
    nameOf(sid) { if (SESSION && SESSION.sid === sid) return SESSION.name || SESSION.outlet; return this.names[sid] || sid; },
    async playLocal(sid, btn) {
      const old = mod.querySelector('audio.rsa'); if (old) { old.pause(); old.remove(); if (old.dataset.sid === sid) return; }
      const r = await REC.sessionBlob(sid); if (!r) return;
      const a = document.createElement('audio'); a.className = 'rsa'; a.controls = true; a.dataset.sid = sid; a.src = URL.createObjectURL(r.blob);
      btn.closest('.rs').appendChild(a); a.play().catch(() => { });
    },
    async downloadLocal(sid, btn) {
      const r = await REC.sessionBlob(sid); if (!r) return;
      const name = `rekaman_${sid}.${r.ext}`;
      try {
        const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
        if (dl) { await dl.save({ filename: name, data: r.blob }); return; }
      } catch (e) { }
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 1000);
    },
    async micTest(btn) {
      const msg = $('#mMicMsg'), lv = $('#mMicLv');
      btn.disabled = true; btn.textContent = 'Merekam… bicara sekarang'; msg.style.color = '#666';
      try {
        const r = await REC.test(3, x => { if (lv) lv.style.width = Math.round(x * 100) + '%'; });
        if (lv) lv.style.width = '0%';
        const quiet = r.peak < 0.08;
        msg.innerHTML = `<b style="color:${quiet ? '#C62828' : '#1b7f4b'}">${quiet ? 'Suara terlalu pelan atau tidak terdengar.' : 'Mikrofon berfungsi.'}</b> Dengarkan hasilnya: apakah suara peserta jelas di atas suara jalan? Format: ${esc(r.label)}.`;
        const a = document.createElement('audio'); a.controls = true; a.src = r.url; a.className = 'rsa'; msg.after(a); a.play().catch(() => { });
        mod.querySelectorAll('.mic audio.rsa').forEach(x => { if (x !== a) x.remove(); });
      } catch (e) { msg.innerHTML = `<b style="color:#C62828">${esc(e.message)}</b>`; }
      btn.disabled = false; btn.textContent = 'Tes mikrofon lagi';
    },
    openPicker() {
      const tasks = UT.tasks();
      const st = (t, i) => { const r = UT.results[t.id];
        if (i === UT.idx && UT.mode !== 'end') return ['cur', 'Sekarang'];
        return r === 'done' ? ['done', 'Selesai'] : r === 'skip' ? ['skip', 'Dilewati'] : ['todo', 'Belum']; };
      const wrap = document.createElement('div');
      wrap.innerHTML = `<div class="pk-scrim"></div><div class="pk"><div class="ut-grab"></div><div class="pk-hd"><b>Pilih tugas</b><button id="pkX">Tutup</button></div>
        <div class="pk-list">${tasks.map((t, i) => { const [k, l] = st(t, i); return `<button class="pk-it${k === 'cur' ? ' on' : ''}" data-j="${i}"><span class="pk-n">${esc(t.id)}</span><span class="pk-t">${esc(t.title)}</span><span class="pk-s ${k}">${l}</span></button>`; }).join('')}</div></div>`;
      mod.appendChild(wrap);
      const close = () => wrap.remove();
      wrap.querySelector('.pk-scrim').onclick = close; wrap.querySelector('#pkX').onclick = close;
      wrap.querySelectorAll('[data-j]').forEach(b => b.onclick = () => {
        if (UT.mode === 'run') log({ type: 'task_abandon', tid: UT.task.id, by: 'moderator' });
        UT.idx = Number(b.dataset.j); close(); this.close(); UT.brief();
      });
    },
    async loadResume() {
      let list = [];
      try { list = await ST.listSessions(); } catch (e) { const el = $('#mResume'); if (el) el.innerHTML = '<div class="err">Gagal memuat: ' + esc(e.message) + '</div>'; return; }
      list.forEach(x => { this.names[x.sid] = x.name ? x.name + ' · ' + x.outlet : x.outlet; }); this.refreshRec();
      const el = $('#mResume'); if (!el) return;
      const tasks = UT.tasks();
      const lastOf = s => (s.progress && s.progress.last) || s.startedAt || 0;
      const open = list.filter(s => s.status === 'active').sort((a, b) => lastOf(b) - lastOf(a));
      const closed = list.filter(s => s.status === 'done' || s.status === 'ended').sort((a, b) => (b.endedAt || lastOf(b)) - (a.endedAt || lastOf(a)));
      const ago = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'baru saja' : m < 60 ? m + ' mnt lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : Math.round(m / 1440) + ' hari lalu'; };
      // exact times: date + time for the start, time only for a later moment on the same day
      const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const two = n => String(n).padStart(2, '0');
      const toD = ts => new Date(isNaN(+ts) ? ts : +ts);   // Sheets may send numbers as text
      const day = ts => { const d = toD(ts); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
      const hm = ts => { const d = toD(ts); return two(d.getHours()) + '.' + two(d.getMinutes()); };
      const full = ts => day(ts) + ', ' + hm(ts);
      const later = (ts, from) => from && day(ts) === day(from) ? hm(ts) : full(ts);
      const stamp = (label, s, endTs, endLabel) => `<span class="rs-ts">${s.startedAt && !isNaN(toD(s.startedAt)) ? label + ' ' + full(s.startedAt) : ''}${endTs ? (s.startedAt ? ' · ' : '') + endLabel + ' ' + later(endTs, s.startedAt) : ''}</span>`;
      const rowOpen = s => {
        const pr = s.progress || {}; const cur = tasks[pr.idx || 0];
        return `<div class="rs"><div class="rt"><b>${esc(s.name ? s.name + ' · ' + s.outlet : s.outlet)}</b><span>${esc(s.role)} · ${esc(s.city)} · ${esc(s.moderator)}</span>
          <span>Tugas ${(pr.idx || 0) + 1} dari ${tasks.length}${cur ? ' (' + esc(cur.id) + ')' : ''} · ${pr.done || 0} selesai · aktif ${ago(lastOf(s))}</span>
          ${stamp('Mulai', s, lastOf(s) && lastOf(s) !== s.startedAt ? lastOf(s) : 0, 'terakhir aktif')}</div>
          <div class="ra"><button class="mbtn" data-rs="${esc(s.sid)}">Lanjutkan</button><button class="mbtn warn" data-rx="${esc(s.sid)}">Hentikan</button></div></div>`;
      };
      const rowDone = s => {
        const pr = s.progress || {}; const full = s.status === 'done';
        return `<div class="rs"><div class="rt" style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1"><b>${esc(s.name ? s.name + ' · ' + s.outlet : s.outlet)}</b><span>${esc(s.role)} · ${esc(s.city)} · ${esc(s.moderator)}</span>
          <span>${pr.done != null ? pr.done + ' dari ' + tasks.length + ' tugas berhasil · ' : ''}${s.endedAt ? 'selesai ' + ago(s.endedAt) : ''}</span>
          ${stamp('Mulai', s, s.endedAt, full ? 'selesai' : 'dihentikan')}</div><span class="pk-s ${full ? 'done' : 'skip'}">${full ? 'Selesai' : 'Dihentikan'}</span></div></div>`;
      };
      const R = this.rs || (this.rs = { tab: 'open', q: '', all: false }); const LIM = 3;
      if (open.length <= LIM) R.q = '';
      el.innerHTML = `<div class="seg" id="rsTab"><button class="${R.tab === 'open' ? 'on' : ''}" data-t="open">Belum selesai (${open.length})</button><button class="${R.tab === 'done' ? 'on' : ''}" data-t="done" aria-haspopup="dialog">Sudah selesai (${closed.length})</button></div>`
        + (open.length > LIM ? `<input type="text" id="rsQ" value="${esc(R.q)}" placeholder="Cari peserta, toko, atau kota" style="margin-top:8px">` : '')
        + '<div id="rsList" style="margin-top:4px"></div>';
      const wrap = el.querySelector('#rsList');
      const showRows = () => {
        const src = R.tab === 'open' ? open : closed; const q = R.q.trim().toLowerCase();
        const f = q ? src.filter(s => [s.name, s.outlet, s.city, s.moderator].join(' ').toLowerCase().indexOf(q) >= 0) : src;
        const shown = R.all || q ? f : f.slice(0, LIM);
        wrap.innerHTML = (shown.length ? shown.map(s => R.tab === 'open' ? rowOpen(s) : rowDone(s)).join('') : `<div class="note" style="padding:8px 0">${q ? 'Tidak ada peserta yang cocok.' : R.tab === 'open' ? 'Tidak ada sesi yang belum selesai.' : 'Belum ada peserta yang selesai.'}</div>`)
          + (f.length > shown.length ? `<button class="mbtn sec" data-more="1" style="margin-top:4px;height:38px;font-size:13px">Tampilkan ${f.length - shown.length} lainnya</button>` : '');
      };
      // finished participants open in a bottom drawer; the unfinished list stays in place behind it
      const openDone = () => {
        const dw = document.createElement('div'); const many = closed.length > 5;
        dw.innerHTML = `<div class="pk-scrim"></div><div class="pk" role="dialog" aria-modal="true" aria-label="Peserta yang sudah selesai"${many ? ' style="height:82%"' : ''}><div class="ut-grab"></div><div class="pk-hd"><b>Sudah selesai (${closed.length})</b><button data-x="1">Tutup</button></div>
          ${many ? '<input type="text" placeholder="Cari peserta, toko, atau kota" aria-label="Cari peserta, toko, atau kota" style="flex:none;margin-bottom:8px">' : ''}<div class="pk-list"></div></div>`;
        const dl = dw.querySelector('.pk-list'), di = dw.querySelector('input');
        const fill = () => {
          const q = di ? di.value.trim().toLowerCase() : '';
          const f = q ? closed.filter(s => [s.name, s.outlet, s.city, s.moderator].join(' ').toLowerCase().indexOf(q) >= 0) : closed;
          dl.innerHTML = f.length ? f.map(rowDone).join('') : `<div class="note" style="padding:8px 0 16px">${q ? 'Tidak ada peserta yang cocok.' : 'Belum ada peserta yang selesai.'}</div>`;
        };
        if (di) di.oninput = fill;
        dw.querySelector('.pk-scrim').onclick = dw.querySelector('[data-x]').onclick = () => dw.remove();
        fill(); mod.appendChild(dw);
      };
      el.querySelector('#rsTab').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t === 'done') { openDone(); return; } R.tab = b.dataset.t; R.all = false; el.querySelectorAll('#rsTab button').forEach(x => x.classList.toggle('on', x === b)); showRows(); };
      const qi = el.querySelector('#rsQ'); if (qi) qi.oninput = () => { R.q = qi.value; showRows(); };
      wrap.addEventListener('click', e => { if (e.target.closest('[data-more]')) { R.all = true; showRows(); } });
      showRows();
      const find = sid => open.find(s => s.sid === sid);
      wrap.addEventListener('click', e => { const b = e.target.closest('[data-rs]'); if (!b) return;
        const s = find(b.dataset.rs); if (!s) return;
        const base = Object.assign({}, s); delete base.resume; delete base.progress;
        const r = s.resume || {};
        resumeFrom({ s: base, seq: r.seq || 0, idx: r.idx != null ? r.idx : ((s.progress && s.progress.idx) || 0), results: r.results || {}, tipSeen: r.tipSeen, snap: r.snap }, true);
      });
      wrap.addEventListener('click', e => { const b = e.target.closest('[data-rx]'); if (!b) return;
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ketuk lagi'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Hentikan'; } }, 4000); return; }
        const s = find(b.dataset.rx); if (!s) return;
        const base = Object.assign({}, s); delete base.resume; base.status = 'ended'; base.endedAt = Date.now();
        ST.enqueue({ session: base }); ST.flush().then(() => { this.refreshSync(); this.loadResume(); });
      });
    },
    bind() {
      const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
      const back = () => { this.close(); if (SESSION && SESSION.status === 'active' && UT.mode === 'idle') UT.brief(); };
      on('mClose', back);
      on('mResumeCur', back);
      on('mFull', () => {
        if (document.fullscreenElement) { FS.want = false; FS.save(); document.exitFullscreen().catch(() => { }); }
        else { FS.want = true; FS.save(); FS.enter(); }
        setTimeout(() => this.draw(), 400);
      });
      on('mPushLocal', async () => {
        const b = $('#mPushLocal'), m = $('#mPushMsg'); b.disabled = true; b.textContent = 'Mengirim…'; m.textContent = '';
        try { const r = await ST.pushLocal(); m.style.color = '#1b7f4b'; m.textContent = `Terkirim: ${r.sessions} sesi, ${r.events} kejadian.`; b.remove(); this.loadResume(); }
        catch (e) { b.disabled = false; b.textContent = 'Coba kirim lagi'; m.style.color = '#C62828'; m.textContent = 'Gagal: ' + e.message; }
      });
      on('mSync', async () => {
        const b = $('#mSync'), m = $('#mSyncMsg'); const label = b.innerHTML; b.disabled = true; b.textContent = 'Mengirim…'; m.style.color = '#666'; m.textContent = '';
        commit(); const r = await ST.flush(); this.refreshSync();
        let err = r.ok ? '' : 'Data belum terkirim: ' + r.error;
        if (recOk() && ST.mode() === 'sheet') { try { await REC.uploadPending(); } catch (e) { err += (err ? ' · ' : '') + 'Rekaman belum terunggah: ' + e.message; } this.refreshRec(); }
        if (!b.isConnected) return;
        b.disabled = false; b.innerHTML = label;
        m.style.color = err ? '#C62828' : '#1b7f4b'; m.textContent = err || 'Semua data terkirim.';
      });
      on('mEpSave', async () => {
        const v = $('#mEp').value.trim(); ST.setEndpoint(v); const msg = $('#mEpMsg'); msg.style.color = '#666'; msg.textContent = 'Menguji…';
        try { await ST.test(); msg.style.color = '#1b7f4b'; msg.textContent = v ? 'Terhubung ke Google Sheet.' : 'Mode lokal.'; CFGM = C.merged(await ST.getConfig()); this.draw(); }
        catch (e) { msg.style.color = '#C62828'; msg.textContent = 'Gagal terhubung: ' + e.message; }
      });
      const role = $('#mRole'); if (role) role.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.form.role = b.dataset.r; role.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
      on('mStart', () => {
        const f = this.form; f.name = $('#mName').value.trim(); f.outlet = $('#mOutlet').value.trim(); f.city = $('#mCity').value.trim(); f.moderator = $('#mMod').value.trim();
        if (!f.name || !f.outlet || !f.city || !f.moderator) { $('#mErr').textContent = 'Lengkapi nama peserta, nama toko, kota, dan moderator.'; return; }
        localStorage.setItem('ut_mod_name', f.moderator);
        if (f.rec && !f.consent) { $('#mErr').textContent = 'Centang persetujuan peserta untuk merekam suara, atau pilih Nonaktif.'; return; }
        // on the hosted site, a session without the Sheet link stays on this phone only: warn once
        const b0 = $('#mStart');
        if (ST.mode() === 'local' && !b0.dataset.sure && localStorage.getItem('ut_allow_local') !== '1') {
          b0.dataset.sure = '1'; b0.textContent = 'Tetap mulai tanpa Google Sheet';
          $('#mErr').textContent = 'Ponsel ini belum terhubung ke Google Sheet, jadi data sesi hanya tersimpan di ponsel ini. Tempel URL Apps Script di kotak Penyimpanan data, lalu ketuk Simpan & tes koneksi.';
          return;
        }
        this.showGuide();
      });
      const recSeg = $('#mRec'); if (recSeg) recSeg.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.form.rec = b.dataset.v === '1'; localStorage.setItem('ut_rec_on', this.form.rec ? '1' : '0'); recSeg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('#mRecBox').style.display = this.form.rec ? '' : 'none'; };
      on('mConsent', () => { this.form.consent = !this.form.consent; $('#mConsent').classList.toggle('on', this.form.consent); });
      on('mEndCancel', () => { const b = $('#mEnd'); delete b.dataset.sure; b.textContent = 'Akhiri sesi'; $('#mEndBox').style.display = 'none'; });
      on('mConsent2', () => { $('#mConsent2').classList.toggle('on'); });
      on('mMicTest', () => this.micTest($('#mMicTest')));
      on('mRecToggle', () => {
        const a = SESSION.audio = SESSION.audio || { on: false };
        if (a.on) { a.on = false; remoteDirty = true; saveSession(); log({ type: 'audio', what: 'turned_off' }); recFinish().then(() => this.refreshRec()); this.refreshRec(); return; }
        if (!a.consent && !($('#mConsent2') && $('#mConsent2').classList.contains('on'))) { const c = $('#mRecCons'); c.style.display = ''; c.querySelector('.ck').classList.add('need'); return; }
        a.consent = true; a.on = true; a.format = REC.format().label; delete a.lastError; remoteDirty = true; saveSession();
        REC.start(SESSION.sid).then(() => this.refreshRec()).catch(e => { a.lastError = e.message; this.refreshRec(); });
      });
      on('mPick', () => this.openPicker());
      on('mNew', () => {
        const b = $('#mNew'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ketuk lagi untuk menjeda sesi ini'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Mulai sesi peserta baru'; } }, 4000); return; }
        clearTimeout(UT.dseT); const pb = $('.push'); if (pb) pb.remove();
        log({ type: 'ut', what: 'paused_for_new' }); saveSession(); remoteDirty = true; commit(); recFinish();
        localStorage.removeItem(SKEY);
        SESSION = null; UT.idx = 0; UT.results = {}; UT.tipSeen = false; UT.mode = 'idle'; UT.task = null; ut.innerHTML = '';
        this.resetForm(); this.draw();
      });
      on('mEnd', () => {
        const b = $('#mEnd');
        // first tap: ask why the session stops (e.g. the participant has to serve a customer)
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Akhiri sesi sekarang'; const nb = $('#mEndBox'); nb.style.display = ''; $('#mEndNote').focus(); return; }
        const note = ($('#mEndNote') && $('#mEndNote').value.trim()) || '';
        if (UT.mode === 'run') log({ type: 'task_abandon', tid: UT.task.id, by: 'moderator', note });
        log({ type: 'ut', what: 'session_end', note });
        SESSION.status = SESSION.status === 'done' ? 'done' : 'ended'; SESSION.endedAt = Date.now(); if (note) SESSION.endNote = note;
        ST.enqueue({ session: SESSION }); commit(); localStorage.removeItem(SKEY); recFinish();
        SESSION = null; UT.idx = 0; UT.results = {}; UT.tipSeen = false; UT.mode = 'idle'; ut.innerHTML = '';
        this.resetForm(); this.draw();
      });
    }
  };
  // long-press top-left corner to open the moderator panel
  (function () {
    const hot = $('#sbhot'); let tm;
    const startP = e => { e.preventDefault(); tm = setTimeout(() => MOD.open(), 1000); };
    const endP = () => clearTimeout(tm);
    hot.addEventListener('pointerdown', startP); hot.addEventListener('pointerup', endP); hot.addEventListener('pointerleave', endP); hot.addEventListener('pointercancel', endP);
    hot.addEventListener('contextmenu', e => e.preventDefault());   // Android long-press menu would cancel the press
  })();

  function newSid() { return 'S' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function startSession(f, sid) {
    sid = sid || newSid();
    SESSION = { sid, name: f.name, outlet: f.outlet, role: f.role, city: f.city, moderator: f.moderator, startedAt: Date.now(), status: 'active', ver: C.version,
      audio: f.rec ? { on: true, consent: true, format: recOk() ? REC.format().label : '' } : { on: false },
      device: { w: Math.round(window.innerWidth), h: Math.round(window.innerHeight), vh: VH, ua: navigator.userAgent.slice(0, 160) } };
    seq = 0; UT.idx = 0; UT.results = {}; UT.tipSeen = false;
    ST.enqueue({ session: SESSION }); ST.flush().then(MOD.refreshSync);
    if (recOk() && SESSION.audio.on) { const st = REC.state(); if (st.sid === sid && st.recording) log({ type: 'audio', what: 'start', part: st.part, t0: st.since, format: SESSION.audio.format }); }
    saveSession(); MOD.close(); UT.brief();
  }

  // ------------------------------------------------------------------ status bar clock
  function clock() { const d = new Date(); const el = $('#sbTime'); if (el) el.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

  // ------------------------------------------------------------------ RENDER MODE (used by the dashboard for heatmaps & replay)
  function renderMode() {
    document.body.classList.add('render'); device.classList.add('render');
    device.style.position = 'relative'; device.style.transform = 'none'; device.style.borderRadius = '0'; device.style.boxShadow = 'none';
    window.UTRENDER = {
      show(spec) {
        // spec: {screen, p, base, bp, st, vh, full}
        S = Object.assign(freshUi(), spec.st || {}); S.history = spec.history || S.history || [];
        if (!S.notifs) S.notifs = [];
        if (spec.screen === 'notif_detail' && spec.p && spec.p.nid && !S.notifs.find(n => n.id === spec.p.nid)) S.notifs.push({ id: spec.p.nid, amt: 0, pay: 0, recv: 0, billAfter: S.bill, ts: Date.now() });
        const nav = [];
        if (spec.base) nav.push({ id: spec.base, p: spec.bp || {} });
        nav.push({ id: spec.screen, p: spec.p || {} });
        const overlay = isOverlay(spec.screen);
        device.style.height = (spec.vh || 800) + 'px';
        renderLayers(nav, { noScroll: true });
        let H = spec.vh || 800, topH = 0;
        const pg = layersEl.querySelector('.layer.page');
        if (pg && !overlay) {
          // expand so the full scrolling content is visible
          const sc = pg.querySelector('.scroll'); const stk = pg.querySelector('.sticky');
          topH = sc ? sc.offsetTop : 0;
          const contentH = sc ? sc.scrollHeight : 0; const stH = stk ? stk.offsetHeight : 0;
          H = Math.max(spec.vh || 800, topH + contentH + stH);
          device.style.height = H + 'px';
        }
        return { H, topH, vh: spec.vh || 800, overlay };
      }
    };
    clock();
    window.parent && window.parent.postMessage({ utRenderReady: true }, '*');
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    layout(); clock(); setInterval(clock, 15000);
    if (RENDER) return renderMode();
    // config overrides from the dashboard (task text, questions, expected paths)
    ST.getConfig().then(c => { CFGM = C.merged(c); });
    const saved = loadSession();
    if (saved && saved.s && saved.s.status === 'active') {
      resumeFrom(saved, false);
    } else {
      setState(C.TASKS[0].start); NAV = [{ id: 'home', p: {}, k: ++kSeq }]; renderLayers(NAV);
      MOD.open();
    }
    ST.ready().then(() => { if (mod.classList.contains('on')) MOD.draw(); ST.flush().then(MOD.refreshSync); if (recOk() && !(SESSION && SESSION.audio && SESSION.audio.on)) setTimeout(() => REC.uploadPending(), 3000); });
  }
  window.__ut = { state: () => S, nav: () => NAV.map(n => n.id) };
  window.__utbuf = () => buf; window.__utcommit = () => commit(); window.__utLastScroll = () => lastScroll;
  boot();
})();
