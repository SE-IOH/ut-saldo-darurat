// Moderator PIN gate for the moderator panel (prototype) and the dashboard.
// Keeps out people who open the public link by accident. It is not real security:
// the page's code and the Apps Script link stay readable to anyone who looks.
(function () {
  const LEN = 4;
  // PIN kept as a hash, so it isn't written out in the page source
  const HASH = '5ae3fc06';
  function h(s) { let x = 0x811c9dc5; for (const c of 'ut-pin:' + s) { x ^= c.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16).padStart(8, '0'); }
  const check = s => h(s) === HASH;

  const css = `.utpin{position:absolute;inset:0;z-index:300;background:#2E1A5C;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:inherit;padding:24px;text-align:center}
  .utpin.full{position:fixed}
  .utpin h3{margin:0 0 6px;font-size:20px;font-weight:800}.utpin p{margin:0;font-size:13px;opacity:.75;max-width:280px;line-height:18px}
  .utpin .utpd{display:flex;gap:16px;margin:28px 0 8px}.utpin .utpd i{width:14px;height:14px;border-radius:50%;border:2px solid #fff;display:block}
  .utpin .utpd i.f{background:#fff}.utpin .err{height:18px;font-size:13px;color:#FFB4C8;font-weight:700}
  .utpin.shake .utpd{animation:utpsh .35s}@keyframes utpsh{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
  .utpin .kp{display:grid;grid-template-columns:repeat(3,72px);gap:14px;margin-top:14px}
  .utpin .kp button{height:72px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;font:700 26px inherit;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
  .utpin .kp button:active{background:rgba(255,255,255,.28)}.utpin .kp button.t{background:none;font-size:14px}
  .utpin .kp button:empty{visibility:hidden}`;
  function style() { if (document.getElementById('utpinCss')) return; const s = document.createElement('style'); s.id = 'utpinCss'; s.textContent = css; document.head.appendChild(s); }

  // opts: { into (element), full (fixed overlay), title, sub, cancel (fn or null), onOk (fn) }
  function ask(opts) {
    style();
    const el = document.createElement('div'); el.className = 'utpin' + (opts.full ? ' full' : '');
    el.innerHTML = `<h3>${opts.title || 'Masukkan PIN moderator'}</h3><p>${opts.sub || ''}</p>
      <div class="utpd">${'<i></i>'.repeat(LEN)}</div><div class="err"></div>
      <div class="kp">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}
      ${opts.cancel ? '<button class="t" data-k="x">Batal</button>' : '<button></button>'}<button data-k="0">0</button><button class="t" data-k="b">Hapus</button></div>`;
    (opts.into || document.body).appendChild(el);
    let v = '';
    const dots = [...el.querySelectorAll('.utpd i')], err = el.querySelector('.err');
    const paint = () => dots.forEach((d, i) => d.classList.toggle('f', i < v.length));
    const press = k => {
      if (k === 'x') { el.remove(); document.removeEventListener('keydown', key); opts.cancel(); return; }
      if (k === 'b') { v = v.slice(0, -1); paint(); return; }
      if (v.length >= LEN) return;
      v += k; err.textContent = ''; paint();
      if (v.length === LEN) setTimeout(() => {
        if (check(v)) { el.remove(); document.removeEventListener('keydown', key); opts.onOk(); }
        else { err.textContent = 'PIN salah'; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); v = ''; paint(); }
      }, 120);
    };
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button[data-k]'); if (b) press(b.dataset.k); });
    const key = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('b'); else if (e.key === 'Escape' && opts.cancel) press('x'); };
    document.addEventListener('keydown', key);
    return el;
  }
  window.UTPIN = { ask, check };
})();
