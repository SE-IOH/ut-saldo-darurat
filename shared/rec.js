/* Voice recording for test sessions (prototype + dashboard).
   - Records the microphone in 5-second pieces into this browser's IndexedDB, so a closed tab
     or a weak signal loses at most a few seconds.
   - Each continuous stretch is a "part". After a screen lock or app switch the recording
     restarts as a new part when the page is visible again, and the gap is logged.
   - After the session, parts are uploaded through UTSTORE (Google Drive via Apps Script).
     Without an Apps Script URL they stay on this phone, where they can be played and downloaded.
   - Format: Opus (WebM or Ogg) at 48 kbps where the browser supports it, otherwise AAC in MP4 (iPhone) at 64 kbps. Mono. */
(function (g) {
  'use strict';
  const DBN = 'ut_audio', SLICE = 5000;
  const FORMATS = [
    ['audio/webm;codecs=opus', 48000, 'webm', 'WebM / Opus'],
    ['audio/ogg;codecs=opus', 48000, 'ogg', 'Ogg / Opus'],
    ['audio/mp4;codecs=mp4a.40.2', 64000, 'm4a', 'MP4 / AAC'],
    ['audio/mp4', 64000, 'm4a', 'MP4 / AAC'],
    ['audio/webm', 48000, 'webm', 'WebM']
  ];
  const pad = (n, w) => String(n).padStart(w, '0');

  // ---------- capability checks ----------
  function supported() { return !!(g.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && g.indexedDB); }
  function format() {
    if (!g.MediaRecorder) return null;
    for (const f of FORMATS) { try { if (MediaRecorder.isTypeSupported(f[0])) return { mime: f[0], bps: f[1], ext: f[2], label: f[3] + ' · ' + Math.round(f[1] / 1000) + ' kbps' }; } catch (e) { } }
    return { mime: '', bps: 64000, ext: 'webm', label: 'Bawaan browser' };
  }
  // links opened inside chat / social apps run in their own browser, where the microphone is often blocked
  function inAppBrowser() {
    const ua = navigator.userAgent || '';
    const m = ua.match(/WhatsApp|FBAN|FBAV|Instagram|Line\/|Telegram|MicroMessenger|TikTok|musical_ly|Snapchat|; wv\)/i);
    return m ? m[0].replace(/[;\s)]/g, '').replace(/^wv$/i, 'aplikasi lain') : null;
  }
  function insecure() { return !g.isSecureContext; }
  // the page holding this one (e.g. the Claude artifact viewer) may not pass the microphone through;
  // then the browser refuses it whatever the site permission says
  function framedNoMic() {
    try { const pp = document.permissionsPolicy || document.featurePolicy; return !!(pp && pp.allowsFeature && !pp.allowsFeature('microphone')); } catch (e) { return false; }
  }
  const FRAMED_MSG = 'Prototipe ini sedang dibuka di dalam halaman Claude, yang tidak memberi akses mikrofon ke prototipe. Izin mikrofon di Chrome tidak berpengaruh di sini. Rekam suara bisa dipakai setelah prototipe dipasang di GitHub Pages.';
  function problems() {
    const out = [];
    if (framedNoMic()) out.push(FRAMED_MSG);
    if (insecure()) out.push('Halaman ini tidak dibuka lewat https, jadi mikrofon tidak bisa dipakai.');
    const ia = inAppBrowser(); if (ia) out.push(`Link ini terbuka di dalam ${ia}. Buka di browser biasa (Chrome, Safari, Samsung Internet) supaya mikrofon bisa dipakai.`);
    if (!supported()) out.push('Browser ini tidak mendukung perekaman suara. Gunakan Chrome atau Samsung Internet (Android) atau Safari (iPhone) versi terbaru.');
    return out;
  }
  function errText(e) {
    const n = e && e.name;
    if ((n === 'NotAllowedError' || n === 'SecurityError') && (framedNoMic() || g.top !== g.self)) return FRAMED_MSG;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Izin mikrofon ditolak atau diblokir. Izinkan mikrofon untuk situs ini di pengaturan browser, lalu coba lagi.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Mikrofon tidak ditemukan di perangkat ini.';
    if (n === 'NotReadableError' || n === 'AbortError') return 'Mikrofon sedang dipakai aplikasi lain (mis. perekam suara atau telepon). Tutup aplikasi itu lalu coba lagi.';
    return (e && e.message) || 'Mikrofon tidak bisa dipakai.';
  }
  const CONSTRAINTS = { audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true, autoGainControl: true } };

  // ---------- IndexedDB ----------
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('chunks')) d.createObjectStore('chunks', { keyPath: 'k' }).createIndex('pk', 'pk');
        if (!d.objectStoreNames.contains('parts')) d.createObjectStore('parts', { keyPath: 'k' }).createIndex('sid', 'sid');
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode); const s = t.objectStore(store); let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
  }
  const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const putPart = p => tx('parts', 'readwrite', s => { s.put(p); });
  const getPart = k => tx('parts', 'readonly', s => reqP(s.get(k)));
  async function allParts(sid) {
    return tx('parts', 'readonly', s => reqP(sid ? s.index('sid').getAll(sid) : s.getAll())).then(l => (l || []).sort((a, b) => a.t0 - b.t0));
  }
  async function partBlob(p) {
    const cs = await tx('chunks', 'readonly', s => reqP(s.index('pk').getAll(p.k)));
    cs.sort((a, b) => a.n - b.n);
    return new Blob(cs.map(c => c.blob), { type: (p.type || 'audio/webm').split(';')[0] });
  }
  async function dropChunks(pk) {
    const keys = await tx('chunks', 'readonly', s => reqP(s.index('pk').getAllKeys(pk)));
    if (keys && keys.length) await tx('chunks', 'readwrite', s => { keys.forEach(k => s.delete(k)); });
  }

  // ---------- recorder ----------
  const R = { busy: false, sid: null, want: false, rec: null, stream: null, part: null, n: 0, wake: null, stopping: false, listeners: [], logFn: null, lastErr: '' };
  function emit() { R.listeners.forEach(f => { try { f(state()); } catch (e) { } }); }
  function log(ev) { try { if (R.logFn) R.logFn(Object.assign({ type: 'audio' }, ev)); } catch (e) { } }
  function state() {
    return { sid: R.sid, want: R.want, recording: !!(R.rec && R.rec.state === 'recording'), part: R.part ? R.part.part : null,
      since: R.part ? R.part.t0 : null, bytes: R.part ? R.part.bytes : 0, error: R.lastErr };
  }
  async function wakeOn() { try { if (navigator.wakeLock && !R.wake && document.visibilityState === 'visible') { R.wake = await navigator.wakeLock.request('screen'); R.wake.addEventListener('release', () => { R.wake = null; }); } } catch (e) { } }
  function wakeOff() { try { if (R.wake) R.wake.release(); } catch (e) { } R.wake = null; }

  async function nextPartNo(sid) { const ps = await allParts(sid); return ps.reduce((m, p) => Math.max(m, p.part), 0) + 1; }
  function release() { try { if (R.stream) R.stream.getTracks().forEach(t => t.stop()); } catch (e) { } R.stream = null; }

  async function begin(sid, reason) {
    const f = format();
    const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    const no = await nextPartNo(sid);
    const opts = f.mime ? { mimeType: f.mime, audioBitsPerSecond: f.bps } : { audioBitsPerSecond: f.bps };
    let rec; try { rec = new MediaRecorder(stream, opts); } catch (e) { rec = new MediaRecorder(stream); }
    const part = { k: sid + '|' + pad(no, 3), sid, part: no, t0: Date.now(), t1: Date.now(), type: rec.mimeType || f.mime || 'audio/webm', bytes: 0, n: 0, state: 'recording' };
    R.stream = stream; R.rec = rec; R.part = part; R.n = 0; R.stopping = false; R.lastErr = '';
    await putPart(part);
    rec.ondataavailable = ev => {
      if (!ev.data || !ev.data.size) return;
      const n = R.n++, p = part; p.t1 = Date.now(); p.bytes += ev.data.size; p.n = R.n;
      tx('chunks', 'readwrite', s => { s.put({ k: p.k + '|' + pad(n, 5), pk: p.k, n, blob: ev.data }); }).then(() => putPart(p)).catch(e => { R.lastErr = 'Gagal menyimpan rekaman: ' + (e && e.message); emit(); });
      emit();
    };
    rec.onstop = () => {
      const p = part; p.state = 'pending'; p.t1 = Math.max(p.t1, Date.now());
      // wait for the last piece to be written before marking the part complete
      setTimeout(() => { putPart(p).then(() => { emit(); if (g.UTREC.onPartDone) g.UTREC.onPartDone(p); }); }, 400);
      log({ what: R.stopping ? 'stop' : 'interrupted', part: p.part, t0: p.t0, t1: p.t1, bytes: p.bytes });
      if (R.rec === rec) { R.rec = null; R.part = null; release(); }
      emit();
    };
    rec.onerror = e => { R.lastErr = 'Perekaman terhenti: ' + ((e && e.error && e.error.message) || 'galat'); log({ what: 'error', reason: R.lastErr }); emit(); };
    stream.getAudioTracks().forEach(t => { t.onended = () => { if (R.rec === rec && rec.state !== 'inactive') try { rec.stop(); } catch (e) { } }; });
    rec.start(SLICE);
    log({ what: 'start', part: no, t0: part.t0, mime: part.type, reason: reason || 'start' });
    wakeOn(); emit();
  }
  // start recording for a session; resolves once the microphone is on (or rejects with a readable message)
  async function start(sid) {
    const pr = problems(); if (pr.length) throw new Error(pr[0]);
    if (R.want && R.sid === sid && R.rec && R.rec.state !== 'inactive') return state();
    if (R.rec) await stop();
    R.sid = sid; R.want = true; R.busy = true;
    try { await begin(sid, 'start'); }
    catch (e) { R.want = false; R.lastErr = errText(e); log({ what: 'error', reason: R.lastErr }); emit(); throw new Error(R.lastErr); }
    finally { R.busy = false; }
    return state();
  }
  function stop() {
    R.want = false; wakeOff();
    const rec = R.rec; if (!rec || rec.state === 'inactive') { release(); emit(); return Promise.resolve(); }
    R.stopping = true;
    return new Promise(res => { const done = () => setTimeout(res, 450); rec.addEventListener('stop', done, { once: true }); try { if (rec.state === 'recording') rec.requestData(); rec.stop(); } catch (e) { done(); } });
  }
  // the browser stops the microphone when the screen locks or another app comes to the front: pick up again
  async function revive(why) {
    if (!R.want || !R.sid || R.busy) return;
    R.busy = true;
    try { await reviveInner(why); } finally { R.busy = false; }
  }
  async function reviveInner(why) {
    if (R.rec && R.rec.state === 'paused') { try { R.rec.resume(); log({ what: 'resume', part: R.part && R.part.part }); emit(); return; } catch (e) { } }
    const live = R.rec && R.rec.state === 'recording' && R.stream && R.stream.getAudioTracks().some(t => t.readyState === 'live' && !t.muted);
    if (live) { wakeOn(); return; }
    if (R.rec && R.rec.state !== 'inactive') { R.stopping = false; await new Promise(r => { R.rec.addEventListener('stop', () => setTimeout(r, 450), { once: true }); try { R.rec.stop(); } catch (e) { r(); } }); }
    try { await begin(R.sid, why || 'restart'); log({ what: 'gap', reason: why || 'restart' }); }
    catch (e) { R.lastErr = errText(e); log({ what: 'error', reason: R.lastErr }); emit(); }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => revive('kembali ke layar'), 300); });
  g.addEventListener('pageshow', () => setTimeout(() => revive('halaman dibuka lagi'), 300));
  setInterval(() => { if (R.want && document.visibilityState === 'visible') revive('mikrofon terputus'); }, 4000);

  // parts left "recording" by a closed tab are complete up to their last saved piece
  async function recover() {
    try {
      const ps = await allParts();
      for (const p of ps) if (p.state === 'recording' && !(R.part && R.part.k === p.k)) { p.state = p.bytes ? 'pending' : 'empty'; await putPart(p); }
    } catch (e) { }
  }

  // ---------- microphone check ----------
  // records `sec` seconds, reports the loudest level (0..1) live and returns a playable URL
  async function test(sec, onLevel) {
    const pr = problems(); if (pr.length) throw new Error(pr[0]);
    if (R.rec && R.rec.state !== 'inactive') throw new Error('Rekaman sesi sedang berjalan. Hentikan dulu untuk tes mikrofon.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS); } catch (e) { throw new Error(errText(e)); }
    const f = format(); const parts = []; let peak = 0, ac = null, raf = null;
    try {
      const AC = g.AudioContext || g.webkitAudioContext;
      if (AC) {
        ac = new AC(); const src = ac.createMediaStreamSource(stream); const an = ac.createAnalyser(); an.fftSize = 1024; src.connect(an);
        const buf = new Float32Array(an.fftSize);
        const loop = () => { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; const rms = Math.sqrt(s / buf.length); const lv = Math.min(1, rms * 6); peak = Math.max(peak, lv); if (onLevel) onLevel(lv); raf = requestAnimationFrame(loop); };
        loop();
      }
    } catch (e) { }
    const opts = f.mime ? { mimeType: f.mime, audioBitsPerSecond: f.bps } : {};
    let rec; try { rec = new MediaRecorder(stream, opts); } catch (e) { rec = new MediaRecorder(stream); }
    const done = new Promise(res => { rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); }; rec.onstop = res; });
    rec.start(); await new Promise(r => setTimeout(r, (sec || 3) * 1000)); rec.stop(); await done;
    stream.getTracks().forEach(t => t.stop()); if (raf) cancelAnimationFrame(raf); try { if (ac) ac.close(); } catch (e) { }
    const blob = new Blob(parts, { type: (rec.mimeType || f.mime || 'audio/webm').split(';')[0] });
    return { url: URL.createObjectURL(blob), size: blob.size, peak, label: f.label, type: rec.mimeType || f.mime };
  }

  // ---------- upload (after the session) ----------
  let uploading = false;
  async function uploadPending(onProgress) {
    const ST = g.UTSTORE;
    if (uploading || !ST || !ST.audioUpload || ST.mode() !== 'sheet') return { ok: true, skipped: true };
    uploading = true;
    try {
      const ps = (await allParts()).filter(p => (p.state === 'pending' || p.state === 'uploading' || p.state === 'failed') && p.bytes > 0);
      for (const p of ps) {
        p.state = 'uploading'; await putPart(p); emit();
        try {
          const blob = await partBlob(p);
          const r = await ST.audioUpload(p, blob, (done, total) => { p.progress = Math.round(done / total * 100); emit(); if (onProgress) onProgress(p); }, p.upload || null, up => { p.upload = up; putPart(p); });
          p.state = 'done'; p.fileId = r.fileId; p.progress = 100; delete p.upload; await putPart(p); await dropChunks(p.k);
        } catch (e) { p.state = 'failed'; p.err = e.message || String(e); await putPart(p); }
        emit();
      }
      return { ok: true };
    } finally { uploading = false; }
  }
  g.addEventListener('online', () => setTimeout(() => uploadPending(), 1500));

  // ---------- per-session summary for the moderator panel and the dashboard ----------
  async function summary() {
    const ps = await allParts(); const by = {};
    ps.forEach(p => {
      const s = by[p.sid] = by[p.sid] || { sid: p.sid, parts: 0, bytes: 0, dur: 0, states: {}, t0: p.t0 };
      s.parts++; s.bytes += p.bytes || 0; s.dur += Math.max(0, (p.t1 || p.t0) - p.t0); s.states[p.state] = (s.states[p.state] || 0) + 1;
      s.progress = p.state === 'uploading' ? p.progress || 0 : s.progress;
    });
    return Object.values(by).sort((a, b) => b.t0 - a.t0);
  }
  async function sessionBlob(sid) {
    const ps = (await allParts(sid)).filter(p => p.bytes > 0 && p.state !== 'done');
    if (!ps.length) return null;
    const bs = []; for (const p of ps) bs.push(await partBlob(p));
    return { blob: new Blob(bs, { type: bs[0].type }), parts: ps.length, ext: extOf(ps[0].type) };
  }
  // local parts for playback (dashboard on the same browser, or files kept on the phone)
  async function localParts(sid) {
    const ps = (await allParts(sid)).filter(p => p.bytes > 0 && p.state !== 'done' && p.state !== 'empty');
    return ps.map(p => ({ sid: p.sid, part: p.part, t0: p.t0, t1: p.t1, type: p.type, size: p.bytes, local: true, blob: () => partBlob(p) }));
  }
  function extOf(type) { return /mp4|aac/.test(type || '') ? 'm4a' : /ogg/.test(type || '') ? 'ogg' : 'webm'; }

  g.UTREC = {
    supported, format, inAppBrowser, problems, start, stop, revive, test, state, recover,
    uploadPending, summary, sessionBlob, localParts, allParts, partBlob, extOf,
    onChange(fn) { R.listeners.push(fn); }, setLogger(fn) { R.logFn = fn; }, onPartDone: null
  };
  if (supported()) recover();
})(window);
