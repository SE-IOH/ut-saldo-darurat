/* Turns raw sessions + events into usability metrics. Pure functions, no DOM. */
(function (g) {
  'use strict';
  const C = g.UTCONFIG;
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const dedupe = arr => arr.filter((x, i) => i === 0 || x !== arr[i - 1]);

  function build(raw, cfgOverrides) {
    const M = C.merged(cfgOverrides || {});
    const excluded = new Set((cfgOverrides && cfgOverrides.excluded) || []);
    const sessions = (raw.sessions || []).slice().sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0));
    // dedupe events by id
    const seen = new Set(); const evs = [];
    (raw.events || []).forEach(e => { if (e && !seen.has(e.id)) { seen.add(e.id); evs.push(e); } });
    evs.sort((a, b) => a.t - b.t || ((+String(a.id).split('-').pop()) - (+String(b.id).split('-').pop())));
    const bySid = {};
    evs.forEach(e => { (bySid[e.sid] = bySid[e.sid] || []).push(e); });
    // sessions that exist only in events (session row not synced yet)
    Object.keys(bySid).forEach(sid => { if (!sessions.find(s => s.sid === sid)) sessions.push({ sid, outlet: '(belum tersinkron)', role: '-', city: '-', moderator: '-', startedAt: bySid[sid][0].t, status: 'active' }); });

    const taskIds = M.tasks.map(t => t.id);
    const taskById = Object.fromEntries(M.tasks.map(t => [t.id, t]));
    const attempts = []; // one per (sid, tid) - the last attempt
    const feedback = [];
    const participants = sessions.map((s, i) => {
      const list = bySid[s.sid] || [];
      const att = {};
      let cur = null;
      const close = (how, e) => { if (!cur) return; cur.outcome = how; cur.end = e ? e.t : (cur.events.length ? cur.events[cur.events.length - 1].t : cur.start); if (e && e.dur) cur.dur = e.dur; cur.endScreen = e && e.screen; att[cur.tid] = cur; cur.closed = true; };
      list.forEach(e => {
        if (e.type === 'task_start') {
          if (cur && !cur.closed) close('abandon');
          cur = { sid: s.sid, tid: e.tid, scenario: e.scenario, start: e.t, events: [], explore: [] };
        } else if (cur && e.type === 'task_assist' && (e.tid === cur.tid || e.task === cur.tid)) {
          cur.assistFlag = !!e.assisted;   // moderator's tick on the "Tugas selesai" pop-up
        } else if (cur && e.task === cur.tid) {
          if (e.type === 'task_complete') close('done', e);
          else if (e.type === 'task_skip') close('skip', e);
          else if (e.type === 'task_abandon') close('abandon', e);
          else if (cur.closed) { if (e.ph === 'x') cur.explore.push(e); }
          else cur.events.push(e);
        }
        if (e.type === 'feedback' && taskById[e.tid]) feedback.push({ sid: s.sid, scenario: e.scenario, tid: e.tid, rating: e.rating, answers: e.answers || [], t: e.t, id: e.id });
      });
      if (cur && !cur.closed) close('abandon');
      // attempts at tasks that no longer exist (an earlier version of the task list) are left out
      const ats = Object.values(att).filter(a => taskById[a.tid]).map(a => finishAttempt(a, taskById[a.tid]));
      // replay and voice run on until the moderator sends the feedback (the Q&A and follow-up questions after the task)
      ats.forEach(a => {
        const f = feedback.filter(x => x.sid === s.sid && x.tid === a.tid && x.t >= a.end - 1000).sort((x, y) => x.t - y.t)[0];
        a.fb = f || null; a.replayEnd = f ? Math.max(a.end, f.t) : a.end;
      });
      ats.forEach(a => attempts.push(a));
      const fbs = feedback.filter(f => f.sid === s.sid);
      const done = ats.filter(a => a.success).length;
      const dur = (s.endedAt || (list.length ? list[list.length - 1].t : s.startedAt)) - s.startedAt;
      return Object.assign({}, s, {
        n: i + 1, label: 'P' + String(i + 1).padStart(2, '0'), included: !excluded.has(s.sid),
        attempts: ats, done, total: taskIds.length, tried: ats.length,
        rating: mean(fbs.map(f => f.rating).filter(Boolean)), dur, events: list
      });
    });
    // sessions recorded only with an earlier task list have nothing to analyse: hide them
    const oldOnly = p => !p.attempts.length && p.events.some(e => e.type === 'task_start' && !taskById[e.tid]);
    const hidden = participants.filter(oldOnly).length;
    for (let i = participants.length - 1; i >= 0; i--) if (oldOnly(participants[i])) participants.splice(i, 1);
    participants.forEach((p, i) => {
      p.n = i + 1; p.code = 'P' + String(i + 1).padStart(2, '0');
      // the participant's name is shown everywhere, with the short code to keep people with the same name apart
      p.label = p.name ? p.code + ' · ' + String(p.name).trim() : p.code;
    });
    const P = Object.fromEntries(participants.map(p => [p.sid, p]));
    attempts.forEach(a => { a.p = P[a.sid]; });
    feedback.forEach(f => { f.p = P[f.sid]; });
    for (let i = feedback.length - 1; i >= 0; i--) if (!P[feedback[i].sid]) feedback.splice(i, 1);
    return { M, participants, attempts, feedback, P, taskIds, taskById, hiddenOld: hidden };
  }

  function finishAttempt(a, task) {
    const evs = a.events;
    const screens = evs.filter(e => e.type === 'screen');
    a.path = dedupe(screens.map(e => e.screen));
    a.taps = evs.filter(e => e.type === 'tap');
    a.mis = a.taps.filter(e => e.mis).length;
    a.dur = a.dur || (a.end - a.start);
    a.resumed = evs.some(e => e.type === 'task_resume');
    // restarts ("Ulangi tugas") and giving up ("Menyerah", after which the moderator guides the participant)
    const rs = evs.filter(e => e.type === 'task_restart');
    a.restarts = rs.length;
    const gu = evs.find(e => e.type === 'task_giveup');
    a.gaveUp = !!gu; a.gaveUpAt = gu ? gu.t : null;
    a.lastStart = rs.length ? rs[rs.length - 1].t : a.start;
    a.lastDur = Math.max(0, a.end - a.lastStart);
    // reached the end screen with the wrong result (e.g. withdrew 250.000 instead of 400.000)
    a.misses = evs.filter(e => e.type === 'biz' && e.what === 'goal_not_met');
    a.done = a.outcome === 'done';
    a.assisted = a.done && (a.assistFlag != null ? a.assistFlag : a.gaveUp);
    // success = completed on their own; assisted completions are reported separately
    a.success = a.done && !a.assisted;
    const exp = task ? task.expected : [];
    a.direct = a.success && a.restarts === 0 && sameIgnoringRepeats(a.path, exp);
    a.result = a.done ? (a.assisted ? 'assisted' : a.direct ? 'direct' : 'indirect')
      : a.gaveUp ? 'gaveup' : (a.outcome === 'skip' ? 'skip' : 'abandon');
    a.lastScreen = screens.length ? screens[screens.length - 1].screen : null;
    // time on each screen
    a.screenTime = {};
    screens.forEach((e, i) => { const nx = i + 1 < screens.length ? screens[i + 1].t : a.end; a.screenTime[e.screen] = (a.screenTime[e.screen] || 0) + Math.max(0, nx - e.t); });
    return a;
  }
  function sameIgnoringRepeats(path, exp) {
    if (!exp || !exp.length) return true;
    return path.length === exp.length && path.every((s, i) => s === exp[i]);
  }

  // ---------- aggregations over included participants ----------
  function included(D) { return D.participants.filter(p => p.included); }
  function incAttempts(D, filter) { return D.attempts.filter(a => a.p && a.p.included && (!filter || filter(a))); }

  function taskStats(D, tid) {
    const at = incAttempts(D, a => a.tid === tid);
    const n = at.length;
    const c = k => at.filter(a => a.result === k).length;
    const taps = at.reduce((s, a) => s + a.taps.length, 0), mis = at.reduce((s, a) => s + a.mis, 0);
    const task = D.taskById[tid];
    const fb = D.feedback.filter(f => f.p && f.p.included && f.scenario === (task && task.scenario));
    return {
      tid, n, direct: c('direct'), indirect: c('indirect'), assisted: c('assisted'), gaveup: c('gaveup'), skip: c('skip'), abandon: c('abandon'),
      success: n ? (c('direct') + c('indirect')) / n : null, directRate: n ? c('direct') / n : null,
      successAll: n ? (c('direct') + c('indirect') + c('assisted')) / n : null,
      restarts: at.reduce((x, a) => x + a.restarts, 0), restarted: at.filter(a => a.restarts > 0).length, gaveUpN: at.filter(a => a.gaveUp).length,
      missed: at.filter(a => a.misses.length).length,
      medDur: median(at.filter(a => a.success).map(a => a.dur)), medDurAll: median(at.map(a => a.dur)),
      medLastDur: median(at.filter(a => a.success).map(a => a.lastDur)),
      taps, mis, misRate: taps ? mis / taps : null,
      rating: mean(fb.map(f => f.rating).filter(Boolean)), nRating: fb.length
    };
  }
  function scenarioStats(D, sc) {
    const tids = D.M.tasks.filter(t => t.scenario === sc).map(t => t.id);
    const ts = tids.map(t => taskStats(D, t));
    const fb = D.feedback.filter(f => f.p && f.p.included && f.scenario === sc);
    const dist = [1, 2, 3, 4, 5].map(r => fb.filter(f => f.rating === r).length);
    const n = ts.reduce((s, x) => s + x.n, 0);
    const succ = ts.reduce((s, x) => s + x.direct + x.indirect, 0);
    const all = ts.reduce((s, x) => s + x.direct + x.indirect + x.assisted, 0);
    return { sc, tids, ts, fb, dist, rating: mean(fb.map(f => f.rating).filter(Boolean)), success: n ? succ / n : null, successAll: n ? all / n : null };
  }
  function grade(st) {
    if (st.n === 0) return { k: 'na', label: 'Belum ada data' };
    const s = st.success, r = st.rating, m = st.misRate || 0;
    if (s < 0.6 || (r != null && r < 3) || m > 0.3) return { k: 'bad', label: 'Kritis' };
    if (s >= 0.8 && (r == null || r >= 4) && m <= 0.15) return { k: 'good', label: 'Baik' };
    return { k: 'warn', label: 'Perlu perhatian' };
  }
  // per-screen stats (optionally limited to one task)
  function screenStats(D, tid) {
    const at = incAttempts(D, a => !tid || a.tid === tid);
    const out = {};
    const get = id => out[id] = out[id] || { id, visits: 0, taps: 0, mis: 0, time: 0, drop: 0, next: {}, attempts: 0 };
    at.forEach(a => {
      const seenHere = new Set();
      a.events.filter(e => e.type === 'screen').forEach(e => { get(e.screen).visits++; seenHere.add(e.screen); });
      seenHere.forEach(s => get(s).attempts++);
      a.taps.forEach(t => { if (t.screen === 'push') return; const s = get(t.screen); s.taps++; if (t.mis) s.mis++; });
      Object.entries(a.screenTime).forEach(([s, ms]) => { get(s).time += ms; });
      for (let i = 0; i < a.path.length - 1; i++) { const s = get(a.path[i]); s.next[a.path[i + 1]] = (s.next[a.path[i + 1]] || 0) + 1; }
      if (!a.done && a.lastScreen) get(a.lastScreen).drop++;
    });
    Object.values(out).forEach(s => { s.misRate = s.taps ? s.mis / s.taps : 0; s.avgTime = s.visits ? s.time / s.visits : 0; s.dropRate = s.attempts ? s.drop / s.attempts : 0; });
    // "on-path" success: share of moves from this screen that follow the expected next screen
    if (tid) {
      const exp = D.taskById[tid].expected;
      Object.values(out).forEach(s => {
        const i = exp.indexOf(s.id); const tot = Object.values(s.next).reduce((x, y) => x + y, 0);
        s.onPath = i >= 0 && i < exp.length - 1 && tot ? (s.next[exp[i + 1]] || 0) / tot : null;
      });
    }
    return out;
  }
  // step-indexed flows for the expected-vs-actual chart
  function flows(D, tid, maxSteps) {
    maxSteps = maxSteps || 8;
    const at = incAttempts(D, a => a.tid === tid);
    const nodes = {}; const links = {};
    at.forEach(a => {
      let p = a.path.slice(0, maxSteps);
      const end = a.success ? '✓ Selesai' : a.result === 'assisted' ? '✓ Dibantu' : a.result === 'gaveup' ? '✕ Menyerah' : (a.result === 'skip' ? '✕ Dilewati' : '✕ Berhenti');
      p = p.concat([end]);
      p.forEach((s, i) => { const k = i + '|' + s; nodes[k] = (nodes[k] || 0) + 1; if (i) { const lk = (i - 1) + '|' + p[i - 1] + '>' + i + '|' + s; links[lk] = (links[lk] || 0) + 1; } });
    });
    return { nodes, links, n: at.length };
  }
  function topPaths(D, tid, k) {
    const at = incAttempts(D, a => a.tid === tid);
    const m = {};
    at.forEach(a => { const key = a.path.join('>'); const o = m[key] = m[key] || { path: a.path, n: 0, ok: 0, durs: [] }; o.n++; if (a.success) o.ok++; o.durs.push(a.dur); });
    return Object.values(m).sort((a, b) => b.n - a.n).slice(0, k || 6).map(o => Object.assign(o, { med: median(o.durs) }));
  }
  function overview(D) {
    const inc = included(D);
    const at = incAttempts(D);
    const taps = at.reduce((s, a) => s + a.taps.length, 0), mis = at.reduce((s, a) => s + a.mis, 0);
    const fb = D.feedback.filter(f => f.p && f.p.included);
    return {
      participants: inc.length, all: D.participants.length,
      finished: inc.filter(p => p.status === 'done').length,
      attempts: at.length, success: at.length ? at.filter(a => a.success).length / at.length : null,
      direct: at.length ? at.filter(a => a.direct).length / at.length : null,
      successAll: at.length ? at.filter(a => a.done).length / at.length : null,
      assisted: at.filter(a => a.result === 'assisted').length, gaveUp: at.filter(a => a.gaveUp).length,
      restarts: at.reduce((x, a) => x + a.restarts, 0), restarted: at.filter(a => a.restarts > 0).length,
      misRate: taps ? mis / taps : null, rating: mean(fb.map(f => f.rating).filter(Boolean)),
      medSession: median(inc.filter(p => p.status === 'done').map(p => p.dur)),
      roles: count(inc.map(p => p.role)), cities: count(inc.map(p => p.city)), moderators: count(inc.map(p => p.moderator))
    };
  }
  function count(arr) { const m = {}; arr.forEach(x => { m[x] = (m[x] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
  function tapsFor(D, screen, tid) {
    const at = incAttempts(D, a => !tid || a.tid === tid);
    const taps = []; at.forEach(a => a.taps.forEach(t => { if (t.screen === screen) taps.push(Object.assign({ p: a.p }, t)); }));
    return taps;
  }
  function screenSpecFor(D, screen, tid) {
    // a representative screen event (state + params) to render under the heatmap
    const at = incAttempts(D, a => !tid || a.tid === tid);
    for (let i = at.length - 1; i >= 0; i--) { const e = at[i].events.find(x => x.type === 'screen' && x.screen === screen); if (e) return e; }
    for (const a of D.attempts) { const e = a.events.find(x => x.type === 'screen' && x.screen === screen); if (e) return e; }
    return null;
  }
  function hitCounts(taps) {
    const m = {}; taps.forEach(t => { const k = t.hit || '(area kosong)'; const o = m[k] = m[k] || { hit: k, n: 0, mis: 0 }; o.n++; if (t.mis) o.mis++; });
    return Object.values(m).sort((a, b) => b.n - a.n);
  }

  g.UTA = { build, taskStats, scenarioStats, screenStats, flows, topPaths, overview, grade, tapsFor, screenSpecFor, hitCounts, included, incAttempts, median, mean };
})(window);
