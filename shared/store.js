/* Data layer shared by the prototype and the dashboard.
   Three modes, picked automatically:
   - sheet: a Google Apps Script URL is set -> data goes to the Google Sheet (GitHub Pages deployment).
   - db:    running as a Claude artifact with a shared database -> prototype and dashboard
            share data across devices for signed-in viewers (for testing before deployment).
   - local: neither -> everything stays in this browser (localStorage). */
(function (g) {
  'use strict';
  const K = { endpoint: 'ut_endpoint', queue: 'ut_queue', local: 'ut_local_db', cfgCache: 'ut_cfg_cache' };
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  // Endpoint can be baked in here before deploying, or set from the moderator / dashboard settings.
  const DEFAULT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzqjXUHJWduTpjfDspzNsHrdbMPomN_FE7CxwqjOAYZW7JVfWk7XxweAgC2nBQvuSaj/exec';
  const BATCH = 50; // events per stored batch

  function endpoint() { return ls.get(K.endpoint, '') || DEFAULT_ENDPOINT; }
  function setEndpoint(url) { ls.set(K.endpoint, (url || '').trim()); }

  // ---------- shared artifact database (only inside a Claude artifact) ----------
  let DB = null, dbTried = false;
  const dbReady = (async () => {
    try {
      if (!(g.claude && typeof g.claude.use === 'function')) return null;
      const timeout = new Promise(r => setTimeout(() => r(null), 12000));
      DB = await Promise.race([g.claude.use('db'), timeout]);
      return DB;
    } catch (e) { return null; } finally { dbTried = true; }
  })();
  function mode() { return endpoint() ? 'sheet' : (DB ? 'db' : 'local'); }
  function isLocal() { return mode() === 'local'; }
  async function ready() { if (!endpoint()) await dbReady; return mode(); }

  // ---------- local "server" ----------
  function localDb() { return ls.get(K.local, { sessions: {}, events: [], config: {} }); }
  function localSave(db) { if (!ls.set(K.local, db)) throw new Error('Penyimpanan browser penuh'); }

  async function post(body) {
    const res = await fetch(endpoint(), { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const j = await res.json();
    if (!j || j.ok !== true) throw new Error((j && j.error) || 'Gagal menyimpan');
    return j;
  }
  async function get(params) {
    const u = new URL(endpoint());
    Object.keys(params || {}).forEach(k => u.searchParams.set(k, params[k]));
    const res = await fetch(u.toString(), { redirect: 'follow' });
    const j = await res.json();
    if (!j || j.ok !== true) throw new Error((j && j.error) || 'Gagal memuat');
    return j;
  }

  // ---------- queue (offline first) ----------
  let flushing = false;
  function queue() { return ls.get(K.queue, []); }
  function pendingCount() { return queue().reduce((n, b) => n + (b.events ? b.events.length : 0) + (b.session ? 1 : 0), 0); }
  function enqueue(batch) {
    const q = queue();
    batch.bid = batch.bid || ('b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
    q.push(batch); ls.set(K.queue, q);
  }
  async function flush() {
    if (flushing) return { ok: true, pending: pendingCount() };
    flushing = true;
    try {
      await ready();
      let q = queue();
      while (q.length) {
        const batch = { bid: q[0].bid, sessions: [], events: [] };
        let n = 0, take = 0;
        for (const b of q) {
          const add = (b.events || []).length;
          if (take > 0 && n + add > BATCH) break;
          if (b.session) batch.sessions.push(b.session);
          (b.events || []).forEach(e => batch.events.push(e));
          n += add; take++;
        }
        const m = mode();
        if (m === 'local') {
          const db = localDb();
          batch.sessions.forEach(s => { db.sessions[s.sid] = Object.assign(db.sessions[s.sid] || {}, s); });
          const seen = new Set(db.events.map(e => e.id));
          batch.events.forEach(e => { if (!seen.has(e.id)) db.events.push(e); });
          localSave(db);
        } else if (m === 'db') {
          for (const s of batch.sessions) await DB.doc('ut_sessions/' + s.sid).set(JSON.parse(JSON.stringify(s)));
          for (let i = 0; i < batch.events.length; i += BATCH) {
            const evs = batch.events.slice(i, i + BATCH);
            await DB.doc('ut_batches/' + batch.bid + '_' + i).set({ sid: evs[0].sid, t: evs[0].t, events: JSON.stringify(evs) });
          }
        } else {
          await post({ action: 'append', bid: batch.bid, sessions: batch.sessions, events: batch.events });
        }
        q = queue().slice(take); ls.set(K.queue, q);
      }
      return { ok: true, pending: 0 };
    } catch (e) {
      return { ok: false, error: e.message || String(e), pending: pendingCount() };
    } finally { flushing = false; }
  }

  // ---------- reads (dashboard) ----------
  async function fetchAll() {
    const m = await ready();
    if (m === 'local') {
      const db = localDb();
      return { sessions: Object.values(db.sessions), events: db.events, config: db.config || {} };
    }
    if (m === 'db') {
      const [ss, bs, cs] = await Promise.all([DB.collection('ut_sessions').get(), DB.collection('ut_batches').get(), DB.collection('ut_config').get()]);
      const events = [];
      bs.docs.forEach(d => { try { JSON.parse(d.data().events).forEach(e => events.push(e)); } catch (e) { } });
      const config = {};
      cs.docs.forEach(d => { try { config[d.id] = JSON.parse(d.data().value); } catch (e) { } });
      return { sessions: ss.docs.map(d => Object.assign({}, d.data())), events, config };
    }
    const j = await get({ action: 'all' });
    return { sessions: j.sessions || [], events: j.events || [], config: j.config || {}, audio: j.audio || [] };
  }
  async function getConfig() {
    try {
      const m = await ready(); let cfg;
      if (m === 'local') cfg = localDb().config || {};
      else if (m === 'db') { cfg = {}; (await DB.collection('ut_config').get()).docs.forEach(d => { try { cfg[d.id] = JSON.parse(d.data().value); } catch (e) { } }); }
      else cfg = (await get({ action: 'config' })).config || {};
      ls.set(K.cfgCache, cfg); return cfg;
    } catch (e) { return ls.get(K.cfgCache, {}); }
  }
  function cachedConfig() { return ls.get(K.cfgCache, {}); }
  // Save one config key (tasks, questions, findings, tags, starred, excluded)
  async function saveConfig(key, value) {
    const m = await ready();
    if (m === 'local') { const db = localDb(); db.config = db.config || {}; db.config[key] = value; localSave(db); }
    else if (m === 'db') await DB.doc('ut_config/' + key).set({ value: JSON.stringify(value), at: Date.now() });
    else await post({ action: 'saveConfig', key: key, value: value });
    const c = cachedConfig(); c[key] = value; ls.set(K.cfgCache, c);
  }
  async function test() {
    const m = await ready();
    if (m !== 'sheet') return { ok: true, mode: m };
    const j = await get({ action: 'ping' }); return { ok: true, info: j };
  }
  // sessions for the moderator's "unfinished" list (includes ones still waiting to sync on this phone)
  async function listSessions() {
    const m = await ready(); let list;
    if (m === 'local') list = Object.values(localDb().sessions || {});
    else if (m === 'db') list = (await DB.collection('ut_sessions').get()).docs.map(d => Object.assign({}, d.data()));
    else list = (await get({ action: 'sessions' })).sessions || [];
    const by = {}; list.forEach(x => { by[x.sid] = x; });
    queue().forEach(b => { if (b.session) by[b.session.sid] = Object.assign({}, by[b.session.sid] || {}, b.session); });
    return Object.values(by);
  }
  // ---------- voice recordings (Google Drive through Apps Script) ----------
  // A part is sent in pieces so a weak signal only repeats one piece; `resume` continues an interrupted upload.
  const PIECE = 1536 * 1024;
  function b64(buf) { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  async function retry(fn, n) { let e; for (let i = 0; i < (n || 3); i++) { try { return await fn(); } catch (x) { e = x; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } } throw e; }
  async function audioUpload(part, blob, onProgress, resume, onState) {
    if (mode() !== 'sheet') throw new Error('Rekaman hanya bisa diunggah ke Google Drive lewat Apps Script');
    const total = Math.max(1, Math.ceil(blob.size / PIECE));
    let up = resume && resume.size === blob.size ? resume : null;
    if (!up) {
      const j = await retry(() => post({ action: 'audioStart', sid: part.sid, part: part.part, t0: part.t0, t1: part.t1, type: part.type, size: blob.size, pieces: total }));
      up = { id: j.uploadId, next: 0, size: blob.size }; if (onState) onState(up);
    }
    for (let i = up.next; i < total; i++) {
      const data = b64(await blob.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer());
      await retry(() => post({ action: 'audioPiece', uploadId: up.id, i, data }));
      up.next = i + 1; if (onState) onState(up); if (onProgress) onProgress(i + 1, total);
    }
    const j = await retry(() => post({ action: 'audioFinish', uploadId: up.id }));
    return { fileId: j.fileId };
  }
  // one recording part back from Drive, as a Blob the dashboard can play
  async function audioFetch(fileId) {
    const j = await get({ action: 'audio', fileId });
    const bin = atob(j.data); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return new Blob([b], { type: (j.type || 'audio/webm').split(';')[0] });
  }
  // Sessions run while this browser had no Google Sheet link are kept on the phone only.
  // Once a link is set, they can be sent to the Sheet; the server skips anything already there.
  function localOnly() {
    const db = localDb(); const sent = new Set(db.sentToSheet || []);
    const isDemo = x => /\bdemo\b/.test((x.device && x.device.ua) || '');
    const sessions = Object.values(db.sessions || {}).filter(x => !sent.has(x.sid) && !isDemo(x));
    const ids = new Set(sessions.map(x => x.sid));
    return { sessions, events: (db.events || []).filter(e => ids.has(e.sid)) };
  }
  async function pushLocal() {
    if (mode() !== 'sheet') throw new Error('Belum terhubung ke Google Sheet');
    const L = localOnly(); if (!L.sessions.length) return { sessions: 0, events: 0 };
    L.sessions.forEach(x => enqueue({ session: x }));
    for (let i = 0; i < L.events.length; i += BATCH) enqueue({ events: L.events.slice(i, i + BATCH) });
    const r = await flush();
    if (!r.ok) throw new Error(r.error);
    const db = localDb(); db.sentToSheet = (db.sentToSheet || []).concat(L.sessions.map(x => x.sid)); localSave(db);
    return { sessions: L.sessions.length, events: L.events.length };
  }
  function modeLabel() { return { sheet: 'Google Sheet', db: 'Database artifact (bersama)', local: 'Lokal (perangkat ini)' }[mode()]; }
  // Local-mode only helpers (demo data / reset)
  function localReplace(db) { localSave(db); }
  function localClear() { localStorage.removeItem(K.local); }

  g.UTSTORE = { endpoint, setEndpoint, mode, modeLabel, ready, isLocal, enqueue, flush, pendingCount, fetchAll, listSessions, getConfig, cachedConfig, saveConfig, test, audioUpload, audioFetch, localDb, localReplace, localClear, localOnly, pushLocal };
})(window);
