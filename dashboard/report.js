/* Report: slides generated from the dashboard data. Participants can be included or excluded. */
(function () {
  'use strict';
  const C = window.UTCONFIG, A = window.UTA;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const R = { opts: { title: 'Hasil Uji Usabilitas Saldo Darurat', sub: 'Prototipe Outlet Telco Loan · iSimpel+', scen: true, quotes: true, themes: true, findings: true } };

  function slides(ctx) {
    const { D, CFG } = ctx; const h = ctx.helpers; const { esc, pct, num, dur } = h;
    const o = A.overview(D);
    const inc = D.participants.filter(p => p.included);
    const stats = D.M.tasks.map(t => Object.assign({ t }, A.taskStats(D, t.id)));
    const dates = inc.map(p => p.startedAt).filter(Boolean).sort();
    const fmtD = ts => new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const period = dates.length ? (fmtD(dates[0]) === fmtD(dates[dates.length - 1]) ? fmtD(dates[0]) : fmtD(dates[0]) + ' – ' + fmtD(dates[dates.length - 1])) : '';
    const starred = CFG.starred || {}; const tags = CFG.tags || {};
    const incFb = D.feedback.filter(f => f.p && f.p.included);
    const quotes = []; incFb.forEach(f => f.answers.forEach(a => { if (starred[h.fkey(f, a)]) quotes.push({ f, a }); }));
    const findings = (CFG.findings || []).slice().sort((a, b) => b.sev - a.sev);
    const S = [];
    const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    const qHtml = (q) => `<div class="quote">“${esc(q.a.a)}”<small>${esc(q.f.p.label)} · ${esc(q.f.p.role)}, ${esc(q.f.p.city)} · ${q.f.scenario}</small></div>`;

    S.push(`<div class="slide cover"><div class="kicker" style="color:#FFD506">Laporan riset</div><h2>${esc(R.opts.title)}</h2><div class="lead">${esc(R.opts.sub)}<br>${o.participants} peserta${period ? ' · ' + period : ''}</div></div>`);
    S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Tentang tes</div><h2>${o.participants} outlet mencoba 10 skenario Saldo Darurat</h2>
      <div class="kpis">${kpi(o.participants, 'peserta disertakan')}${kpi(D.M.tasks.length, 'tugas (10 skenario)')}${kpi(dur(o.medSession), 'median durasi sesi')}${kpi(o.cities.length, 'kota')}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px">
        <div><b>Alur yang diuji</b><ol style="margin:8px 0 0;padding-left:20px;line-height:1.8;font-size:14px">${Object.values(C.SCENARIOS).map(x => `<li>${esc(x.title)}</li>`).join('')}</ol></div>
        <div><b>Peserta</b>${h.hbars(o.roles.map(([k, v]) => ({ label: k, v })), { lw: 110, fmt: v => String(v), color: 'var(--s7)' })}<div style="margin-top:8px"><b>Kota</b></div>${h.hbars(o.cities.slice(0, 5).map(([k, v]) => ({ label: k, v })), { lw: 110, fmt: v => String(v), color: 'var(--s7)' })}</div></div></div>`);
    S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Hasil utama</div><h2>${pct(o.success)} tugas berhasil dikerjakan mandiri, ${pct(o.successAll)} termasuk dengan bantuan</h2>
      <div class="kpis">${kpi(pct(o.success), 'berhasil mandiri')}${kpi(pct(o.successAll), 'termasuk dibantu')}${kpi(num(o.rating), 'skor kemudahan (1–5)')}${kpi(pct(o.misRate, 1), 'salah ketuk')}</div>
      <div style="transform:scale(.82);transform-origin:top left;width:122%">${h.outcomeLegend(stats.map(x => ({ counts: x })))}${h.stackRows(stats.slice(0, 16).map(s => ({ label: s.t.id + ' · ' + s.t.title, counts: s, n: s.n })))}</div></div>`);
    S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Kartu skor</div><h2>Status setiap tugas</h2>
      <table class="t"><thead><tr><th>Tugas</th><th>Status</th><th class="n">Berhasil mandiri</th><th class="n">Langsung</th><th class="n">Dibantu</th><th class="n">Diulang</th><th class="n">Median waktu</th><th class="n">Salah ketuk</th><th class="n">Skor</th></tr></thead><tbody>
      ${stats.map(s => `<tr><td><b>${s.t.id}</b> ${esc(s.t.title)}</td><td>${h.statusPill(A.grade(s))}</td><td class="n">${pct(s.success)}</td><td class="n">${pct(s.directRate)}</td><td class="n">${s.assisted || '–'}</td><td class="n">${s.restarted || '–'}</td><td class="n">${dur(s.medDur)}</td><td class="n">${pct(s.misRate, 1)}</td><td class="n">${s.t.feedback ? num(s.rating) : ''}</td></tr>`).join('')}</tbody></table></div>`);
    if (R.opts.scen) Object.keys(C.SCENARIOS).forEach(sc => {
      const ss = A.scenarioStats(D, sc); const ts = ss.ts;
      const n = ts.reduce((s, x) => s + x.n, 0); const taps = ts.reduce((s, x) => s + x.taps, 0), mis = ts.reduce((s, x) => s + x.mis, 0);
      const med = A.median(ts.map(x => x.medDur).filter(x => x != null));
      const scr = {}; ss.tids.forEach(tid => Object.values(A.screenStats(D, tid)).forEach(s => { const o2 = scr[s.id] = scr[s.id] || { id: s.id, taps: 0, mis: 0 }; o2.taps += s.taps; o2.mis += s.mis; }));
      const worst = Object.values(scr).filter(s => s.taps >= 3).sort((a, b) => b.mis / b.taps - a.mis / a.taps)[0];
      const qs = quotes.filter(q => q.f.scenario === sc).slice(0, 2);
      const fq = qs.length ? qs : incFb.filter(f => f.scenario === sc).flatMap(f => f.answers.filter(a => a.a && a.a.length > 25).map(a => ({ f, a }))).slice(0, 2);
      const fnd = findings.filter(f => (f.tasks || []).some(t => ss.tids.includes(t))).slice(0, 3);
      const g = A.grade({ n, success: ss.success, rating: ss.rating, misRate: taps ? mis / taps : 0 });
      S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">${sc} · ${esc(C.SCENARIOS[sc].stage)}</div><h2 style="display:flex;gap:12px;align-items:center">${esc(C.SCENARIOS[sc].title)} ${h.statusPill(g)}</h2>
        <div class="kpis">${kpi(pct(ss.success), 'berhasil mandiri')}${kpi(num(ss.rating), 'skor kemudahan')}${kpi(dur(med), 'median waktu')}${kpi(pct(taps ? mis / taps : null, 1), 'salah ketuk')}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:26px">
          <div>${ts.length > 1 ? h.stackRows(ts.map(x => ({ label: x.tid, counts: x, n: x.n }))) : ''}
            ${worst ? `<div style="margin-top:10px;font-size:13px"><b>Layar dengan salah ketuk tertinggi:</b> ${esc(h.scrName(worst.id))} (${pct(worst.mis / worst.taps)})</div>` : ''}
            ${fnd.length ? `<div style="margin-top:12px"><b style="font-size:13px">Temuan</b>${fnd.map(f => `<div style="margin-top:6px;font-size:13px">${h.sevPill(f.sev)} ${esc(f.title)}</div>`).join('')}</div>` : ''}</div>
          <div>${fq.map(qHtml).join('') || '<div class="muted">Belum ada kutipan.</div>'}<div style="margin-top:6px">${h.ratingDist(ss.dist)}</div></div></div></div>`);
    });
    if (R.opts.findings && findings.length) {
      for (let i = 0; i < findings.length; i += 5) S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Temuan utama${findings.length > 5 ? ` (${i / 5 + 1})` : ''}</div><h2>Masalah usabilitas, diurutkan dari yang paling parah</h2>
        <table class="t"><thead><tr><th>Keparahan</th><th>Temuan</th><th>Layar</th><th>Tugas</th><th class="n">Terdampak</th></tr></thead><tbody>
        ${findings.slice(i, i + 5).map(f => `<tr><td>${h.sevPill(f.sev)}</td><td><b>${esc(f.title)}</b><div style="color:var(--tx-2);font-size:11.5px">${esc(f.desc || '')}</div></td><td>${esc(h.scrName(f.screen || ''))}</td><td>${(f.tasks || []).join(', ')}</td><td class="n">${esc(f.affected || '')}</td></tr>`).join('')}</tbody></table></div>`);
    }
    if (R.opts.quotes && quotes.length) {
      for (let i = 0; i < quotes.length; i += 6) S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Suara peserta</div><h2>Kutipan pilihan</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 26px">${quotes.slice(i, i + 6).map(qHtml).join('')}</div></div>`);
    }
    if (R.opts.themes) {
      const tc = {}; Object.entries(tags).forEach(([k, arr]) => { if (incFb.find(f => k.startsWith(f.id + '|'))) arr.forEach(t => { tc[t] = (tc[t] || 0) + 1; }); });
      const tl = Object.entries(tc).sort((a, b) => b[1] - a[1]).slice(0, 10);
      if (tl.length) S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Tema</div><h2>Tema yang paling sering muncul di jawaban</h2><div style="max-width:720px">${h.hbars(tl.map(([t, n]) => ({ label: t, v: n })), { lw: 220, fmt: v => v + ' jawaban', color: 'var(--s1)' })}</div></div>`);
    }
    const recs = findings.filter(f => f.rec);
    if (R.opts.findings && recs.length) S.push(`<div class="slide"><div class="brandbar"></div><div class="kicker">Rekomendasi</div><h2>Langkah berikutnya</h2><ol style="font-size:15px;line-height:1.6;padding-left:22px;margin:0">${recs.slice(0, 8).map(f => `<li style="margin-bottom:6px"><b>${esc(f.rec)}</b> <span style="color:var(--tx-3);font-size:12.5px">· ${SEV_LABEL(f.sev)} · ${esc(f.title)}</span></li>`).join('')}</ol></div>`);
    return S.map((s, i) => s.replace(/<\/div>$/, `<div class="pn">${i + 1} / ${S.length}</div></div>`));
  }
  const SEV_LABEL = s => ({ 4: 'Kritis', 3: 'Mayor', 2: 'Minor', 1: 'Kosmetik' }[s]);

  function render(el, ctx) {
    const { D, helpers: h } = ctx;
    el.innerHTML = `<div class="rp-wrap"><div class="rp-side">
        <div class="card"><h3>Laporan</h3><p class="sub">Slide dibuat otomatis dari data, temuan, dan kutipan yang dipilih.</p>
          <label class="f">Judul</label><input class="inp" style="width:100%" id="rTitle" value="${h.esc(R.opts.title)}">
          <label class="f">Subjudul</label><input class="inp" style="width:100%" id="rSub" value="${h.esc(R.opts.sub)}">
          <label class="f">Isi</label>
          ${[['scen', 'Slide per skenario'], ['findings', 'Temuan & rekomendasi'], ['quotes', 'Kutipan pilihan'], ['themes', 'Tema jawaban']].map(([k, l]) => `<label class="small row" style="gap:6px;margin:4px 0"><input type="checkbox" data-opt="${k}" ${R.opts[k] ? 'checked' : ''}>${l}</label>`).join('')}
          <div class="row" style="margin-top:14px"><button class="btn pri" id="rPres">▶ Presentasi</button><button class="btn" id="rPdf">Unduh PDF</button></div>
          <p class="small muted" style="margin:8px 0 0">Unduh PDF membuka dialog cetak. Pilih "Simpan sebagai PDF".</p></div>
        <div class="card" style="margin-top:14px"><h3>Peserta dalam laporan</h3><p class="sub">${D.participants.filter(p => p.included).length} dari ${D.participants.length} disertakan. Berlaku juga untuk seluruh dashboard.</p>
          <div class="row" style="margin-bottom:8px"><button class="btn sm" id="rAll">Semua</button><button class="btn sm" id="rNone">Kosongkan</button></div>
          <div class="plist">${D.participants.map(p => `<label><input type="checkbox" data-pi="${p.sid}" ${p.included ? 'checked' : ''}><span><b>${h.esc(p.label)}</b> ${h.esc(p.outlet)}<br><span class="small muted">${h.esc(p.role)} · ${h.esc(p.city)} · ${p.done}/${p.total} berhasil</span></span></label>`).join('')}</div></div>
      </div><div class="slides" id="slides"></div></div>`;
    const draw = () => {
      const box = $('#slides'); const list = slides(ctx);
      const avail = Math.max(420, box.clientWidth || 900); const sc = Math.min(1, avail / 960);
      box.innerHTML = list.map(s => `<div class="slide-holder" style="width:${960 * sc}px;height:${540 * sc}px">${s.replace('class="slide', `style="transform:scale(${sc})" class="slide`)}</div>`).join('');
      R.cache = list;
    };
    draw();
    $('#rTitle').oninput = e => { R.opts.title = e.target.value; draw(); };
    $('#rSub').oninput = e => { R.opts.sub = e.target.value; draw(); };
    $$('[data-opt]', el).forEach(cb => cb.onchange = () => { R.opts[cb.dataset.opt] = cb.checked; draw(); });
    $$('[data-pi]', el).forEach(cb => cb.onchange = () => h.setIncluded(cb.dataset.pi, cb.checked));
    $('#rAll').onclick = async () => { await ctx.saveCfg('excluded', []); ctx.rebuild(); };
    $('#rNone').onclick = async () => { await ctx.saveCfg('excluded', D.participants.map(p => p.sid)); ctx.rebuild(); };
    $('#rPdf').onclick = () => { const box = $('#slides'); box.innerHTML = R.cache.map(s => `<div class="slide-holder">${s}</div>`).join(''); setTimeout(() => { window.print(); draw(); }, 200); };
    $('#rPres').onclick = () => present(R.cache);
  }
  function present(list) {
    let i = 0; const ov = document.createElement('div'); ov.className = 'present'; document.body.appendChild(ov);
    const show = () => { const sc = Math.min(window.innerWidth / 960, window.innerHeight / 540); ov.innerHTML = list[i].replace('class="slide', `style="transform:scale(${sc});transform-origin:center" class="slide`) + `<div class="nav">${i + 1} / ${list.length} · ← → untuk pindah · Esc untuk keluar</div>`; };
    const key = e => { if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { i = Math.min(list.length - 1, i + 1); show(); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { i = Math.max(0, i - 1); show(); } else if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', key); ov.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); };
    ov.onclick = e => { if (e.clientX > window.innerWidth / 2) { i = Math.min(list.length - 1, i + 1); } else { i = Math.max(0, i - 1); } show(); };
    document.addEventListener('keydown', key); show();
    if (ov.requestFullscreen) ov.requestFullscreen().then(() => setTimeout(show, 200)).catch(() => { });
  }
  window.UTREPORT = { render };
})();
