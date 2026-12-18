/* Usability-test dashboard for the Saldo Darurat prototype */
(function () {
  'use strict';
  const C = window.UTCONFIG, ST = window.UTSTORE, A = window.UTA;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (v, d) => v == null ? '–' : (v * 100).toFixed(d || 0) + '%';
  const num = (v, d) => v == null ? '–' : Number(v).toFixed(d == null ? 1 : d).replace('.', ',');
  const dur = ms => { if (ms == null) return '–'; const s = Math.round(ms / 1000); return s >= 60 ? Math.floor(s / 60) + ' mnt ' + String(s % 60).padStart(2, '0') + ' dtk' : s + ' dtk'; };
  const dmy = ts => { if (!ts) return '–'; const d = new Date(ts); return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); };
  const scrName = id => id === 'push' ? 'Notifikasi push' : C.screenName(id);
  const PROTO = '../index.html?render=1';

  let RAW = { sessions: [], events: [], config: {} }, CFG = {}, D = null, LAST = 0;
  const view = { name: 'overview', task: C.TASKS[0].id, screen: null, screenTask: '', hmMode: 'heat', hmMis: false, rpSid: null, rpTid: null, fbSc: C.TASKS[0].scenario, fbTag: '', tab: '' };

  // ------------------------------------------------------------------ tooltip
  const tip = document.createElement('div'); tip.className = 'tip'; tip.style.display = 'none'; document.body.appendChild(tip);
  document.addEventListener('mousemove', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.style.display = 'none'; return; }
    tip.innerHTML = t.getAttribute('data-tip'); tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(window.innerWidth - w - 10, e.clientX + 14) + 'px'; tip.style.top = Math.max(10, e.clientY - h - 10) + 'px';
  });

  // ------------------------------------------------------------------ data
  async function load() {
    try {
      RAW = demoView ? await (await fetch('demo-data.json')).json() : await ST.fetchAll();
    } catch (e) { RAW = { sessions: [], events: [], config: {} }; toast('Gagal memuat data: ' + e.message, true); }
    CFG = RAW.config || {}; LAST = Date.now();
    rebuild();
  }
  function rebuild() { D = A.build(RAW, CFG); render(); }
  async function saveCfg(key, value) {
    CFG[key] = value;
    try { await ST.saveConfig(key, value); } catch (e) { toast('Gagal menyimpan ke Google Sheet: ' + e.message, true); }
  }
  function toast(msg, bad) {
    const d = document.createElement('div'); d.className = 'tip'; d.style.cssText = `left:50%;bottom:24px;top:auto;transform:translateX(-50%);background:${bad ? '#b42324' : '#1E1436'};font-size:13px;padding:10px 14px`;
    d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 3200);
  }
  function ask(msg, okLabel) {
    return new Promise(res => {
      const bg = document.createElement('div'); bg.className = 'modal-bg';
      bg.innerHTML = `<div class="modal" style="max-width:420px"><h3>${esc(msg)}</h3><div class="row" style="margin-top:18px"><span class="spacer"></span><button class="btn" data-a="0">Batal</button><button class="btn pri" data-a="1">${esc(okLabel || 'Ya')}</button></div></div>`;
      bg.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; bg.remove(); res(b.dataset.a === '1'); };
      document.body.appendChild(bg);
    });
  }
  let demoView = false;
  const isDemo = () => demoView || (localStorage.getItem('ut_demo') === '1' && ST.isLocal());

  // ------------------------------------------------------------------ shell
  const ICON = {
    overview: '<path d="M4 13h6V4H4zM14 20h6V11h-6zM4 20h6v-4H4zM14 7h6V4h-6z"/>',
    participants: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.6c1.6.8 2.6 2.6 3 5.4"/>',
    tasks: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    screens: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><circle cx="12" cy="10" r="2.5"/><path d="M12 14.5v2"/>',
    replay: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>',
    feedback: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    findings: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
    report: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4M7 12l3-3 2 2 4-4"/>',
    editor: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'
  };
  const NAV = [
    ['grp', 'Analisis'], ['overview', 'Ringkasan'], ['tasks', 'Tugas & Alur'], ['screens', 'Layar & Heatmap'], ['replay', 'Replay Sesi'], ['feedback', 'Masukan & Kutipan'], ['findings', 'Temuan'],
    ['grp', 'Riset'], ['participants', 'Peserta'], ['report', 'Laporan'], ['editor', 'Atur Tugas & Pertanyaan'], ['settings', 'Pengaturan Data']
  ];
  const TITLES = { overview: 'Ringkasan', participants: 'Peserta', tasks: 'Tugas & Alur', screens: 'Layar & Heatmap', replay: 'Replay Sesi', feedback: 'Masukan & Kutipan', findings: 'Temuan', report: 'Laporan', editor: 'Atur Tugas & Pertanyaan', settings: 'Pengaturan Data' };
  function shell() {
    $('#nav').innerHTML = NAV.map(([k, l]) => k === 'grp' ? `<div class="grp">${l}</div>` : `<button data-nav="${k}" class="${view.name === k ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>${l}</button>`).join('');
    $('#title').textContent = TITLES[view.name];
    const inc = D ? D.participants.filter(p => p.included).length : 0;
    $('#meta').innerHTML = `${isDemo() ? '<span class="pill demo">Data contoh</span>' : ''}<span class="pill">Sumber: ${demoView ? 'data contoh' : ST.modeLabel()}</span>${LAST ? `<span class="pill">Diperbarui ${new Date(LAST).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>` : ''}<span class="pill">${inc} dari ${D ? D.participants.length : 0} peserta disertakan</span>`;
  }
  document.addEventListener('click', e => {
    const n = e.target.closest('[data-nav]'); if (n) { go(n.getAttribute('data-nav')); }
  });
  function go(name, opts) { view.name = name; Object.assign(view, opts || {}); location.hash = name; render(); $('main').scrollTop = 0; }
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== view.name && TITLES[h]) { view.name = h; render(); } });

  function render() {
    shell();
    const el = $('#view');
    if (!D) { el.innerHTML = '<div class="empty">Memuat…</div>'; return; }
    if (!D.participants.length && !['settings', 'editor'].includes(view.name)) { el.innerHTML = emptyState(); bindEmpty(); return; }
    VIEWS[view.name](el);
  }
  function emptyState() {
    return `<div class="card" style="max-width:640px;margin:40px auto;text-align:center;padding:36px">
      <h3 style="font-size:18px">Belum ada sesi</h3>
      <p class="muted">Data akan muncul di sini setelah moderator menjalankan sesi di prototipe.${ST.mode() === 'db' ? ' Prototipe dan dashboard ini memakai database bersama: sesi yang dijalankan di perangkat lain (masuk dengan akun Claude) akan muncul di sini.' : ''}${ST.isLocal() ? ' Saat ini dashboard membaca data dari browser ini saja. Hubungkan Google Sheet di <a href="#settings">Pengaturan Data</a> untuk mengumpulkan data dari semua ponsel.' : ''}</p>
      ${ST.isLocal() ? '<button class="btn pri" id="loadDemo">Muat data contoh untuk mencoba dashboard</button>' : '<button class="btn" id="viewDemo">Lihat data contoh (tidak disimpan)</button>'}</div>`;
  }
  function bindEmpty() { const b = $('#loadDemo'); if (b) b.onclick = loadDemo; const v = $('#viewDemo'); if (v) v.onclick = async () => { demoView = true; await load(); }; }
  async function loadDemo() {
    const r = await fetch('demo-data.json'); const db = await r.json();
    ST.localReplace(db); localStorage.setItem('ut_demo', '1'); await load(); toast('Data contoh dimuat (12 peserta simulasi).');
  }

  // ------------------------------------------------------------------ small chart helpers (SVG)
  // "Berhasil" (mandiri) = direct + indirect. "Dibantu" = finished with the moderator's help (ticked on "Tugas selesai",
  // or after "Menyerah"). "Menyerah" here = gave up and did not finish even with help.
  const OUT = [['direct', 'Berhasil langsung', 'var(--good)', '✓'], ['indirect', 'Berhasil, tidak langsung', 'var(--warn)', '~'], ['assisted', 'Berhasil dengan bantuan', 'var(--s1)', '✓'],
    ['gaveup', 'Menyerah, tidak selesai', 'var(--crit)', '✕'], ['skip', 'Dilewati', 'var(--grey-mark)', '–'], ['abandon', 'Tidak selesai', 'var(--serious)', '!']];
  function outcomeLegend(rows) {
    const used = rows ? OUT.filter(o => o[0] === 'direct' || o[0] === 'indirect' || rows.some(r => r.counts[o[0]])) : OUT;
    return `<div class="legend">${used.map(o => `<span><i style="background:${o[2]}"></i>${o[1]}</span>`).join('')}</div>`;
  }
  // chips for one attempt: help, giving up, restarts
  function attemptChips(a) {
    return (a.gaveUp ? '<span class="chip crit">menyerah</span> ' : '') + (a.assisted ? '<span class="chip blue">dibantu</span> ' : '')
      + (a.restarts ? `<span class="chip">diulang ${a.restarts}×</span> ` : '')
      + (a.misses && a.misses.length ? `<span class="chip warn" data-tip="${esc(a.misses.map(m => m.got || '').filter(Boolean).join(' · '))}">hasil belum sesuai ${a.misses.length}×</span> ` : '');
  }
  function stackRows(rows) {
    // rows: [{label, sub, counts:{direct,...}, n, onclick}]
    const W = 100;
    return `<div>${rows.map(r => {
      let x = 0;
      const segs = OUT.map(o => { const v = r.counts[o[0]] || 0; if (!v || !r.n) return ''; const w = v / r.n * W; const s = `<div data-tip="<b>${esc(r.label)}</b><br>${o[1]}: ${v} dari ${r.n} (${pct(v / r.n)})" style="position:absolute;left:calc(${x}% + 1px);width:calc(${w}% - 2px);top:0;bottom:0;background:${o[2]};border-radius:4px"></div>`; x += w; return s; }).join('');
      return `<div class="row" style="flex-wrap:nowrap;gap:12px;margin:7px 0;${r.go ? 'cursor:pointer' : ''}" ${r.go ? `data-gotask="${r.go}"` : ''}>
        <div style="width:210px;flex:none;font-size:12.5px;line-height:1.25"><b>${esc(r.label)}</b><div class="muted small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.sub || '')}</div></div>
        <div style="position:relative;flex:1;height:22px;background:#F3F3F6;border-radius:5px">${segs}</div>
        <div style="width:56px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums">${r.n ? pct((r.counts.direct + r.counts.indirect) / r.n) : '–'}</div></div>`;
    }).join('')}</div>`;
  }
  function hbars(rows, opts) {
    opts = opts || {}; const max = opts.max || Math.max(1, ...rows.map(r => r.v || 0));
    return `<div>${rows.map(r => `<div class="row" style="flex-wrap:nowrap;gap:12px;margin:6px 0">
      <div style="width:${opts.lw || 170}px;flex:none;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(r.label)}">${esc(r.label)}</div>
      <div style="position:relative;flex:1;height:16px"><div data-tip="<b>${esc(r.label)}</b><br>${esc(r.tip || opts.fmt(r.v))}" style="position:absolute;left:0;top:0;bottom:0;width:${r.v == null ? 0 : Math.max(1.5, r.v / max * 100)}%;background:${r.color || opts.color || 'var(--seq-450)'};border-radius:0 4px 4px 0"></div></div>
      <div style="width:64px;text-align:right;font-variant-numeric:tabular-nums;font-size:12.5px">${opts.fmt(r.v)}</div></div>`).join('')}</div>`;
  }
  function ratingDist(dist) {
    const n = dist.reduce((a, b) => a + b, 0); const max = Math.max(1, ...dist);
    return `<div style="display:flex;gap:6px;align-items:flex-end;height:70px">${dist.map((v, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px">
      <div class="small muted">${v}</div><div data-tip="Skor ${i + 1} (${C.RATING_LABELS[i]}): ${v} orang" style="width:100%;height:${v / max * 44 + 2}px;background:${i < 2 ? 'var(--crit)' : (i === 2 ? 'var(--grey-mark)' : 'var(--seq-450)')};border-radius:4px 4px 0 0"></div>
      <div class="small" style="font-weight:700">${i + 1}</div></div>`).join('')}</div><div class="row small muted" style="justify-content:space-between;margin-top:2px"><span>${C.RATING_LABELS[0]}</span><span>${n} jawaban</span><span>${C.RATING_LABELS[4]}</span></div>`;
  }
  function statusPill(g) { const ic = { good: '✓', warn: '!', bad: '✕', na: '–' }[g.k]; return `<span class="status ${g.k}"><i>${ic}</i>${g.label}</span>`; }
  function pathHtml(path, exp) {
    return `<div class="path">${path.map((s, i) => `${i ? '<span class="a">›</span>' : ''}<span class="s ${exp ? (exp[i] === s ? 'ok' : 'off') : ''}">${esc(scrName(s))}</span>`).join('')}</div>`;
  }
  function taskColor(st) { const g = A.grade(st); return { good: 'var(--good)', warn: 'var(--warn)', bad: 'var(--crit)', na: 'var(--grey-mark)' }[g.k]; }
  function taskPicker(cur, attr) {
    return `<div class="taskpick">${D.M.tasks.map(t => { const st = A.taskStats(D, t.id); return `<button class="${cur === t.id ? 'on' : ''}" ${attr}="${t.id}" data-tip="${esc(t.title)}"><i style="background:${taskColor(st)}"></i>${t.id}</button>`; }).join('')}</div>`;
  }

  // ------------------------------------------------------------------ VIEWS
  const VIEWS = {};

  VIEWS.overview = el => {
    const o = A.overview(D);
    const stats = D.M.tasks.map(t => Object.assign({ t }, A.taskStats(D, t.id)));
    const scs = Object.keys(C.SCENARIOS).map(sc => A.scenarioStats(D, sc));
    el.innerHTML = `
      <div class="grid g6">
        ${statBox('Peserta', o.participants, `${o.finished} menyelesaikan semua tugas`)}
        ${statBox('Berhasil mandiri', pct(o.success), `${pct(o.successAll)} termasuk dibantu · ${pct(o.direct)} langsung`)}
        ${statBox('Skor kemudahan', num(o.rating), 'rata-rata skala 1–5')}
        ${statBox('Salah ketuk', pct(o.misRate, 1), 'dari semua ketukan saat tugas')}
        ${statBox('Durasi sesi', dur(o.medSession), 'median sesi selesai')}
        ${statBox('Percobaan tugas', o.attempts, `${D.M.tasks.length} tugas per peserta`)}
      </div>
      <div class="sec-title"><div><h2>Kartu skor tugas</h2><p>Status dihitung dari keberhasilan, skor kemudahan, dan salah ketuk. Klik baris untuk melihat detail tugas.</p></div></div>
      <div class="card" style="padding:6px 8px">${scorecard(stats)}</div>
      <div class="sec-title"><div><h2>Keberhasilan per tugas</h2><p>Urutan sesuai urutan tes. "Tidak langsung" artinya berhasil tapi lewat layar di luar alur yang diharapkan.</p></div></div>
      <div class="card">${outcomeLegend(stats.map(x => ({ counts: x })))}${stackRows(stats.map(s => ({ label: s.t.id + ' · ' + s.t.title, sub: C.SCENARIOS[s.t.scenario].stage, counts: s, n: s.n, go: s.t.id })))}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Skor kemudahan per skenario</h3><p class="sub">Rata-rata jawaban "${esc(C.RATING_QUESTION)}" (1–5)</p>
          ${hbars(scs.map(s => ({ label: s.sc + ' · ' + C.SCENARIOS[s.sc].title, v: s.rating, tip: `${num(s.rating)} dari ${s.fb.length} jawaban`, color: s.rating != null && s.rating < 3 ? 'var(--crit)' : 'var(--seq-450)' })), { max: 5, lw: 250, fmt: v => num(v) })}</div>
        <div class="card"><h3>Waktu penyelesaian per tugas</h3><p class="sub">Median, hanya percobaan yang berhasil</p>
          ${hbars(stats.map(s => ({ label: s.t.id + ' · ' + s.t.title, v: s.medDur })), { lw: 250, fmt: dur })}</div>
      </div>
      <div class="grid g3" style="margin-top:16px">
        <div class="card"><h3>Peran</h3>${breakdown(o.roles)}</div>
        <div class="card"><h3>Kota</h3>${breakdown(o.cities)}</div>
        <div class="card"><h3>Moderator</h3>${breakdown(o.moderators)}</div>
      </div>`;
    $$('[data-gotask]', el).forEach(r => r.onclick = () => go('tasks', { task: r.getAttribute('data-gotask') }));
  };
  function statBox(l, v, h) { return `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div><div class="h">${h || ''}</div></div>`; }
  function breakdown(list) { return list.length ? hbars(list.map(([k, v]) => ({ label: k, v })), { lw: 120, fmt: v => String(v), color: 'var(--s7)' }) : '<div class="muted small">–</div>'; }
  function scorecard(stats) {
    return `<table class="t"><thead><tr><th>Tugas</th><th>Status</th><th class="n">n</th><th class="n">Berhasil mandiri</th><th class="n">Langsung</th><th class="n" data-tip="Berhasil dengan bantuan moderator">Dibantu</th><th class="n" data-tip="Jumlah percobaan yang diulang">Diulang</th><th class="n">Median waktu</th><th class="n">Salah ketuk</th><th class="n">Skor kemudahan</th></tr></thead><tbody>
      ${stats.map(s => `<tr class="click" data-gotask="${s.t.id}"><td><b>${s.t.id}</b> <span class="muted">${esc(s.t.title)}</span></td><td>${statusPill(A.grade(s))}</td><td class="n">${s.n}</td><td class="n">${pct(s.success)}</td><td class="n">${pct(s.directRate)}</td><td class="n">${s.assisted || '–'}</td><td class="n">${s.restarted || '–'}</td><td class="n">${dur(s.medDur)}</td><td class="n">${pct(s.misRate, 1)}</td><td class="n">${s.t.feedback ? num(s.rating) : '<span class="muted" data-tip="Skor diberikan setelah langkah terakhir skenario ini">↓</span>'}</td></tr>`).join('')}
    </tbody></table>`;
  }

  // ---------- participants
  VIEWS.participants = el => {
    const ps = D.participants;
    el.innerHTML = `<div class="card" style="padding:6px 8px"><table class="t"><thead><tr><th>Sertakan</th><th>Peserta</th><th>Outlet</th><th>Peran</th><th>Kota</th><th>Moderator</th><th>Mulai</th><th class="n">Durasi</th><th class="n">Berhasil</th><th class="n">Salah ketuk</th><th class="n">Skor</th><th>Status</th><th></th></tr></thead><tbody>
      ${ps.map(p => { const taps = p.attempts.reduce((s, a) => s + a.taps.length, 0), mis = p.attempts.reduce((s, a) => s + a.mis, 0);
        return `<tr class="${p.included ? '' : 'off'}"><td><input type="checkbox" data-inc="${p.sid}" ${p.included ? 'checked' : ''} style="opacity:1"></td><td><b>${esc(p.label)}</b></td><td>${esc(p.outlet)}</td><td>${esc(p.role)}</td><td>${esc(p.city)}</td><td>${esc(p.moderator)}</td><td class="small">${dmy(p.startedAt)}</td><td class="n">${dur(p.dur)}</td><td class="n">${p.done}/${p.total}</td><td class="n">${pct(taps ? mis / taps : null, 1)}</td><td class="n">${num(p.rating)}</td>
        <td>${p.status === 'done' ? '<span class="status good"><i>✓</i>Selesai</span>' : (p.status === 'active' ? `<span class="status warn" data-tip="${p.progress ? 'Terakhir aktif ' + esc(dmy(p.progress.last)) + (p.progress.screen ? ' di layar ' + esc(scrName(p.progress.screen)) : '') : ''}"><i>…</i>Berjalan${p.progress && p.progress.cur ? ' · ' + esc(p.progress.cur) : ''}</span>` : `<span class="status na" ${p.endNote ? `data-tip="${esc(p.endNote)}"` : ''}><i>–</i>Dihentikan${p.endNote ? ' 📝' : ''}</span>`)}</td>
        <td><button class="btn sm" data-pd="${p.sid}">Detail</button></td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="muted small" style="margin-top:10px">Hilangkan centang untuk mengecualikan peserta (misalnya sesi uji coba) dari semua angka, heatmap, dan laporan. Pilihan ini tersimpan untuk semua orang yang membuka dashboard.</p>
      <div id="pdetail"></div>`;
    $$('[data-inc]', el).forEach(cb => cb.onchange = () => setIncluded(cb.getAttribute('data-inc'), cb.checked));
    $$('[data-pd]', el).forEach(b => b.onclick = () => participantDetail(b.getAttribute('data-pd')));
  };
  async function setIncluded(sid, on) {
    const ex = new Set(CFG.excluded || []); if (on) ex.delete(sid); else ex.add(sid);
    await saveCfg('excluded', Array.from(ex)); rebuild();
  }
  function participantDetail(sid) {
    const p = D.P[sid]; const box = $('#pdetail');
    const fbs = D.feedback.filter(f => f.sid === sid);
    box.innerHTML = `${p.included ? '' : '<div class="note warn" style="margin-bottom:10px">Peserta ini tidak disertakan dalam analisis dan laporan.</div>'}<div class="sec-title"><div><h2>${esc(p.label)} · ${esc(p.outlet)}</h2><p>${esc(p.role)} · ${esc(p.city)} · moderator ${esc(p.moderator)} · ${esc((p.device && p.device.w) ? p.device.w + '×' + p.device.h + ' px' : '')}</p></div></div>
      ${p.endNote ? `<div class="card" style="margin-bottom:12px;border-left:3px solid var(--serious)"><b>Sesi dihentikan moderator</b><div class="small" style="margin-top:4px">${esc(p.endNote)}</div></div>` : ''}
      <div class="card" style="padding:6px 8px"><table class="t"><thead><tr><th>Tugas</th><th>Hasil</th><th class="n">Waktu</th><th class="n">Salah ketuk</th><th>Alur</th><th></th></tr></thead><tbody>
      ${D.M.tasks.map(t => { const a = p.attempts.find(x => x.tid === t.id); if (!a) return `<tr><td><b>${t.id}</b></td><td class="muted">Belum dicoba</td><td></td><td></td><td></td><td></td></tr>`;
        const o = OUT.find(x => x[0] === a.result);
        return `<tr><td><b>${t.id}</b> <span class="muted small">${esc(t.title)}</span></td><td><span class="status ${a.result === 'direct' ? 'good' : a.result === 'indirect' ? 'warn' : a.result === 'assisted' ? 'blue' : 'bad'}"><i>${o[3]}</i>${o[1]}</span> ${attemptChips(a)}${a.resumed ? ' <span class="chip" data-tip="Sesi tertutup lalu dilanjutkan di tengah tugas ini. Waktu jeda tidak dihitung.">dilanjutkan</span>' : ''}</td><td class="n">${dur(a.dur)}${a.restarts ? `<div class="small muted" data-tip="Waktu sejak terakhir diulang">terakhir ${dur(a.lastDur)}</div>` : ''}</td><td class="n">${a.mis}</td><td>${pathHtml(a.path, t.expected)}</td><td><button class="btn sm" data-rp="${sid}|${t.id}">Replay</button></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="sec-title"><h2>Jawaban</h2></div>
      ${fbs.map(f => `<div class="ans"><div class="who"><span class="rating-pill">${f.rating || '–'}</span><b>${f.scenario}</b> ${esc(C.SCENARIOS[f.scenario] ? C.SCENARIOS[f.scenario].title : '')}</div>${f.answers.map(a => `<div class="q">${esc(a.q)}</div><div class="a ${a.a ? '' : 'empty'}">${a.a ? esc(a.a) + (a.type === 'rating' ? ' / 5' : '') : 'Tidak dijawab'}</div>`).join('')}</div>`).join('') || '<div class="muted">Belum ada jawaban.</div>'}`;
    $$('[data-rp]', box).forEach(b => b.onclick = () => { const [s, t] = b.getAttribute('data-rp').split('|'); go('replay', { rpSid: s, rpTid: t }); });
    box.scrollIntoView({ behavior: 'smooth' });
  }

  // ---------- tasks
  VIEWS.tasks = el => {
    if (!D.taskById[view.task]) view.task = C.TASKS[0].id;
    const tid = view.task; const t = D.taskById[tid]; const st = A.taskStats(D, tid);
    const scr = A.screenStats(D, tid);
    const paths = A.topPaths(D, tid, 8);
    el.innerHTML = `${taskPicker(tid, 'data-tk')}
      <div class="card" style="margin-bottom:16px"><div class="row"><div style="flex:1;min-width:300px"><div class="muted small">${t.scenario} · ${C.SCENARIOS[t.scenario].stage}${t.steps ? ` · langkah ${t.step} dari ${t.steps}` : ''}</div><h3 style="font-size:18px;margin:2px 0 6px">${t.id} · ${esc(t.title)}</h3><div class="small" style="color:var(--tx-2);max-width:760px">${esc(t.text)}</div></div>${statusPill(A.grade(st))}</div>
        <div class="row small" style="margin-top:10px"><span class="muted">Alur yang diharapkan:</span>${pathHtml(t.expected, t.expected)}</div></div>
      <div class="grid g7">${statBox('Percobaan', st.n)}${statBox('Berhasil mandiri', pct(st.success), `${st.direct + st.indirect} dari ${st.n} · ${pct(st.successAll)} termasuk dibantu`)}${statBox('Berhasil langsung', pct(st.directRate))}${statBox('Menyerah · diulang', `${st.gaveUpN} · ${st.restarted}`, `${st.assisted} selesai dibantu · ${st.restarts}× ulang${t.goal ? ` · ${st.missed} hasil belum sesuai` : ''}`)}${statBox('Median waktu', dur(st.medDur), 'percobaan berhasil')}${statBox('Salah ketuk', pct(st.misRate, 1), `${st.mis} dari ${st.taps} ketukan`)}${statBox('Skor kemudahan', t.feedback ? num(st.rating) : '–', t.feedback ? `${st.nRating} jawaban` : 'dinilai di langkah terakhir')}</div>
      <div class="sec-title"><div><h2>Alur yang diharapkan vs. alur yang terjadi</h2><p>Setiap kolom adalah langkah ke-n. Ungu = sesuai alur, oranye = keluar alur. Tebal garis = jumlah peserta.</p></div></div>
      <div class="card flow">${flowChart(A.flows(D, tid, 8), t.expected)}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Jalur yang paling sering diambil</h3><p class="sub">Urutan layar per peserta</p>
          <table class="t"><thead><tr><th>Jalur</th><th class="n">Peserta</th><th class="n">Berhasil</th><th class="n">Median</th></tr></thead><tbody>
          ${paths.map(p => `<tr><td>${pathHtml(p.path, t.expected)}</td><td class="n">${p.n}</td><td class="n">${p.ok}/${p.n}</td><td class="n">${dur(p.med)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Belum ada data</td></tr>'}</tbody></table></div>
        <div class="card"><h3>Per layar dalam tugas ini</h3><p class="sub">"Lanjut sesuai alur" = bagian peserta yang dari layar ini langsung ke layar berikutnya yang diharapkan. Klik layar untuk heatmap.</p>
          <table class="t"><thead><tr><th>Layar</th><th class="n">Kunjungan</th><th class="n">Lanjut sesuai alur</th><th class="n">Salah ketuk</th><th class="n">Berhenti di sini</th><th class="n">Rata-rata waktu</th></tr></thead><tbody>
          ${Object.values(scr).sort((a, b) => orderOf(t, a.id) - orderOf(t, b.id)).map(s => `<tr class="click" data-hm="${s.id}"><td>${esc(scrName(s.id))}</td><td class="n">${s.visits}</td><td class="n">${s.onPath == null ? '–' : pct(s.onPath)}</td><td class="n">${pct(s.misRate, 0)} <span class="bar-mini"><i style="width:${Math.min(100, s.misRate * 100)}%"></i></span></td><td class="n">${s.drop || '–'}</td><td class="n">${dur(s.avgTime)}</td></tr>`).join('')}</tbody></table></div>
      </div>
      <div class="sec-title"><div><h2>Percobaan per peserta</h2></div></div>
      <div class="card" style="padding:6px 8px"><table class="t"><thead><tr><th>Peserta</th><th>Hasil</th><th class="n">Waktu</th><th class="n">Salah ketuk</th><th>Alur</th><th></th></tr></thead><tbody>
        ${A.incAttempts(D, a => a.tid === tid).map(a => { const o = OUT.find(x => x[0] === a.result); return `<tr><td><b>${esc(a.p.label)}</b> <span class="muted small">${esc(a.p.outlet)}</span></td><td><span class="status ${a.result === 'direct' ? 'good' : a.result === 'indirect' ? 'warn' : a.result === 'assisted' ? 'blue' : 'bad'}"><i>${o[3]}</i>${o[1]}</span> ${attemptChips(a)}${a.resumed ? ' <span class="chip" data-tip="Sesi tertutup lalu dilanjutkan di tengah tugas ini. Waktu jeda tidak dihitung.">dilanjutkan</span>' : ''}</td><td class="n">${dur(a.dur)}${a.restarts ? `<div class="small muted" data-tip="Waktu sejak terakhir diulang">terakhir ${dur(a.lastDur)}</div>` : ''}</td><td class="n">${a.mis}</td><td>${pathHtml(a.path, t.expected)}</td><td><button class="btn sm" data-rp="${a.sid}|${a.tid}">Replay</button></td></tr>`; }).join('')}
      </tbody></table></div>`;
    $$('[data-tk]', el).forEach(b => b.onclick = () => { view.task = b.getAttribute('data-tk'); render(); });
    $$('[data-hm]', el).forEach(r => r.onclick = () => go('screens', { screen: r.getAttribute('data-hm'), screenTask: tid }));
    $$('[data-rp]', el).forEach(b => b.onclick = () => { const [s, x] = b.getAttribute('data-rp').split('|'); go('replay', { rpSid: s, rpTid: x }); });
  };
  function orderOf(t, id) { const i = t.expected.indexOf(id); return i < 0 ? 100 : i; }
  function flowChart(F, expected) {
    if (!F.n) return '<div class="empty">Belum ada percobaan untuk tugas ini.</div>';
    const cols = {};
    Object.entries(F.nodes).forEach(([k, v]) => { const i = +k.split('|')[0]; (cols[i] = cols[i] || []).push({ k, s: k.slice(k.indexOf('|') + 1), v }); });
    const nCols = Object.keys(cols).length; const colW = 150; const W = Math.max(720, nCols * colW + 150); const unit = Math.min(22, 260 / F.n); const gap = 10;
    let H = 0; const pos = {};
    Object.keys(cols).forEach(i => {
      const list = cols[i].sort((a, b) => (a.s === expected[i] ? -1 : 0) - (b.s === expected[i] ? -1 : 0) || b.v - a.v);
      let y = 20; list.forEach(nd => { const h = Math.max(4, nd.v * unit); pos[nd.k] = { x: 20 + i * colW, y, h, v: nd.v, s: nd.s, i: +i, oin: 0, oout: 0 }; y += h + gap + 16; }); H = Math.max(H, y);
    });
    const colOf = nd => nd.s.startsWith('✓') ? 'var(--good)' : nd.s.startsWith('✕') ? 'var(--crit)' : (expected[nd.i] === nd.s ? 'var(--acc)' : 'var(--serious)');
    const links = Object.entries(F.links).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
      const [a, b] = k.split('>'); const A1 = pos[a], B1 = pos[b]; if (!A1 || !B1) return '';
      const h = v * unit; const y1 = A1.y + A1.oout + h / 2, y2 = B1.y + B1.oin + h / 2; A1.oout += h; B1.oin += h;
      const x1 = A1.x + 12, x2 = B1.x; const mx = (x1 + x2) / 2;
      const off = expected[B1.i] !== B1.s && !B1.s.startsWith('✓');
      return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${off ? '#F6B48F' : '#C7B5F0'}" stroke-opacity=".75" stroke-width="${Math.max(1.5, h)}" data-tip="${esc(scrName(A1.s))} → ${esc(scrName(B1.s))}<br><b>${v}</b> peserta"/>`;
    }).join('');
    const nodes = Object.values(pos).map(nd => `<rect x="${nd.x}" y="${nd.y}" width="12" height="${nd.h}" rx="3" fill="${colOf(nd)}" data-tip="Langkah ${nd.i + 1}: ${esc(nd.s.startsWith('✓') || nd.s.startsWith('✕') ? nd.s : scrName(nd.s))}<br><b>${nd.v}</b> peserta"/>
      <text x="${nd.x + 17}" y="${nd.y + Math.min(nd.h, 14) / 2 + 4}">${esc((nd.s.startsWith('✓') || nd.s.startsWith('✕') ? nd.s : scrName(nd.s)).slice(0, 20))} <tspan class="lab-n">${nd.v}</tspan></text>`).join('');
    const heads = Object.keys(cols).map(i => `<text x="${20 + i * colW}" y="12" class="lab-n">Langkah ${+i + 1}</text>`).join('');
    return `<div style="overflow-x:auto"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${heads}${links}${nodes}</svg></div>`;
  }

  // ---------- screens + heatmap
  VIEWS.screens = el => {
    const tid = view.screenTask || '';
    const ss = A.screenStats(D, tid || null);
    const list = C.SCREENS.map(s => ss[s.id]).filter(Boolean).sort((a, b) => b.misRate - a.misRate || b.visits - a.visits);
    if (!view.screen || !ss[view.screen]) view.screen = list.length ? list[0].id : null;
    const cur = ss[view.screen];
    const taps = view.screen ? A.tapsFor(D, view.screen, tid || null) : [];
    const hits = A.hitCounts(taps);
    el.innerHTML = `<div class="row" style="margin-bottom:14px"><span class="small muted">Filter tugas</span>
        <select class="inp" id="scTask"><option value="">Semua tugas</option>${D.M.tasks.map(t => `<option value="${t.id}" ${t.id === tid ? 'selected' : ''}>${t.id} · ${esc(t.title)}</option>`).join('')}</select>
        <span class="spacer"></span><div class="seg" id="hmMode"><button data-m="heat" class="${view.hmMode === 'heat' ? 'on' : ''}">Heatmap</button><button data-m="dots" class="${view.hmMode === 'dots' ? 'on' : ''}">Titik ketukan</button></div>
        <label class="small row" style="gap:6px"><input type="checkbox" id="hmMis" ${view.hmMis ? 'checked' : ''}>Hanya salah ketuk</label></div>
      <div class="grid" style="grid-template-columns:260px 340px minmax(0,1fr);align-items:start">
        <div class="card" style="padding:10px"><div class="small muted" style="padding:4px 6px 8px">Layar · diurutkan dari salah ketuk tertinggi</div><div class="scrlist">
          ${list.map(s => `<button data-sc="${s.id}" class="${s.id === view.screen ? 'on' : ''}"><span>${esc(scrName(s.id))}</span><span class="c">${pct(s.misRate)} salah · ${s.visits}×</span></button>`).join('') || '<div class="muted small">Belum ada data</div>'}</div></div>
        <div><div id="hm"></div><div class="legend" style="margin-top:10px">${view.hmMode === 'heat' ? '<span><i style="background:linear-gradient(90deg,#2eb85c,#f6d628,#ba1622);width:60px"></i>Sedikit → banyak ketukan</span><span><i style="background:#1E1436;border-radius:50%;box-shadow:0 0 0 2px #fff,0 0 0 3px #ccc"></i>Salah ketuk</span>' : '<span><i style="background:var(--acc);border-radius:50%"></i>Ketukan</span><span><i style="background:var(--crit);border-radius:50%"></i>Salah ketuk</span>'}</div></div>
        <div>${cur ? `<div class="grid g2" style="margin-bottom:14px">${statBox('Kunjungan', cur.visits)}${statBox('Ketukan', cur.taps)}${statBox('Salah ketuk', pct(cur.misRate, 1), cur.mis + ' ketukan')}${statBox('Rata-rata waktu', dur(cur.avgTime))}</div>
          <div class="card"><h3>Apa yang diketuk</h3><p class="sub">"Area kosong" = ketukan di bagian yang tidak bisa diketuk.</p>
          <table class="t"><thead><tr><th>Elemen</th><th class="n">Ketukan</th><th class="n">Salah</th></tr></thead><tbody>${hits.slice(0, 14).map(h => `<tr><td>${esc(h.hit)}</td><td class="n">${h.n}</td><td class="n">${h.mis ? `<b style="color:var(--crit-tx)">${h.mis}</b>` : '0'}</td></tr>`).join('')}</tbody></table></div>
          ${cur.drop ? `<div class="card" style="margin-top:14px"><h3>Berhenti di layar ini</h3><p class="sub">${cur.drop} percobaan berakhir (dilewati / dihentikan) saat peserta berada di layar ini.</p></div>` : ''}` : ''}</div>
      </div>`;
    $('#scTask').onchange = e => { view.screenTask = e.target.value; view.screen = null; render(); };
    $$('[data-sc]', el).forEach(b => b.onclick = () => { view.screen = b.getAttribute('data-sc'); render(); });
    $$('#hmMode button', el).forEach(b => b.onclick = () => { view.hmMode = b.dataset.m; render(); });
    $('#hmMis').onchange = e => { view.hmMis = e.target.checked; render(); };
    if (view.screen) heatmap($('#hm'), view.screen, tid || null, { mode: view.hmMode, misOnly: view.hmMis, width: 320 });
  };

  // render a screen in an iframe of the prototype, then overlay taps
  function frameFor(box, width) {
    const scale = width / 360;
    box.innerHTML = `<div class="phonewrap hm-scroll" style="width:${width + 12}px"><div style="position:relative;width:${width}px"><iframe src="${PROTO}" width="360" height="800" style="transform:scale(${scale})"></iframe><canvas></canvas><div class="loading">Memuat layar…</div></div></div>`;
    const ifr = box.querySelector('iframe'); const inner = ifr.parentElement;
    return new Promise(res => {
      ifr.onload = () => { const tryIt = () => { if (!ifr.contentWindow) return; if (ifr.contentWindow.UTRENDER) res({ ifr, inner, scale, canvas: box.querySelector('canvas'), loading: box.querySelector('.loading') }); else setTimeout(tryIt, 50); }; tryIt(); };
    });
  }
  function mapY(t, m) { if (t.zone === 's') return m.topH + t.y; if (t.zone === 'b') return m.H - t.y; if (t.zone === 'o') return m.vh - t.y; return t.y; }
  async function heatmap(box, screen, tid, opts) {
    const spec = A.screenSpecFor(D, screen, tid);
    if (!spec) { box.innerHTML = '<div class="empty">Belum ada data layar.</div>'; return; }
    const F = await frameFor(box, opts.width);
    if (!F.ifr.contentWindow || !F.ifr.contentWindow.UTRENDER) return;
    const m = F.ifr.contentWindow.UTRENDER.show({ screen: spec.screen, p: spec.p, base: spec.base, bp: spec.bp, st: spec.st, vh: 800 });
    await new Promise(r => setTimeout(r, 120));
    if (!F.ifr.contentWindow) return;
    const m2 = F.ifr.contentWindow.UTRENDER.show({ screen: spec.screen, p: spec.p, base: spec.base, bp: spec.bp, st: spec.st, vh: 800 }); // after images load
    const H = m2.H; F.ifr.style.height = H + 'px'; F.ifr.height = H;
    const w = opts.width, h = Math.round(H * F.scale);
    F.inner.style.height = h + 'px';
    const cv = F.canvas; const dpr = window.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    F.loading.remove();
    let taps = A.tapsFor(D, screen, tid); if (opts.misOnly) taps = taps.filter(t => t.mis);
    const pts = taps.map(t => ({ x: t.x * F.scale, y: mapY(t, m2) * F.scale, mis: t.mis }));
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    if (opts.mode === 'heat') drawHeat(ctx, pts, w, h, dpr);
    // misclick markers always visible as small rings
    pts.forEach(p => {
      if (opts.mode === 'dots' || p.mis) {
        ctx.beginPath(); ctx.arc(p.x, p.y, opts.mode === 'dots' ? 5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = p.mis ? (opts.mode === 'heat' ? 'rgba(30,20,54,.9)' : 'rgba(220,60,61,.75)') : 'rgba(91,43,181,.55)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      }
    });
  }
  function drawHeat(ctx, pts, w, h, dpr) {
    if (!pts.length) return;
    const off = document.createElement('canvas'); off.width = w; off.height = h; const o = off.getContext('2d');
    const r = 22;
    pts.forEach(p => { const g = o.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); o.fillStyle = g; o.fillRect(p.x - r, p.y - r, r * 2, r * 2); });
    const img = o.getImageData(0, 0, w, h); const d = img.data;
    let max = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > max) max = d[i];
    const stops = [[46, 184, 92], [140, 206, 62], [246, 214, 40], [247, 150, 32], [228, 68, 48], [186, 22, 34]];
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]; if (!a) continue; const tt = a / max; const f = tt * (stops.length - 1); const k = Math.min(stops.length - 2, Math.floor(f)); const fr = f - k;
      d[i] = stops[k][0] + (stops[k + 1][0] - stops[k][0]) * fr; d[i + 1] = stops[k][1] + (stops[k + 1][1] - stops[k][1]) * fr; d[i + 2] = stops[k][2] + (stops[k + 1][2] - stops[k][2]) * fr;
      d[i + 3] = Math.min(220, 60 + tt * 190);
    }
    o.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, w, h);
  }

  // ---------- replay
  VIEWS.replay = el => {
    // only participants included in the analysis, unless the moderator asks to see the others
    const withData = D.participants.filter(p => p.attempts.length);
    const nOff = withData.filter(p => !p.included).length;
    const ps = withData.filter(p => p.included || view.rpAll);
    if (!view.rpSid || !ps.find(x => x.sid === view.rpSid)) view.rpSid = ps.length ? ps[0].sid : null;
    const p = D.P[view.rpSid];
    const allTgl = nOff ? `<label class="small muted" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="rpAll" ${view.rpAll ? 'checked' : ''}> Tampilkan ${nOff} peserta yang tidak disertakan</label>` : '';
    if (!p) { el.innerHTML = `<div class="empty">${withData.length ? 'Tidak ada peserta yang disertakan.' : 'Belum ada sesi.'}<br><br>${allTgl}</div>`; const ra = $('#rpAll'); if (ra) ra.onchange = e => { view.rpAll = e.target.checked; render(); }; return; }
    if (!view.rpTid || !p.attempts.find(a => a.tid === view.rpTid)) view.rpTid = p.attempts.length ? p.attempts[0].tid : null;
    const a = p.attempts.find(x => x.tid === view.rpTid);
    el.innerHTML = `<div class="row" style="margin-bottom:14px"><span class="small muted">Peserta</span><select class="inp" id="rpP">${ps.map(x => `<option value="${x.sid}" ${x.sid === p.sid ? 'selected' : ''}>${esc(x.label)} · ${esc(x.outlet)} (${esc(x.city)})${x.included ? '' : ' · tidak disertakan'}</option>`).join('')}</select>
      <span class="small muted">Tugas</span><select class="inp" id="rpT">${p.attempts.map(x => `<option value="${x.tid}" ${x.tid === view.rpTid ? 'selected' : ''}>${x.tid} · ${esc(D.taskById[x.tid] ? D.taskById[x.tid].title : '')} (${OUT.find(o => o[0] === x.result)[1]})</option>`).join('')}</select><span class="spacer"></span>${allTgl}</div>
      ${p.included ? '' : '<div class="note warn" style="margin-bottom:12px">Peserta ini tidak disertakan dalam analisis. Replay tetap bisa diputar, tetapi datanya tidak masuk ke angka, heatmap, maupun laporan.</div>'}
      ${a ? `<div class="grid" style="grid-template-columns:340px minmax(0,1fr);align-items:start">
        <div><div class="rp-phone"><div class="vp" id="rpVp"><iframe id="rpF" src="${PROTO}" height="800"></iframe></div></div></div>
        <div><div class="card"><div class="row"><button class="btn pri" id="rpPlay">▶ Putar</button><div class="seg" id="rpSpd"><button data-s="1" class="on">1×</button><button data-s="2">2×</button><button data-s="4">4×</button></div><span class="spacer"></span><span class="small muted" id="rpClock">0d / ${dur(a.end - a.start)}</span></div>
          <div class="rp-aud" id="rpAud"><span class="muted">🎙 Memeriksa rekaman suara…</span></div>
          <div class="timeline" id="rpTl"><div class="prog"></div><div class="head"></div></div>
          <div class="legend"><span><i style="background:#1E1436;opacity:.4"></i>Pindah layar</span><span><i style="background:var(--acc);opacity:.6"></i>Ketukan</span><span><i style="background:var(--crit)"></i>Salah ketuk</span>${a.fb && a.replayEnd > a.end + 1000 ? '<span><i style="background:repeating-linear-gradient(45deg,rgba(91,43,181,.15) 0 3px,rgba(91,43,181,.3) 3px 6px)"></i>Tanya jawab &amp; masukan</span>' : ''}${a.restarts ? '<span><i style="background:var(--s7);width:4px"></i>Tugas diulang</span>' : ''}${a.gaveUp ? '<span><i style="background:var(--crit);width:4px"></i>Menyerah</span>' : ''}${a.misses && a.misses.length ? '<span><i style="background:var(--warn);width:4px"></i>Hasil belum sesuai</span>' : ''}</div>
          <div class="row small" style="margin-bottom:8px"><span class="muted">Alur:</span>${pathHtml(a.path, D.taskById[a.tid].expected)}</div>
          <div class="evlog" id="rpLog"></div></div></div></div>` : '<div class="empty">Tidak ada percobaan.</div>'}`;
    $('#rpP').onchange = e => { view.rpSid = e.target.value; view.rpTid = null; render(); };
    { const ra = $('#rpAll'); if (ra) ra.onchange = e => { view.rpAll = e.target.checked; render(); }; }
    $('#rpT').onchange = e => { view.rpTid = e.target.value; render(); };
    if (a) replay(a);
  };
  // ---------- voice recordings for replay
  // Drive files (through Apps Script) or, when the dashboard runs in the same browser as the prototype, the phone's own copy
  const AUD = {};
  async function audioFor(sid) {
    if (AUD[sid]) return AUD[sid];
    const parts = [];
    (RAW.audio || []).filter(x => x.sid === sid && x.fileId).forEach(x => parts.push({ t0: +x.t0, t1: +x.t1, type: x.type, src: 'drive', get: () => ST.audioFetch(x.fileId) }));
    if (window.UTREC && UTREC.supported()) {
      try { (await UTREC.localParts(sid)).forEach(x => { if (!parts.find(p => Math.abs(p.t0 - x.t0) < 1000)) parts.push({ t0: x.t0, t1: x.t1, type: x.type, src: 'local', get: x.blob }); }); } catch (e) { }
    }
    parts.sort((x, y) => x.t0 - y.t0);
    return (AUD[sid] = parts);
  }
  async function partUrl(p) { if (!p.url) p.url = URL.createObjectURL(await p.get()); return p.url; }

  function replay(a) {
    const evs = a.events.concat(a.explore || []).filter(e => e.type === 'screen' || e.type === 'tap' || e.type === 'push' || e.type === 'task_restart' || e.type === 'task_giveup' || (e.type === 'biz' && e.what === 'goal_not_met'));
    // the task's end and the feedback sent afterwards are shown in the log; the replay runs until the feedback
    const rEnd = a.replayEnd || a.end;
    evs.push({ type: 'x_end', t: a.end, outcome: a.outcome });
    if (a.fb) evs.push({ type: 'x_fb', t: a.fb.t, fb: a.fb });
    evs.sort((x, y) => x.t - y.t);
    const t0 = a.start, T = Math.max(1000, Math.max(evs.length ? evs[evs.length - 1].t : a.end, rEnd) - t0 + 600);
    const qaFrom = (a.end - t0) / T * 100, qaTo = (rEnd - t0) / T * 100;
    const ifr = $('#rpF'), vp = $('#rpVp'), tl = $('#rpTl'), logEl = $('#rpLog');
    const sc = 308 / 360; ifr.style.transform = `scale(${sc})`; ifr.style.height = '800px';
    let m = { H: 800, topH: 0, vh: 800 }; let curScreen = null; let playing = false, spd = 1, pos = 0, raf = null, last = 0, idx = 0;
    const MK = { task_restart: ['rs', 'Tugas diulang'], task_giveup: ['gu', 'Peserta menyerah, lalu dibantu'], biz: ['gm', 'Hasil belum sesuai'] };
    if (rEnd > a.end + 1000) tl.insertAdjacentHTML('beforeend', `<div class="qa" style="left:${qaFrom}%;width:${qaTo - qaFrom}%" data-tip="Tanya jawab &amp; masukan · ${dur(rEnd - a.end)}"></div>`);
    tl.insertAdjacentHTML('beforeend', evs.filter(e => e.type !== 'x_end' && e.type !== 'x_fb').map(e => MK[e.type]
      ? `<div class="mk big ${MK[e.type][0]}" data-tip="${MK[e.type][1]}${e.got ? ': ' + esc(e.got) : ''} · ${dur(e.t - t0)}" style="left:${(e.t - t0) / T * 100}%"></div>`
      : `<div class="mk ${e.type === 'screen' ? 'scr' : (e.mis ? 'mis' : '')}" style="left:${(e.t - t0) / T * 100}%"></div>`).join(''));
    logEl.innerHTML = evs.map((e, i) => `<div data-i="${i}"><span class="tm">${dur(e.t - t0)}</span><span class="${e.mis ? 'mis' : ''}">${e.type === 'x_end' ? `<b>${e.outcome === 'done' ? '✓ Tugas selesai' : e.outcome === 'skip' ? '– Tugas dilewati' : '■ Tugas berhenti'}${rEnd > a.end + 1000 ? ' · tanya jawab dimulai' : ''}</b>`
      : e.type === 'x_fb' ? `<b>✎ Masukan dikirim</b>${e.fb.rating ? ' · rating ' + e.fb.rating : ''}${(e.fb.answers || []).filter(x => x && x.a).map(x => `<div class="muted small" style="padding-left:14px">“${esc(String(x.a))}”</div>`).join('')}`
      : e.type === 'biz' ? `<b style="color:var(--warn-tx)">⚠ Sampai layar akhir, hasil belum sesuai: ${esc(e.got || '')}</b>` : e.type === 'task_restart' ? '<b>↺ Tugas diulang dari awal' + (e.n > 1 ? ' (ke-' + e.n + ')' : '') + '</b>' : e.type === 'task_giveup' ? '<b style="color:var(--crit-tx)">🏳 Peserta menyerah · moderator mulai membantu</b>' : e.type === 'screen' ? '📱 ' + esc(scrName(e.screen)) : e.type === 'push' ? '🔔 Notifikasi DSE masuk' : (e.mis ? '✕ Salah ketuk' + (e.hit ? ': ' + esc(e.hit) : ' di area kosong') : '• ' + esc(e.hit || 'Ketuk'))}${e.ph === 'x' ? ' <span class="muted">(eksplorasi)</span>' : ''}</span></div>`).join('');
    function showScreen(e) {
      const R = ifr.contentWindow && ifr.contentWindow.UTRENDER; if (!R) return;
      m = R.show({ screen: e.screen, p: e.p, base: e.base, bp: e.bp, st: e.st, vh: e.vh || 800 });
      ifr.style.height = m.H + 'px'; curScreen = e; ifr.style.top = '0px';
    }
    function tapAt(e) {
      if (e.screen === 'push') return;
      let y = mapY(e, m); const vh = m.vh;
      let offY = 0; if (m.H > vh) { if (e.zone === 's') offY = Math.max(0, Math.min(m.H - vh, y - vh / 2)); else if (e.zone === 'b') offY = m.H - vh; }
      ifr.style.top = (-offY * sc) + 'px';
      const d = document.createElement('div'); d.className = 'dot' + (e.mis ? ' mis' : ''); d.style.left = (e.x * sc) + 'px'; d.style.top = ((y - offY) * sc) + 'px'; vp.appendChild(d); setTimeout(() => d.remove(), 900);
    }
    function apply(i) {
      const e = evs[i];
      if (e.type === 'x_end') { if (rEnd > a.end + 1000) qaShow(true); return markRow(i); }
      if (e.type === 'x_fb') { qaShow(false); return markRow(i); }
      if (e.type === 'screen') showScreen(e); else if (e.type === 'tap') tapAt(e);
      else if (MK[e.type]) { const b = document.createElement('div'); b.className = 'rp-flag ' + MK[e.type][0]; b.textContent = MK[e.type][1]; vp.appendChild(b); setTimeout(() => b.remove(), 2200); }
      else if (e.type === 'push') { const b = document.createElement('div'); b.className = 'push'; b.textContent = 'iSimpel+ · DSE isi ulang saldo sebesar ' + (e.amt || '').toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); vp.appendChild(b); setTimeout(() => b.remove(), 2500); }
      markRow(i);
    }
    function markRow(i) {
      $$('#rpLog > div').forEach(x => x.classList.toggle('cur', +x.dataset.i === i));
      const row = logEl.querySelector(`[data-i="${i}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
    }
    function qaShow(on) {
      let b = vp.querySelector('.rp-qa');
      if (on && !b) { b = document.createElement('div'); b.className = 'rp-qa'; b.innerHTML = '<b>Tanya jawab &amp; masukan</b><span>Peserta mengisi lembar masukan bersama moderator. Dengarkan rekaman suara.</span>'; vp.appendChild(b); }
      if (!on && b) b.remove();
    }
    function seek(p) {
      pos = Math.max(0, Math.min(T, p)); idx = 0;
      // render the last screen before pos
      let lastScr = null; evs.forEach((e, i) => { if (e.t - t0 <= pos) { if (e.type === 'screen') lastScr = e; idx = i + 1; } });
      if (lastScr) showScreen(lastScr); else if (evs[0] && evs[0].type === 'screen') showScreen(evs[0]);
      qaShow(rEnd > a.end + 1000 && t0 + pos >= a.end && t0 + pos < rEnd);
      ui(); if (au.src) { const p = aparts.find(x => t0 + pos >= x.t0 && t0 + pos <= x.t1); if (p && p === acur) au.currentTime = (t0 + pos - p.t0) / 1000; } lastSync = 0; audSync();
    }
    // voice: play the recording that covers the replay's current moment, at the same speed
    const au = new Audio(); au.preload = 'auto'; window.__rpAudio = au; let aparts = [], acur = null, aOn = true, aBusy = false;
    const sess = (RAW.sessions || []).find(x => x.sid === a.sid) || {};
    const hm = ts => new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    // every voice problem is shown in the box, never swallowed
    const audMsg = (html, bad) => { const el = $('#rpAudMsg'); if (el) { el.innerHTML = html; el.style.color = bad ? 'var(--crit-tx)' : ''; } };
    au.onplaying = () => audMsg('Memutar.');
    au.onerror = () => audMsg('Browser ini tidak bisa memutar file rekaman ini' + (acur && /webm/.test(acur.type || '') ? ' (format WebM dari Android; Safari sering tidak bisa). Buka dashboard di Chrome, atau unduh rekamannya.' : '. Coba unduh rekamannya.'), true);
    audioFor(a.sid).then(async ps => {
      aparts = ps.filter(p => p.t1 >= a.start - 1000 && p.t0 <= (rEnd || a.start) + 1000);
      const box = $('#rpAud'); if (!box) return;
      const rec = sess.audio && sess.audio.on;
      if (aparts.length) {
        box.innerHTML = `<label class="row small" style="gap:6px"><input type="checkbox" id="rpAudOn" checked>🎙 Putar suara bersama replay</label><span class="small muted">${aparts.some(p => p.src === 'local') ? 'dari penyimpanan browser ini' : 'dari Google Drive'}${aparts.length > 1 ? ' · ' + aparts.length + ' bagian (ada jeda rekaman)' : ''}</span>
          <span class="small" id="rpAudMsg">Memuat rekaman…</span><span class="small" id="rpAudDl"></span>`;
        $('#rpAudOn').onchange = e => { aOn = e.target.checked; audSync(); };
        // download the recording before Play is pressed, so the browser lets it start with the replay
        try {
          for (const p of aparts) await partUrl(p);
          const first = aparts[0]; acur = first; au.src = first.url;
          if (a.start < first.t0) audMsg(`Siap. Rekaman baru mulai ${dur(first.t0 - a.start)} setelah tugas dimulai.`);
          else audMsg('Siap.');
          const dl = $('#rpAudDl'); if (dl) dl.innerHTML = aparts.map((p, i) => `<a href="${p.url}" download="rekaman-${esc(sess.name || a.sid)}-${i + 1}.${/mp4|aac/.test(p.type || '') ? 'm4a' : 'webm'}">Unduh${aparts.length > 1 ? ' bagian ' + (i + 1) : ' rekaman'}</a>`).join(' · ');
        } catch (e) { audMsg('Gagal memuat rekaman dari Google Drive: ' + esc(e.message || String(e)) + ' <a href="#" id="rpAudRetry">Coba lagi</a>', true);
          const r = $('#rpAudRetry'); if (r) r.onclick = ev => { ev.preventDefault(); aparts.forEach(p => { p.url = null; }); delete AUD[a.sid]; go('replay'); }; }
      } else {
        const where = ps.length ? `Rekaman sesi ini mencakup ${ps.map(p => hm(p.t0) + '–' + hm(p.t1)).join(', ')}, tidak selama tugas ini (${hm(a.start)}–${hm(rEnd || a.start)}).`
          : rec ? (ST.mode() === 'sheet' ? 'Rekaman suara sesi ini belum diunggah: buka panel moderator di ponsel yang dipakai dan ketuk Kirim data & rekaman sekarang.'
            : 'Rekaman suara tersimpan di Google Drive. Dashboard ini belum terhubung ke Google Sheet (menu Pengaturan Data), jadi rekamannya tidak terlihat di sini.')
          : 'Sesi ini tanpa rekaman suara.';
        box.innerHTML = `<span class="small muted">🎙 ${where}</span>`;
      }
    });
    async function audSync() {
      if (aBusy) return;
      if (!aOn || !playing || !aparts.length) { au.pause(); return; }
      const abs = t0 + pos; const p = aparts.find(x => abs >= x.t0 && abs <= x.t1);
      if (!p) { au.pause(); return; }
      aBusy = true;
      try {
        if (acur !== p) { acur = p; au.src = await partUrl(p); }
        const want = (abs - p.t0) / 1000;
        if (Math.abs(au.currentTime - want) > 0.6) au.currentTime = want;
        au.playbackRate = spd;
        if (au.paused) await au.play().then(() => audMsg('Memutar.'), err => audMsg(err && err.name === 'NotAllowedError'
          ? 'Browser memblokir suara otomatis. Ketuk ❚❚ Jeda lalu ▶ Putar sekali lagi.' : 'Suara tidak bisa diputar: ' + esc(err && err.message || String(err)), true));
      } catch (e) { audMsg('Rekaman gagal dimuat: ' + esc(e.message || String(e)), true); } finally { aBusy = false; }
    }
    let lastSync = 0;
    function ui() { if (!document.body.contains(tl)) { playing = false; au.pause(); return; }
      if (playing && performance.now() - lastSync > 700) { lastSync = performance.now(); audSync(); } tl.querySelector('.prog').style.width = pos / T * 100 + '%'; tl.querySelector('.head').style.left = pos / T * 100 + '%'; $('#rpClock').textContent = dur(pos) + ' / ' + dur(T); }
    function tick(ts) {
      if (!playing) return; const dt = last ? (ts - last) : 0; last = ts; pos += dt * spd;
      while (idx < evs.length && evs[idx].t - t0 <= pos) { apply(idx); idx++; }
      if (pos >= T) { playing = false; au.pause(); $('#rpPlay').textContent = '↺ Ulangi'; }
      ui(); if (playing) raf = requestAnimationFrame(tick);
    }
    $('#rpPlay').onclick = () => {
      if (playing) { playing = false; au.pause(); $('#rpPlay').textContent = '▶ Putar'; return; }
      if (pos >= T) seek(0);
      playing = true; last = 0; $('#rpPlay').textContent = '❚❚ Jeda'; raf = requestAnimationFrame(tick); lastSync = 0;
      // Safari only allows sound that starts inside the tap: start the preloaded part right here
      if (aOn && acur && acur.url) { const abs = t0 + pos; const p = aparts.find(x => abs >= x.t0 && abs <= x.t1); if (p === acur) { try { au.currentTime = Math.max(0, (abs - p.t0) / 1000); } catch (e) { } au.playbackRate = spd; au.play().catch(() => { }); }
        else { au.muted = true; au.play().then(() => { au.pause(); au.muted = false; }, () => { au.muted = false; }); } }   // unlocks sound for a part that starts later
      audSync();
    };
    $$('#rpSpd button').forEach(b => b.onclick = () => { spd = +b.dataset.s; au.playbackRate = spd; $$('#rpSpd button').forEach(x => x.classList.toggle('on', x === b)); });
    tl.onclick = e => { const r = tl.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * T); };
    logEl.onclick = e => { const r = e.target.closest('[data-i]'); if (!r) return; const i = +r.dataset.i; seek(evs[i].t - t0); apply(i); idx = i + 1; };
    ifr.onload = () => { const wait = () => { if (!ifr.contentWindow) return; if (ifr.contentWindow.UTRENDER) seek(0); else setTimeout(wait, 50); }; wait(); };
  }

  // ---------- feedback, tags, quote bank
  const fkey = (f, a) => f.id + '|' + a.id;
  VIEWS.feedback = el => {
    const tags = CFG.tags || {}; const starred = CFG.starred || {};
    const all = D.feedback.filter(f => f.p && f.p.included);
    const tagCount = {}; Object.entries(tags).forEach(([k, arr]) => { if (all.find(f => k.startsWith(f.id + '|'))) (arr || []).forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }); });
    const tagList = Object.entries(tagCount).sort((a, b) => b[1] - a[1]);
    const sc = view.fbSc; const S = A.scenarioStats(D, sc);
    const list = all.filter(f => f.scenario === sc);
    const quotes = []; all.forEach(f => f.answers.forEach(a => { if (starred[fkey(f, a)]) quotes.push({ f, a }); }));
    el.innerHTML = `<div class="tabs2">${Object.keys(C.SCENARIOS).map(k => `<button data-fs="${k}" class="${k === sc ? 'on' : ''}">${k}</button>`).join('')}<button data-fs="__q" class="${sc === '__q' ? 'on' : ''}">★ Bank kutipan (${quotes.length})</button></div>
      ${sc === '__q' ? quoteBank(quotes) : `
      <div class="grid g-side">
        <div>
          <div class="row" style="margin-bottom:10px"><h3 style="margin:0;font-size:16px">${sc} · ${esc(C.SCENARIOS[sc].title)}</h3><span class="spacer"></span>${view.fbTag ? `<span class="chip on">Tag: ${esc(view.fbTag)} <button id="clrTag">✕</button></span>` : ''}</div>
          ${list.filter(f => !view.fbTag || f.answers.some(a => (tags[fkey(f, a)] || []).includes(view.fbTag))).map(f => `<div class="ans"><div class="who"><span class="rating-pill" data-tip="Skor kemudahan">${f.rating || '–'}</span><b>${esc(f.p.label)}</b> ${esc(f.p.outlet)} · ${esc(f.p.role)} · ${esc(f.p.city)}</div>
            ${f.answers.map(a => { const k = fkey(f, a); const tg = tags[k] || []; return `<div class="q">${esc(a.q)}</div><div class="a ${a.a ? '' : 'empty'}">${a.a ? esc(a.a) + (a.type === 'rating' ? ' / 5' : '') : 'Tidak dijawab'}</div>
              ${a.a ? `<div class="tools"><button class="star ${starred[k] ? 'on' : ''}" data-star="${esc(k)}" data-tip="${starred[k] ? 'Hapus dari bank kutipan' : 'Simpan ke bank kutipan (masuk laporan)'}">★</button>${tg.map(t => `<span class="chip tag">${esc(t)}<button data-untag="${esc(k)}" data-t="${esc(t)}">✕</button></span>`).join('')}<input list="taglist" data-tag="${esc(k)}" placeholder="+ tambah tag"></div>` : ''}`; }).join('')}</div>`).join('') || '<div class="empty">Belum ada jawaban untuk skenario ini.</div>'}
          <datalist id="taglist">${tagList.map(([t]) => `<option value="${esc(t)}">`).join('')}</datalist>
        </div>
        <div>
          <div class="card"><h3>Skor kemudahan</h3><p class="sub">Rata-rata ${num(S.rating)} dari ${S.fb.length} jawaban</p>${ratingDist(S.dist)}</div>
          <div class="card" style="margin-top:14px"><h3>Tema (semua skenario)</h3><p class="sub">Jumlah jawaban per tag. Klik tag untuk menyaring.</p>
            ${tagList.length ? hbars(tagList.slice(0, 15).map(([t, n]) => ({ label: t, v: n })), { lw: 150, fmt: v => String(v), color: 'var(--s1)' }).replace(/<div class="row"/g, '<div class="row tagrow"') : '<div class="muted small">Belum ada tag. Ketik tag di bawah jawaban, lalu tekan Enter.</div>'}
            <div class="chips" style="margin-top:10px">${tagList.map(([t]) => `<button class="chip ${view.fbTag === t ? 'on' : ''}" data-ft="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
        </div></div>`}`;
    $$('[data-fs]', el).forEach(b => b.onclick = () => { view.fbSc = b.dataset.fs; render(); });
    $$('[data-ft]', el).forEach(b => b.onclick = () => { view.fbTag = view.fbTag === b.dataset.ft ? '' : b.dataset.ft; render(); });
    const clr = $('#clrTag'); if (clr) clr.onclick = () => { view.fbTag = ''; render(); };
    $$('[data-star]', el).forEach(b => b.onclick = async () => { const k = b.dataset.star; const s = Object.assign({}, CFG.starred || {}); if (s[k]) delete s[k]; else s[k] = true; await saveCfg('starred', s); render(); });
    $$('[data-untag]', el).forEach(b => b.onclick = async () => { const k = b.dataset.untag; const tg = Object.assign({}, CFG.tags || {}); tg[k] = (tg[k] || []).filter(x => x !== b.dataset.t); if (!tg[k].length) delete tg[k]; await saveCfg('tags', tg); render(); });
    $$('[data-tag]', el).forEach(inp => inp.onkeydown = async e => {
      if (e.key !== 'Enter') return; const v = inp.value.trim().toLowerCase(); if (!v) return; const k = inp.dataset.tag;
      const tg = Object.assign({}, CFG.tags || {}); tg[k] = Array.from(new Set((tg[k] || []).concat([v]))); await saveCfg('tags', tg); render();
      const again = document.querySelector(`[data-tag="${CSS.escape(k)}"]`); if (again) again.focus();
    });
    $$('[data-unstar]', el).forEach(b => b.onclick = async () => { const s = Object.assign({}, CFG.starred || {}); delete s[b.dataset.unstar]; await saveCfg('starred', s); render(); });
  };
  function quoteBank(quotes) {
    if (!quotes.length) return '<div class="empty">Belum ada kutipan. Klik ★ pada jawaban untuk menyimpannya di sini. Kutipan yang disimpan akan masuk ke laporan.</div>';
    return quotes.map(({ f, a }) => `<div class="ans"><div class="who"><b>${esc(f.p.label)}</b> ${esc(f.p.outlet)} · ${esc(f.p.role)} · <span class="chip">${f.scenario}</span><span class="spacer"></span><button class="btn sm ghost" data-unstar="${esc(fkey(f, a))}">Hapus</button></div><div class="q">${esc(a.q)}</div><div class="a">“${esc(a.a)}”</div></div>`).join('');
  }

  // ---------- findings
  const SEV = { 4: 'Kritis', 3: 'Mayor', 2: 'Minor', 1: 'Kosmetik' };
  const sevPill = s => `<span class="sev s${s}"><i>${s}</i>${SEV[s]}</span>`;
  VIEWS.findings = el => {
    const fs = (CFG.findings || []).slice().sort((a, b) => b.sev - a.sev);
    el.innerHTML = `<div class="row" style="margin-bottom:14px"><p class="muted small" style="margin:0;max-width:720px">Catat masalah usabilitas yang ditemukan beserta tingkat keparahan, layar, tugas, dan buktinya. Temuan ini menjadi slide "Temuan utama" dan "Rekomendasi" di laporan.</p><span class="spacer"></span><button class="btn pri" id="fNew">+ Tambah temuan</button></div>
      ${fs.length ? `<div class="card" style="padding:6px 8px"><table class="t"><thead><tr><th>Keparahan</th><th>Temuan</th><th>Layar</th><th>Tugas</th><th class="n">Peserta terdampak</th><th>Status</th><th></th></tr></thead><tbody>
        ${fs.map(f => `<tr><td>${sevPill(f.sev)}</td><td><b>${esc(f.title)}</b><div class="small muted" style="max-width:420px">${esc(f.desc || '')}</div>${f.rec ? `<div class="small" style="margin-top:4px">💡 ${esc(f.rec)}</div>` : ''}</td><td class="small">${esc(scrName(f.screen || ''))}</td><td class="small">${(f.tasks || []).join(', ')}</td><td class="n">${f.affected || '–'}</td><td><span class="chip">${esc(f.status || 'Baru')}</span></td><td><button class="btn sm" data-fe="${f.id}">Ubah</button></td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">Belum ada temuan. Klik "Tambah temuan" untuk mulai mencatat.</div>'}`;
    $('#fNew').onclick = () => findingForm();
    $$('[data-fe]', el).forEach(b => b.onclick = () => findingForm((CFG.findings || []).find(x => x.id === b.dataset.fe)));
  };
  function findingForm(f) {
    f = f || { id: 'f' + Date.now().toString(36), sev: 3, title: '', desc: '', screen: '', tasks: [], affected: '', rec: '', status: 'Baru' };
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal"><h3>${f.title ? 'Ubah temuan' : 'Temuan baru'}</h3>
      <label class="f">Judul</label><input class="inp" style="width:100%" id="ffT" value="${esc(f.title)}" placeholder="mis. Peserta tidak sadar tagihan lebih besar dari saldo yang diterima">
      <label class="f">Deskripsi & bukti</label><textarea class="inp" id="ffD" rows="3">${esc(f.desc)}</textarea>
      <div class="grid g2"><div><label class="f">Tingkat keparahan</label><select class="inp" style="width:100%" id="ffS">${[4, 3, 2, 1].map(s => `<option value="${s}" ${+f.sev === s ? 'selected' : ''}>${s} · ${SEV[s]}</option>`).join('')}</select></div>
        <div><label class="f">Layar</label><select class="inp" style="width:100%" id="ffSc"><option value="">–</option>${C.SCREENS.map(s => `<option value="${s.id}" ${f.screen === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div></div>
      <label class="f">Tugas terkait</label><div class="chips" id="ffTk">${D.M.tasks.map(t => `<button class="chip ${f.tasks.includes(t.id) ? 'on' : ''}" data-t="${t.id}">${t.id}</button>`).join('')}</div>
      <div class="grid g2"><div><label class="f">Peserta terdampak</label><input class="inp" style="width:100%" id="ffA" value="${esc(f.affected)}" placeholder="mis. 7 dari 12"></div>
        <div><label class="f">Status</label><select class="inp" style="width:100%" id="ffSt">${['Baru', 'Didiskusikan', 'Akan diperbaiki', 'Selesai'].map(s => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div>
      <label class="f">Rekomendasi</label><textarea class="inp" id="ffR" rows="2">${esc(f.rec)}</textarea>
      <div class="row" style="margin-top:18px">${(CFG.findings || []).find(x => x.id === f.id) ? '<button class="btn danger" id="ffDel">Hapus</button>' : ''}<span class="spacer"></span><button class="btn" id="ffX">Batal</button><button class="btn pri" id="ffOk">Simpan</button></div></div>`;
    document.body.appendChild(bg);
    $$('#ffTk .chip', bg).forEach(c => c.onclick = () => c.classList.toggle('on'));
    $('#ffX', bg).onclick = () => bg.remove();
    const del = $('#ffDel', bg); if (del) del.onclick = async () => { if (!(await ask('Hapus temuan ini?', 'Hapus'))) return; await saveCfg('findings', (CFG.findings || []).filter(x => x.id !== f.id)); bg.remove(); render(); };
    $('#ffOk', bg).onclick = async () => {
      const nf = Object.assign({}, f, { title: $('#ffT', bg).value.trim(), desc: $('#ffD', bg).value.trim(), sev: +$('#ffS', bg).value, screen: $('#ffSc', bg).value, tasks: $$('#ffTk .chip.on', bg).map(c => c.dataset.t), affected: $('#ffA', bg).value.trim(), status: $('#ffSt', bg).value, rec: $('#ffR', bg).value.trim() });
      if (!nf.title) { $('#ffT', bg).focus(); return; }
      const list = (CFG.findings || []).filter(x => x.id !== f.id).concat([nf]);
      await saveCfg('findings', list); bg.remove(); render();
    };
  }

  // ---------- task & question editor
  VIEWS.editor = el => {
    const tasksO = CFG.tasks || {}; const qO = CFG.questions || {};
    const M = C.merged(CFG);
    el.innerHTML = `<p class="muted small" style="max-width:820px;margin-top:0">Perubahan disimpan ke Google Sheet dan dipakai prototipe saat sesi berikutnya dibuka (muat ulang halaman prototipe). Alur yang diharapkan dipakai untuk menghitung "berhasil langsung" dan diagram alur.</p>
      <div class="tabs2"><button data-et="tasks" class="${view.tab !== 'q' ? 'on' : ''}">Tugas (${M.tasks.length})</button><button data-et="q" class="${view.tab === 'q' ? 'on' : ''}">Pertanyaan per skenario</button></div>
      ${view.tab === 'q' ? Object.keys(C.SCENARIOS).map(sc => `<div class="ed-task" data-qsc="${sc}"><div class="hd"><span class="id">${sc}</span><b>${esc(C.SCENARIOS[sc].title)}</b><span class="spacer"></span>${qO[sc] || (CFG.ratings || {})[sc] ? '<span class="chip">diubah</span>' : ''}</div>
          ${C.SCENARIOS[sc].validate ? `<div class="small muted" style="margin:6px 0 0"><b>Validasi:</b> ${esc(C.SCENARIOS[sc].validate)}</div>` : ''}
          <label class="f">Rating pertama (1–5), selalu ditanyakan</label><input class="inp" style="width:100%" data-rq value="${esc(M.ratings[sc] || C.RATING_QUESTION)}">
          <div class="small muted" style="margin:10px 0 8px">Lalu pertanyaan berikut:</div>
          <div class="qs">${M.questions[sc].map((q, i) => qRow(q, i)).join('')}</div>
          <div class="row"><button class="btn sm" data-qadd>+ Pertanyaan</button><span class="spacer"></span>${qO[sc] || (CFG.ratings || {})[sc] ? '<button class="btn sm ghost" data-qreset>Kembalikan bawaan</button>' : ''}<button class="btn sm pri" data-qsave>Simpan</button><span class="saved"></span></div></div>`).join('')
        : M.tasks.map(t => `<div class="ed-task" data-tid="${t.id}"><div class="hd"><span class="id">${t.id}</span><input class="inp" style="flex:1" data-f="title" value="${esc(t.title)}"><span class="chip">${t.scenario}${t.steps ? ' · ' + t.step + '/' + t.steps : ''}</span>${tasksO[t.id] ? '<span class="chip">diubah</span>' : ''}</div>
          <label class="f">Teks tugas untuk peserta</label><textarea class="inp" data-f="text" rows="2">${esc(t.text)}</textarea>
          <label class="f">Alur yang diharapkan · layar terakhir menandai tugas selesai: <b>${esc(scrName(t.end))}</b>${t.goal && C.GOALS[t.goal] ? ` · dan harus: <b>${esc(C.GOALS[t.goal].label)}</b>` : ''}</label>
          <div class="ed-path">${t.expected.map((s, i) => `<span class="s" data-i="${i}">${esc(scrName(s))}<button data-left="${i}" title="Geser kiri">‹</button><button data-rm="${i}" title="Hapus">✕</button></span>`).join('')}
            <select class="inp" data-add style="height:28px;font-size:12px"><option value="">+ tambah layar</option>${C.SCREENS.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
          <div class="row" style="margin-top:10px"><span class="spacer"></span>${tasksO[t.id] ? '<button class="btn sm ghost" data-reset>Kembalikan bawaan</button>' : ''}<button class="btn sm pri" data-save>Simpan</button><span class="saved"></span></div></div>`).join('')}`;
    $$('[data-et]', el).forEach(b => b.onclick = () => { view.tab = b.dataset.et === 'q' ? 'q' : ''; render(); });
    // tasks
    const draft = {};
    $$('.ed-task[data-tid]', el).forEach(box => {
      const tid = box.dataset.tid; const t = M.tasks.find(x => x.id === tid); draft[tid] = t.expected.slice();
      const redrawPath = () => { const ep = $('.ed-path', box); ep.querySelectorAll('.s').forEach(s => s.remove()); ep.insertAdjacentHTML('afterbegin', draft[tid].map((s, i) => `<span class="s">${esc(scrName(s))}<button data-left="${i}">‹</button><button data-rm="${i}">✕</button></span>`).join('')); };
      box.addEventListener('click', e => {
        const rm = e.target.closest('[data-rm]'), lf = e.target.closest('[data-left]');
        if (rm) { draft[tid].splice(+rm.dataset.rm, 1); redrawPath(); }
        if (lf) { const i = +lf.dataset.left; if (i > 0) { const a = draft[tid]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; redrawPath(); } }
      });
      $('[data-add]', box).onchange = e => { if (e.target.value) { draft[tid].push(e.target.value); e.target.value = ''; redrawPath(); } };
      $('[data-save]', box).onclick = async () => {
        const o = Object.assign({}, CFG.tasks || {}); o[tid] = { title: $('[data-f=title]', box).value.trim(), text: $('[data-f=text]', box).value.trim(), expected: draft[tid] };
        await saveCfg('tasks', o); D = A.build(RAW, CFG); $('.saved', box).textContent = 'Tersimpan';
      };
      const rs = $('[data-reset]', box); if (rs) rs.onclick = async () => { const o = Object.assign({}, CFG.tasks || {}); delete o[tid]; await saveCfg('tasks', o); rebuild(); };
    });
    // questions
    $$('.ed-task[data-qsc]', el).forEach(box => {
      const sc = box.dataset.qsc;
      box.addEventListener('click', e => { const rm = e.target.closest('[data-qrm]'); if (rm) rm.closest('.qrow').remove(); });
      box.addEventListener('change', e => { if (e.target.matches('[data-qtype]')) e.target.closest('.qrow').querySelector('[data-qopts]').style.display = e.target.value === 'choice' ? '' : 'none'; });
      $('[data-qadd]', box).onclick = () => $('.qs', box).insertAdjacentHTML('beforeend', qRow({ id: sc + 'q' + Date.now().toString(36).slice(-4), type: 'text', q: '' }));
      $('[data-qsave]', box).onclick = async () => {
        const qs = $$('.qrow', box).map(r => ({ id: r.dataset.qid, type: $('[data-qtype]', r).value, q: $('[data-qq]', r).value.trim(), options: $('[data-qtype]', r).value === 'choice' ? $('[data-qopts]', r).value.split('\n').map(s => s.trim()).filter(Boolean) : undefined })).filter(q => q.q);
        const o = Object.assign({}, CFG.questions || {}); o[sc] = qs; await saveCfg('questions', o);
        const rq = $('[data-rq]', box).value.trim(); const ro = Object.assign({}, CFG.ratings || {});
        if (rq && rq !== C.RATINGS[sc]) ro[sc] = rq; else delete ro[sc];
        await saveCfg('ratings', ro); $('.saved', box).textContent = 'Tersimpan';
      };
      const rs = $('[data-qreset]', box); if (rs) rs.onclick = async () => { const o = Object.assign({}, CFG.questions || {}); delete o[sc]; await saveCfg('questions', o); const ro = Object.assign({}, CFG.ratings || {}); delete ro[sc]; await saveCfg('ratings', ro); render(); };
    });
  };
  function qRow(q) {
    return `<div class="qrow" data-qid="${esc(q.id)}"><div><input class="inp" style="width:100%" data-qq value="${esc(q.q)}" placeholder="Tulis pertanyaan">
      <textarea class="inp" data-qopts rows="3" placeholder="Satu pilihan per baris" style="margin-top:6px;${q.type === 'choice' ? '' : 'display:none'}">${esc((q.options || []).join('\n'))}</textarea></div>
      <select class="inp" data-qtype><option value="text" ${!q.type || q.type === 'text' ? 'selected' : ''}>Jawaban bebas</option><option value="choice" ${q.type === 'choice' ? 'selected' : ''}>Pilihan</option><option value="rating" ${q.type === 'rating' ? 'selected' : ''}>Rating 1–5</option></select>
      <button class="btn sm ghost" data-qrm title="Hapus">✕</button></div>`;
  }

  // ---------- settings
  VIEWS.settings = el => {
    const ep = ST.endpoint();
    el.innerHTML = `<div class="grid g2" style="align-items:start">
      <div class="card"><h3>Sumber data</h3><p class="sub">Mode sekarang: <b>${esc(ST.modeLabel())}</b>. Tempel URL Web App dari Google Apps Script supaya dashboard membaca data dari semua ponsel moderator (versi GitHub Pages). Kosongkan untuk memakai ${ST.mode() === 'db' || (window.claude && window.claude.use) ? 'database artifact bersama' : 'data di browser ini saja'}.</p>
        <label class="f">URL Apps Script</label><input class="inp" style="width:100%" id="sEp" value="${esc(ep)}" placeholder="https://script.google.com/macros/s/…/exec">
        <div class="row" style="margin-top:12px"><button class="btn pri" id="sSave">Simpan & muat ulang</button><span class="small" id="sMsg"></span></div>
        <p class="small muted" style="margin-top:14px">Prototipe di setiap ponsel juga perlu URL yang sama (Panel Moderator → Penyimpanan data), atau isi DEFAULT_ENDPOINT di shared/store.js sebelum diunggah ke GitHub Pages.</p></div>
      <div class="card"><h3>Data</h3><p class="sub">${D ? D.participants.length : 0} sesi · ${RAW.events.length} kejadian terekam</p>
        <div class="row"><button class="btn" id="sRef">Muat ulang data</button><button class="btn" id="sJson">Unduh JSON</button><button class="btn" id="sCsv">Unduh CSV ringkasan tugas</button></div>
        ${ST.isLocal() ? `<div class="row" style="margin-top:12px"><button class="btn" id="sDemo">Muat data contoh</button><button class="btn danger" id="sClear">Hapus data di browser ini</button></div>` : ''}</div></div>`;
    $('#sSave').onclick = async () => { ST.setEndpoint($('#sEp').value.trim()); const m = $('#sMsg'); m.textContent = 'Menguji…'; try { await ST.test(); m.textContent = 'Terhubung.'; localStorage.removeItem('ut_demo'); await load(); } catch (e) { m.textContent = 'Gagal: ' + e.message; m.style.color = 'var(--crit-tx)'; } };
    $('#sRef').onclick = load;
    $('#sJson').onclick = () => download('ut-saldo-darurat.json', JSON.stringify(RAW), 'application/json');
    $('#sCsv').onclick = () => {
      const rows = [['kode', 'nama_peserta', 'disertakan', 'outlet', 'peran', 'kota', 'moderator', 'tugas', 'hasil', 'durasi_detik', 'ketukan', 'salah_ketuk', 'alur']];
      D.attempts.forEach(a => rows.push([a.p.code, a.p.name || '', a.p.included ? 'ya' : 'tidak', a.p.outlet, a.p.role, a.p.city, a.p.moderator, a.tid, a.result, Math.round(a.dur / 1000), a.taps.length, a.mis, a.path.join(' > ')]));
      download('ut-saldo-darurat-tugas.csv', rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n'), 'text/csv');
    };
    const dm = $('#sDemo'); if (dm) dm.onclick = loadDemo;
    const cl = $('#sClear'); if (cl) cl.onclick = async () => { if (!(await ask('Hapus semua sesi dan pengaturan di browser ini?', 'Hapus'))) return; ST.localClear(); localStorage.removeItem('ut_demo'); await load(); };
  };
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }

  // report lives in report.js
  VIEWS.report = el => window.UTREPORT.render(el, { D, CFG, saveCfg, rebuild, helpers: { esc, pct, num, dur, scrName, stackRows, outcomeLegend, hbars, ratingDist, statusPill, sevPill, SEV, fkey, setIncluded } });

  // ------------------------------------------------------------------ boot
  (async function boot() {
    // PIN once per browser, kept for 12 hours
    let okUntil = 0; try { okUntil = +localStorage.getItem('ut_dash_pin') || 0; } catch (e) { }
    if (okUntil < Date.now()) await new Promise(res => window.UTPIN.ask({ full: true, title: 'PIN moderator', sub: 'Dashboard hasil usability testing Saldo Darurat.', cancel: null,
      onOk: () => { try { localStorage.setItem('ut_dash_pin', String(Date.now() + 12 * 3600e3)); } catch (e) { } res(); } }));
    const h = location.hash.slice(1); if (TITLES[h]) view.name = h;
    if (new URLSearchParams(location.search).has('demo') && ST.isLocal()) {
      const db = ST.localDb(); if (!Object.keys(db.sessions || {}).length) { const r = await fetch('demo-data.json'); ST.localReplace(await r.json()); localStorage.setItem('ut_demo', '1'); }
    }
    shell(); await load();
    $('#refresh').onclick = () => load();
    let timer = null; const auto = $('#auto');
    try { auto.checked = localStorage.getItem('ut_auto') === '1'; } catch (e) { }
    const setAuto = () => { clearInterval(timer); try { localStorage.setItem('ut_auto', auto.checked ? '1' : '0'); } catch (e) { }
      if (auto.checked) timer = setInterval(() => { if (!document.hidden && !$('.modal-bg') && ['overview', 'participants', 'tasks', 'screens', 'feedback', 'findings'].includes(view.name) && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) load(); }, 30000); };
    auto.onchange = setAuto; setAuto();
  })();
  window.DASHGO = go;
})();
