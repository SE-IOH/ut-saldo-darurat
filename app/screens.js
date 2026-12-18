/* Screen renderers for the Saldo Darurat prototype.
   Every element a participant can use carries data-act (and data-hit = a readable label).
   Anything without data-act counts as a misclick in the dashboard. */
(function (g) {
  'use strict';
  const A = 'assets/';
  const C = g.UTCONFIG;
  const fmt = n => (Math.round(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rp = n => 'Rp' + fmt(n);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const act = (a, hit, arg) => ` data-act="${a}" data-hit="${esc(hit)}"${arg != null ? ` data-arg="${esc(arg)}"` : ''}`;
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const ICON_PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="#EC008C" stroke-width="2" stroke-linecap="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>';
  const ICON_RECEIPT = '<svg viewBox="0 0 24 24" fill="none" stroke="#EC008C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>';
  const ICON_WALLETP = '<svg viewBox="0 0 24 24" fill="none" stroke="#EC008C" stroke-width="2" stroke-linejoin="round"><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 7l10-3 1 3"/><path d="M16 13h4"/></svg>';

  function now() { const d = new Date(); return d; }
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function dstr(ts) { const d = ts ? new Date(ts) : now(); return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

  function topbar(title, opts) {
    opts = opts || {};
    const left = opts.close
      ? `<button class="back"${act('close', 'Tutup (X)')}><img src="${A}ic_cross.png" alt=""></button>`
      : `<button class="back"${act('back', 'Kembali')}><img src="${A}ic_arrow_left.png" alt=""></button>`;
    const right = opts.right || '<span class="rt"></span>';
    return `<div class="topbar">${left}<h1>${title || ''}</h1>${right}</div>`;
  }
  const page = (cls, inner) => ({ cls: 'page ' + (cls || ''), html: inner });
  function sheet(inner, opts) {
    opts = opts || {};
    const x = opts.noX ? '' : `<button class="sx"${act('close', 'Tutup (X)')}><img src="${A}ic_cross.png" alt=""></button>`;
    return { cls: 'ov', html: `<div class="backdrop"${opts.backdropAct === false ? '' : ''}></div><div class="sheet">${x}${inner}</div>` };
  }
  // "Saldo Diterima" is always bold brand pink (Figma, Dec 2026)
  const rows = list => `<div class="rows">${list.map(r => `<div class="row${r[2] ? ' b' : ''}${r[0] === 'Saldo Diterima' ? ' rcv' : ''}"><span>${r[0]}</span><span class="v">${r[1]}</span></div>`).join('')}</div>`;
  const alertBox = (txt, info) => info
    ? `<div class="alert info"><i class="ii"></i><div>${txt}</div></div>`
    : `<div class="alert"><img src="${A}ic_warn_y.png" alt=""><div>${txt}</div></div>`;
  // locked limit = limit minus the amount withdrawn; the service fee isn't counted (400.000 withdrawn > 600.000 locked).
  // Full withdrawal (1.000.000 + 10.000 fee) locks nothing (Figma W2-08).
  const lockedLimit = S => {
    if (S.status !== 'bill') return C.LIMIT;
    if (S.loanType === 'full') return 0;
    const wd = (S.history || []).filter(h => h.k === 'wd').pop();
    const amt = wd ? wd.amt : Math.round(S.billOrig / 1.01);
    return Math.max(0, C.LIMIT - amt);
  };

  // ---------------- HOME ----------------
  function sdCardHome(S) {
    if (S.status === 'offer') return `<div class="sdcard"><img class="w" src="${A}card_wallet.png" alt="">
      <div class="l1">Penawaran Khusus Outlet Terpilih</div><div class="l2">${fmt(C.LIMIT)}</div>
      <div class="l3">Dapatkan saldo darurat untuk bantu transaksi saat dibutuhkan</div>
      <button class="btn outline sm" style="width:100%"${act('go', 'Lihat Penawaran', 'sd_offer')}>Lihat Penawaran</button></div>`;
    if (S.status === 'bill') return `<div class="sdcard"><img class="w" src="${A}card_wallet.png" alt="">
      <div class="l1">Saldo Darurat</div><div class="l2">${fmt(S.sd)}</div>
      <div class="l3 y">Bisa digunakan untuk pembelian produk IM3 dan TRI</div>
      <button class="btn outline sm" style="width:100%"${act('go', 'Detail Saldo Darurat', 'sd_detail')}>Detail Saldo Darurat</button></div>`;
    return `<div class="sdcard"><img class="w" src="${A}card_wallet.png" alt="">
      <div class="l1">Limit Tersedia</div><div class="l2">${fmt(C.LIMIT)}</div>
      <div class="l3">Tarik limit saldo darurat untuk bantu transaksi saat dibutuhkan</div>
      <button class="btn outline sm" style="width:100%"${act('go', 'Tarik Limit Saldo Darurat', 'sd_withdraw')}>Tarik Limit Saldo Darurat</button></div>`;
  }
  function homeChipBody(S) {
    if (S.homeChip === 'sd') return sdCardHome(S);
    return `<div class="sdcard" style="min-height:120px;display:flex;align-items:center;justify-content:center"><div class="t12 grey">Belum ada ${S.homeChip === 'ai' ? 'rekomendasi' : 'promo'} untuk outlet Anda hari ini.</div></div>`;
  }
  const MENU8 = [['isi_paket_data', 'Isi Paket Data'], ['isi_pulsa', 'Isi Pulsa'], ['inject_voucher', 'Inject Voucher'], ['inject_sp', 'Inject SP'], ['redeem_voucher', 'Redeem Voucher'], ['esim', 'e-SIM'], ['evoucher', 'e-Voucher'], ['cek_sp', 'Cek SP & Voucher']];
  function menuTap(key, label) { return key === 'isi_pulsa' ? act('go', 'Menu ' + label, 'pulsa') : (key === 'saldo_darurat' ? act('sdmenu', 'Menu Saldo Darurat') : act('oos', 'Menu ' + label, label)); }
  function bnav(on) {
    const it = (k, l, tgt) => `<button class="${on === k ? 'on' : ''}"${act('tab', 'Tab ' + l, tgt)}><img src="${A}nav_${k}_${on === k ? 'on' : 'off'}.png" alt="">${l}</button>`;
    return `<div class="bnav">${it('home', 'Beranda', 'home')}${it('riwayat', 'Riwayat', 'riwayat')}${it('akun', 'Akun', 'akun')}</div>`;
  }
  function home(S) {
    const low = S.mobo <= 10000;
    const moboChip = S.mobo === 0 ? `<span class="chip-low fill">Isi Saldo</span>` : (low ? `<span class="chip-low">⚠ Rendah</span>` : '');
    const hlTxt = S.status === 'offer' || S.status === 'active' || S.status === 'bill' ? 'Saldo menipis? Pakai Saldo Darurat' : 'Yuk, fokus ke aktivitas sales hari ini.';
    return page('home', `
      <div class="scroll">
        <div class="hhead"><div class="blob"></div><div class="blob2"></div>
          <div class="prof"><img class="av" src="${A}avatar.png" alt=""><div class="nm"><b>Hendra Jaya</b><span>ID: 4829101</span></div>
            <button class="ic"${act('oos', 'Customer service', 'Bantuan')}><img src="${A}h_cs.png" alt=""></button>
            <button class="ic${S.unread ? ' unread' : ''}"${act('go', 'Notifikasi (lonceng)', 'notif_list')}><img src="${A}h_notif.png" alt="" style="${S.unread ? '' : 'filter:none'}"><span class="dot"></span></button></div>
          <div class="balcard">
            <div class="balrow">
              <div><div class="lbl"><img src="${A}logo_im3_small.png" alt="">Saldo MOBO</div>
                <div class="val"><span class="${low ? 'red' : ''}">${fmt(S.mobo)}</span>${moboChip}<button class="plus"${act('topup', 'Isi saldo MOBO (+)', 'mobo')}><img src="${A}ic_plus_circle.png" alt=""></button></div></div>
              <div><div class="lbl"><img src="${A}logo_3_small.png" alt="">Saldo 3Sakti</div>
                <div class="val"><span>${fmt(S.sakti)}</span><button class="plus"${act('topup', 'Isi saldo 3Sakti (+)', 'sakti')}><img src="${A}ic_plus_circle.png" alt=""></button></div></div>
            </div>
            <div class="komisi"><div><img src="${A}h_gift.png" alt=""><div><div class="k1">Komisi IM3</div><div class="k2">${fmt(S.komisiIm3)}</div></div></div>
              <div><img src="${A}h_gift.png" alt=""><div><div class="k1">Komisi TRI</div><div class="k2">${fmt(S.komisiTri)}</div></div></div></div>
          </div>
          <button class="tier" style="width:100%;text-align:left"${act('oos', 'Kartu level outlet', 'Level outlet')}><img class="tb" src="${A}tier_badge.png" alt=""><div class="tt">10 Jan - 10 Feb 2026<br>Kurang <b>280.000</b> untuk naik ke <b>Bronze</b></div><img class="tr" src="${A}tier_right.png" alt=""><img class="tc" src="${A}tier_chev.png" alt=""></button>
        </div>
        <button class="hl${S.hlOpen ? ' open' : ''}" style="width:100%;text-align:left"${act('hl', S.hlOpen ? 'Tutup panel Saldo Darurat' : 'Buka panel Saldo Darurat')}><img class="sp" src="${A}sparkle.png" alt=""><span>${S.hlOpen ? hlTxt : 'Yuk, fokus ke aktivitas sales hari ini.'}</span><img class="chev" src="${A}h_chev_down.png" alt=""></button>
        ${S.hlOpen ? `<div class="hlx"><div class="chips">
            <button class="c${S.homeChip === 'sd' ? ' on' : ''}"${act('chip', 'Chip Saldo Darurat', 'sd')}>Saldo Darurat</button>
            <button class="c${S.homeChip === 'ai' ? ' on' : ''}"${act('chip', 'Chip AI Recommendation', 'ai')}>AI Recommendation</button>
            <button class="c${S.homeChip === 'hot' ? ' on' : ''}"${act('chip', 'Chip Hot Promo', 'hot')}>Hot Promo</button></div>
          ${homeChipBody(S)}</div>` : ''}
        <div class="sec"><h3>Menu</h3><button class="more"${act('go', 'Lihat Semua menu', 'lihat_semua')}>Lihat Semua <img src="${A}ic_chev_right_pink.png" alt=""></button></div>
        <div class="mgrid">${MENU8.map(([k, l]) => `<button class="mi"${menuTap(k, l)}><img src="${A}m_${k}.png" alt="">${l}</button>`).join('')}</div>
        <div class="dots"><i></i><i></i></div>
        <div class="sec"><h3>Pengumuman & Program</h3><button class="more"${act('oos', 'Lihat Semua program', 'Pengumuman')}>Lihat Semua <img src="${A}ic_chev_right_pink.png" alt=""></button></div>
        <button class="banner"${act('oos', 'Banner promo', 'Promo')}><img src="${A}banner.png" alt=""></button>
        <div style="height:24px"></div>
      </div>
      <div class="sticky" style="padding:0;box-shadow:none;background:transparent">${bnav('home')}</div>`);
  }

  // ---------------- LIHAT SEMUA ----------------
  const MENUALL = [['isi_pulsa', 'Isi Pulsa'], ['isi_paket_data', 'Isi Paket Data'], ['inject_voucher', 'Inject Voucher'], ['inject_sp', 'Inject SP'], ['redeem_voucher', 'Redeem Voucher'], ['esim', 'e-SIM'], ['evoucher', 'e-Voucher'], ['cek_sp', 'Cek SP & Voucher'], ['cek_status', 'Cek Status Paket Data'], ['ganti_kartu', 'Ganti Kartu SIM'], ['ppob', 'PPOB'], ['topup_game', 'Top Up Game & Voucher'], ['tagging', 'Tagging'], ['reg_bio', 'Registrasi Biometrik'], ['reg_prabayar', 'Registrasi Prabayar'], ['reg_platinum', 'Registrasi Platinum'], ['info_produk', 'Info Produk'], ['cari_gerai', 'Cari Gerai & 3Store'], ['survey', 'Survey Outlet'], ['isp', 'Indosat Service Partner'], ['saldo_darurat', 'Saldo Darurat']];
  function lihatSemua() {
    return page('', `${topbar('Lihat Semua')}<div class="scroll">
      <div class="sec" style="padding-top:4px"><h3>Menu</h3><button class="more"${act('oos', 'Atur menu', 'Atur')}>Atur <img src="${A}ic_chev_right_pink.png" alt=""></button></div>
      <div class="mgrid" style="row-gap:16px;padding:0 4px">${MENUALL.map(([k, l]) => `<button class="mi s"${menuTap(k, l)}><img src="${A}ms_${k}.png" alt="">${l}</button>`).join('')}</div>
      <div style="height:24px"></div></div>`);
  }

  // ---------------- SALDO DARURAT: OFFER / TERMS / ACTIVE ----------------
  function sdOffer() {
    const b = (t, d) => `<div class="benefit"><span class="ck">${CHECK}</span><div><b>${t}</b><span>${d}</span></div></div>`;
    return page('', `${topbar('Saldo Darurat')}<div class="scroll p16">
      <div class="illu"><img src="${A}il_offer.png" alt="" style="width:170px"></div>
      <div class="center t14b" style="margin-top:12px">Penawaran khusus untuk outlet Anda</div>
      <div class="center t24" style="margin-top:8px">${fmt(C.LIMIT)}</div>
      <div class="center t12 grey" style="margin-top:8px">Saat saldo menipis, Anda bisa tarik limit ini untuk lanjut transaksi IM3 dan TRI, aktifkan Saldo Darurat Sekarang</div>
      <div class="t14b" style="margin-top:28px">Keuntungan Saldo Darurat</div>
      ${b('Bisa dipakai untuk IM3 dan TRI', 'Saldo yang ditarik masuk ke wallet Saldo Darurat.')}
      ${b('Bayar otomatis saat isi saldo', 'Tagihan dipotong dari isi ulang saldo yang memenuhi ketentuan.')}
      ${b('Limit dipakai bergantian', 'Setelah penarikan limit, sisa limit terkunci sampai tagihan lunas.')}
      <div style="height:24px"></div></div>
      <div class="sticky"><button class="btn"${act('go', 'Aktifkan Saldo Darurat', 'sd_terms')}>Aktifkan Saldo Darurat</button></div>`);
  }
  const TERMS = [
    'Limit Saldo Darurat diberikan kepada outlet terpilih berdasarkan evaluasi sistem.',
    'Setiap penarikan limit (penuh maupun sebagian) dikenakan biaya layanan.',
    'Setelah penarikan limit dilakukan, sisa limit yang belum ditarik akan dibekukan (frozen) hingga seluruh tagihan berjalan dilunasi.',
    'Saldo Darurat hanya dapat digunakan sebagai metode pembayaran produk IM3, TRI, dan voucher game di dalam iSimpel+, tidak dapat diuangkan (cash-out) dan tidak dapat ditransfer.',
    'Pelunasan dilakukan secara otomatis dengan memotong isi ulang saldo outlet berikutnya sebelum dikreditkan menjadi saldo reguler.',
    'Persetujuan ini dicatat secara elektronik (ID Pemilik, Waktu, Aplikasi) sebagai bukti sah.'];
  function sdTerms(S, P) {
    return sheet(`<div class="sbody">
      <div class="center t16">Persetujuan Outlet</div>
      <div class="rowsbox" style="margin-top:16px">${rows([['Limit Disetujui', '<b>' + fmt(C.LIMIT) + '</b>'], ['Metode Pelunasan', 'Potong otomatis<br>saat isi ulang Saldo']])}</div>
      <div class="terms"><h4>Syarat & Ketentuan Saldo Darurat</h4>${TERMS.map((t, i) => `<p>${i + 1}. ${t}</p>`).join('')}</div>
      <button class="agree" style="text-align:left"${act('agree', 'Centang persetujuan')}><span class="cb${P.agree ? ' on' : ''}">${CHECK}</span><span>Saya menyetujui aktivasi Saldo Darurat beserta seluruh Syarat & Ketentuan yang berlaku.</span></button>
      </div>
      <div style="padding-top:12px"><button class="btn"${P.agree ? '' : ' disabled'}${act('activate', 'Setujui & Aktivasi')}>Setujui & Aktivasi</button></div>`);
  }
  function sdActive() {
    return sheet(`<div class="illu"><img src="${A}il_active.png" alt="" style="width:208px"></div>
      <div class="center t20" style="margin-top:8px">Saldo Darurat Aktif!</div>
      <div class="center t14" style="margin-top:8px">Limit sebesar ${fmt(C.LIMIT)} kini tersedia dan siap ditarik kapan saja saat outlet membutuhkan tambahan saldo.</div>
      <div class="btns" style="margin-top:24px"><button class="btn"${act('withdrawNow', 'Tarik Limit Sekarang')}>Tarik Limit Sekarang</button>
      <button class="btn soft"${act('home', 'Nanti Saja')}>Nanti Saja</button></div>`, { closeHome: true });
  }

  // ---------------- PIN + PROCESSING ----------------
  function pin(S, P) {
    const d = P.digits || '';
    const boxes = Array.from({ length: 6 }, (_, i) => `<i class="${i < d.length ? 'f' : (i === d.length ? 'cur' : '')}"></i>`).join('');
    return sheet(`<div class="center t20">Masukkan PIN</div><div class="center t12 grey" style="margin-top:8px">Silakan masukkan 6 digit PIN</div>
      <button class="pinbox" style="width:100%"${act('pinfocus', 'Kotak PIN')}>${boxes}</button>
      <input class="pinin" id="pinin" type="tel" inputmode="numeric" autocomplete="off" maxlength="6" value="">
      <div class="center t12 grey">Lupa PIN? <button class="pinktx t12b"${act('oos', 'Reset PIN', 'Reset PIN')}>Reset PIN</button></div>
      <div style="margin-top:20px"><button class="btn"${d.length ? '' : ' disabled'}${act('pinsubmit', 'Kirim PIN')}>Kirim</button></div>
      <div class="kp">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map(k => k === '' ? '<span></span>'
        : `<button${act('pinkey', k === 'del' ? 'Keypad hapus' : 'Keypad angka', k)}>${k === 'del' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h11v14H9l-6-7z"/><path d="M13 9.5l5 5M18 9.5l-5 5"/></svg>' : k}</button>`).join('')}</div>`);
  }
  function processing() {
    return sheet(`<div class="mem"><div class="mbars" aria-hidden="true"><i></i><i></i><i></i></div><div class="t20" style="margin-top:14px">Memproses</div>
      <div class="t12 grey center" style="margin-top:8px">Harap tunggu sementara kami memproses<br>transaksi Anda</div></div>`, { noX: true });
  }

  // ---------------- WITHDRAW ----------------
  function wdCalc(amt) {
    amt = amt || 0;
    // 1% fee added on top of the amount withdrawn; the full withdrawal is 1.000.000 + 10.000 fee
    const fee = Math.round(amt * 0.01);
    return { amt, fee: amt ? fee : 0, total: amt ? amt + fee : 0, over: amt > C.LIMIT };
  }
  function sdWithdraw(S, P) {
    const c = wdCalc(P.amt);
    const pc = [[25, 250000], [50, 500000], [100, 1000000]];
    return page('', `${topbar('Saldo Darurat')}<div class="scroll p16">
      <div class="sdhead"><div class="lim"><div><div class="t12">Limit tersedia</div><div class="t24" style="margin-top:4px">${fmt(C.LIMIT)}</div></div><img src="${A}card_wallet.png" alt="" style="width:44px"></div>
      <div class="t10 warnact" style="margin-top:6px">Pilih nominal yang ingin ditarik ke Saldo Darurat.</div></div>
      <div class="t14b" style="margin-top:20px">Nominal yang akan ditarik</div>
      <div class="pct">${pc.map(([p, v]) => `<button class="${P.amt === v && P.pct === p ? 'on' : ''}"${act('wdpct', 'Pilih ' + p + '%', p + ':' + v)}><b>${p}%</b><span>${fmt(v)}</span></button>`).join('')}</div>
      <div class="lbl12">Atau masukkan nominal lain</div>
      <div class="inp${c.over ? ' err' : ''}" data-act="wdfocus" data-hit="Kolom nominal"><input id="wdamt" type="tel" inputmode="numeric" placeholder="Masukkan nominal" value="${P.amt ? fmt(P.amt) : ''}" autocomplete="off"></div>
      ${c.over ? '<div class="errtx">Melebihi limit tersedia</div>' : ''}
      <div class="rowsbox" style="margin-top:16px">${rows([['Biaya layanan', fmt(c.over ? 0 : c.fee)], ['Saldo yang diterima', fmt(c.over ? 0 : c.amt)], ['Total Tagihan', fmt(c.over ? 0 : c.total), 1]])}</div>
      <div style="margin-top:16px">${alertBox('Setelah saldo ditarik, sisa limit akan terkunci sampai tagihan lunas.', true)}</div>
      <div style="height:24px"></div></div>
      <div class="sticky"><button class="btn"${c.amt > 0 && !c.over ? '' : ' disabled'}${act('wdnext', 'Tarik Limit Sekarang')}>Tarik Limit Sekarang</button></div>`);
  }
  function wdConfirm(S, P) {
    const c = wdCalc(P.amt);
    return sheet(`<div class="center t16">Konfirmasi Penarikan</div><div class="center t12 grey" style="margin-top:6px">Pastikan nominal sebelum melanjutkan.</div>
      <div class="rowsbox" style="margin-top:16px">${rows([['Nominal tarik limit', fmt(c.amt)], ['Biaya layanan', fmt(c.fee)], ['Saldo yang diterima', fmt(c.amt)], ['Total Tagihan', fmt(c.total), 1]])}</div>
      <div style="margin-top:12px">${alertBox('Setelah saldo limit ditarik, sisa limit akan terkunci sampai tagihan lunas. Pelunasan akan dipotong otomatis dari isi ulang saldo berikutnya.', true)}</div>
      <div class="btns" style="margin-top:20px"><button class="btn"${act('wdconfirm', 'Lanjutkan')}>Lanjutkan</button><button class="btn soft"${act('close', 'Batal')}>Batal</button></div>`);
  }
  function wdSuccess(S, P) {
    return page('succ', `${topbar('', { close: true })}<div class="scroll p16">
      <div class="illu"><img src="${A}il_success.png" alt=""></div>
      <div class="center t20">Tarik Limit Berhasil</div><div class="center t12 grey" style="margin-top:4px">TID • ABC12341234</div>
      <div class="rowsbox" style="margin-top:20px">${rows([['Tanggal', dstr(P.ts)], ['Nominal Tarik Limit', fmt(P.amt)], ['Biaya layanan', fmt(P.fee)], ['Total Tagihan', fmt(P.amt + P.fee), 1]])}</div>
      <div style="height:24px"></div></div>
      <div class="sticky" style="box-shadow:none"><div class="btns"><button class="btn"${act('home', 'Tutup')}>Tutup</button>
      <button class="btn outline"${act('go', 'Riwayat Saldo Darurat', 'sd_detail')}><img src="${A}ic_clipboard.png" alt="" style="width:18px;height:18px;filter:invert(17%) sepia(97%) saturate(5000%) hue-rotate(312deg)">Riwayat Saldo Darurat</button></div></div>`);
  }

  // ---------------- SALDO DARURAT DETAIL + HISTORY ----------------
  function txItem(h, i) {
    let icon, title, l2, right, rcls, extra = '';
    if (h.k === 'wd') { icon = `<img src="${A}tx_wallet.png" alt="">`; title = 'Tarik Limit'; l2 = fmt(h.amt); right = '+' + fmt(h.val); rcls = 'pos'; }
    else if (h.k === 'pulsa') { icon = ICON_PHONE; title = 'Isi Pulsa'; l2 = 'PULSA ' + fmt(h.amt); right = '-' + fmt(h.val); rcls = 'neg'; extra = '<div class="c">TRX 6285648424009<br>TID LDKAPWDKAWPKGAS6</div>'; }
    else { icon = ICON_RECEIPT; title = 'Pembayaran Saldo Darurat'; l2 = fmt(h.val); right = fmt(h.val); rcls = ''; }
    return `<button class="tx"${act('txd', 'Item riwayat: ' + title, i)}><span class="ti">${icon}</span><div class="tm">
      <div class="a"><span>${title}</span><span class="tag">SUKSES</span></div>
      <div class="b"><span>${l2}</span><b class="${rcls}">${right}</b></div>${extra}<div class="c">${dstr(h.ts)}</div></div></button>`;
  }
  function historyList(S) {
    const hs = S.history.map((h, i) => [h, i]).reverse();
    if (!hs.length) return '<div class="t12 grey center" style="padding:30px 0">Belum ada transaksi</div>';
    return `<div class="txl">${hs.map(([h, i]) => txItem(h, i)).join('')}</div>`;
  }
  function riwayatBlock(S) {
    return `<div class="t16" style="margin:24px 0 16px">Riwayat Saldo Darurat</div>
      <div class="search"${act('oos', 'Cari riwayat', 'Pencarian')}><img src="${A}ic_search.png" alt="">Nomor/Produk/Harga</div>
      <div class="tabs"><button class="tb"${act('oos', 'Filter riwayat', 'Filter')}><img src="${A}ic_filter.png" alt=""></button><button class="tb on"${act('noop', 'Tab Hari Ini')}>Hari Ini</button><button class="tb"${act('noop', 'Tab Minggu Ini')}>Minggu Ini</button><button class="tb"${act('noop', 'Tab Bulan Ini')}>Bulan Ini</button></div>
      ${historyList(S)}`;
  }
  function sdDetail(S) {
    let head;
    if (S.status === 'bill') {
      head = `<div class="sdhead"><div class="top"><div><div class="t14">Saldo Darurat</div><div class="t24">${fmt(S.sd)}</div></div>
        <button class="btn outline sm"${act('topup', 'Bayar Tagihan', 'mobo')}>Bayar Tagihan</button></div>
        <div class="t10 warnact" style="margin-top:4px">Bisa digunakan untuk pembelian produk IM3, TRI, dan voucher game</div>
        <div class="mini"><div><img src="${A}ic_lock_c.png" alt=""><div><div class="t12 grey">Limit Terkunci</div><div class="t12b">${fmt(lockedLimit(S))}</div></div></div>
        <div><img src="${A}ic_bill_c.png" alt=""><div><div class="t12 grey">Sisa Tagihan</div><div class="t12b">${fmt(S.bill)}</div></div></div></div></div>
        <div style="margin-top:12px">${alertBox(S.loanType === 'full'
          ? (S.bill < S.billOrig ? `Limit tidak bisa ditarik sampai sisa tagihan ${fmt(S.bill)} lunas lewat isi ulang saldo` : `Lunasi tagihan ${fmt(S.bill)} lewat isi ulang saldo untuk membuka limit.`)
          : (S.bill < S.billOrig ? `Sisa limit tidak bisa ditarik sampai sisa tagihan ${fmt(S.bill)} lunas lewat isi ulang saldo` : `Lunasi tagihan ${fmt(S.bill)} lewat isi ulang saldo untuk membuka sisa limit.`))}</div>`;
    } else {
      head = `<div class="sdhead"><div class="top"><div><div class="t14">Limit Tersedia</div><div class="t24">${fmt(C.LIMIT)}</div></div>
        <button class="btn outline sm"${act('go', 'Tarik Limit', 'sd_withdraw')}>Tarik Limit</button></div>
        <div class="t10 warnact" style="margin-top:4px">Dapatkan saldo darurat untuk bantu transaksi saat dibutuhkan</div>
        ${S.sd > 0 ? `<div class="mini"><div><img src="${A}ic_bill_c.png" alt=""><div><div class="t12 grey">Saldo Darurat</div><div class="t12b">${fmt(S.sd)}</div></div></div><div><img src="${A}ic_lock_c.png" alt=""><div><div class="t12 grey">Sisa Tagihan</div><div class="t12b">0</div></div></div></div>` : ''}</div>`;
    }
    return page('', `${topbar('Saldo Darurat')}<div class="scroll p16">${head}${riwayatBlock(S)}<div style="height:24px"></div></div>`);
  }
  function txDetail(S, P) {
    const h = S.history[P.i] || {};
    let r;
    if (h.k === 'wd') r = [['Tipe Transaksi', 'Tarik Limit Saldo Darurat'], ['Nominal', fmt(h.amt)]];
    else if (h.k === 'pulsa') r = [['Tipe Transaksi', 'Isi Pulsa'], ['Nominal', 'PULSA ' + fmt(h.amt)]];
    else r = [['Tipe Transaksi', 'Pembayaran Saldo Darurat'], ['Nominal Isi Ulang Saldo', fmt(h.amt)]];
    let r2;
    if (h.k === 'wd') r2 = [['Biaya layanan', fmt(h.val - h.amt)], ['Saldo yang diterima', fmt(h.amt)], ['Total Tagihan', fmt(h.val)]];
    else if (h.k === 'pulsa') r2 = [['Dari Saldo MOBO', fmt(h.amt - h.val)], ['Dari Saldo Darurat', fmt(h.val)]];
    else r2 = [['Potongan Tagihan', fmt(h.val)], ['Saldo Diterima', fmt(h.amt - h.val)], ['Sisa Tagihan', fmt(h.billAfter || 0)]];
    return page('', `${topbar('Detail Transaksi')}<div class="scroll p16">
      <div class="rowsbox">${rows([['Status Transaksi', '<span class="tag">SUKSES</span>'], ['TID', 'LDKAPWDKAWPKGAS6'], ['Tanggal/Waktu', dstr(h.ts)]].concat(r))}</div>
      <div class="rowsbox" style="margin-top:12px">${rows(r2)}</div></div>`);
  }

  // ---------------- ISI PULSA ----------------
  // grid once a number is typed (Figma T1-03): nominal, MOBO price, struck price
  const NOMS = [[20000, 20000], [50000, 50000, 52000], [100000, 100000], [150000, 150000], [200000, 200000], [300000, 300000]];
  const LASTNOM = [5000, 6750];
  // grid before a number is typed (Figma T1-02)
  const NOMS0 = [5000, 10000, 15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000];
  function pulsaSplit(S, price, wallet) {
    if (wallet === 'komisi') return { mobo: 0, sd: 0, kom: price, ok: S.komisiIm3 >= price };
    const fm = Math.min(S.mobo, price); const fs = price - fm;
    const sdOk = S.status !== 'offer' && S.sd >= fs;
    return { mobo: fm, sd: fs, kom: 0, ok: fs === 0 || sdOk };
  }
  function pulsa(S, P) {
    const phoneOk = (P.phone || '').replace(/\D/g, '').length > 0;
    const nom = P.last ? LASTNOM : NOMS.find(n => n[0] === P.nom);
    const w = P.wallet || 'mobo';
    // Saldo Darurat shows under Saldo MOBO when MOBO alone can't pay (Figma T1-03/T2-03/T2-04)
    const sdOn = S.status !== 'offer' && S.sd > 0 && (S.mobo === 0 || (nom && S.mobo < nom[1]));
    const wbar = w === 'komisi'
      ? `<div class="wbar"><button class="w1" style="width:100%"${act('go', 'Pilih wallet', 'pay_method')}><img class="lg" src="${A}logo_im3_small.png" alt=""><span>Komisi IM3</span><b>${fmt(S.komisiIm3)}</b><img class="c" src="${A}ic_chev_right.png" alt=""></button></div>`
      : `<div class="wbar"><button class="w1" style="width:100%"${act('go', 'Pilih wallet', 'pay_method')}><img class="lg" src="${A}logo_im3_small.png" alt=""><span>Saldo MOBO</span><b>${fmt(S.mobo)}</b><img class="c" src="${A}ic_chev_right.png" alt=""></button>
         ${sdOn ? `<button class="w2" style="width:100%"${act('go', 'Baris Saldo Darurat', 'pay_method')}><img src="${A}ic_wallet_outline.png" alt=""><span>Saldo Darurat</span><b>${fmt(S.sd)}</b></button>` : ''}</div>`;
    const can = phoneOk && nom;
    return page('', `${topbar('Isi Pulsa')}<div class="scroll p16">
      <div class="t16" style="margin-top:4px">Nomor Penerima</div>
      <div class="phone-inp" style="margin-top:12px"><div class="inp" data-act="phfocus" data-hit="Kolom nomor penerima">${phoneOk ? `<img class="lg" src="${A}logo_im3_small.png" alt="">` : ''}<input id="phone" type="tel" inputmode="numeric" placeholder="Masukkan Nomor Penerima" value="${esc(P.phone || '')}" autocomplete="off">${P.phone ? `<button class="x"${act('phclear', 'Hapus nomor')}><img src="${A}ic_xcircle.png" alt="" style="width:20px"></button>` : ''}</div>
        <button class="ib"${act('oos', 'Buka kontak', 'Kontak')}><img src="${A}ic_contact.png" alt=""></button></div>
      <div class="t16" style="margin-top:24px">Pilih Nominal</div>
      <div class="searchrow" style="margin-top:12px"><div class="inp"${act('oos', 'Cari nominal', 'Cari nominal')}>Cari Nominal<span style="flex:1"></span><img src="${A}ic_search2.png" alt=""></div><button class="rb"${act('oos', 'Urutkan nominal', 'Urutkan')}><img src="${A}ic_sort.png" alt=""></button></div>
      ${phoneOk ? `<div class="last"><div class="lt"><img src="${A}ic_star_box.png" alt="">Isi Ulang Terakhir</div><button class="nom${P.last ? ' on' : ''}" style="width:100%"${act('nom', 'Nominal 5.000 (terakhir)', '5000:last')}><b>5.000</b><span><em>6.750</em> MOBO</span></button></div>
      <div class="sep">Atau pilih nominal lainnya</div>
      <div class="ngrid">${NOMS.map(n => `<button class="nom${P.nom === n[0] && !P.last ? ' on' : ''}"${act('nom', 'Nominal ' + fmt(n[0]), n[0])}><span class="corner">${CHECK}</span><b>${fmt(n[0])}</b><span><em>${fmt(n[1])}</em> MOBO${n[2] ? `<br><em style="color:var(--red);font-size:10px">4%</em> <s style="color:var(--grey)">${fmt(n[2])} MOBO</s>` : ''}</span></button>`).join('')}</div>`
      : `<div class="ngrid">${NOMS0.map(n => `<button class="nom c"${act('nom0', 'Nominal ' + fmt(n) + ' (nomor belum diisi)', n)}><b>${fmt(n)}</b></button>`).join('')}</div>`}
      <div style="height:24px"></div></div>
      ${phoneOk ? `<div class="sticky">${wbar}
        <div class="paybar"><div class="tot">Total<b>${nom ? fmt(nom[1]) : '-'}</b></div><button class="btn"${can ? '' : ' disabled'}${act('pulsapay', 'Bayar')}>Bayar</button></div></div>` : ''}`);
  }
  function payMethod(S, P) {
    const w = P.wallet || 'mobo';
    const sdOn = S.status !== 'offer';
    const low = S.mobo <= 10000;
    const lowChip = S.mobo > 0 && low;
    return page('', `${topbar('Metode Pembayaran')}<div class="scroll p16">
      <div class="pmg${w !== 'komisi' ? ' on' : ''}">
        <button class="pm"${act('wallet', 'Pilih Saldo MOBO', 'mobo')}><img class="lg" src="${A}logo_im3_small.png" alt=""><span>Saldo MOBO</span><b class="${lowChip ? 'red' : ''}">${fmt(S.mobo)}${lowChip ? '<span class="chip-low" style="display:flex;margin:4px 0 0 auto;width:max-content">⚠ Rendah</span>' : ''}</b></button>
        ${sdOn && S.sd > 0 ? `<button class="pmsd"${act('wallet', 'Baris Saldo Darurat (metode)', 'mobo')}><img src="${A}ic_wallet_outline.png" alt=""><span>Saldo Darurat</span><b>${fmt(S.sd)}</b></button>` : ''}
      </div>
      <button class="pm${w === 'komisi' ? ' on' : ''}" style="margin-top:12px"${act('wallet', 'Pilih Komisi IM3', 'komisi')}><img class="lg" src="${A}h_gift.png" alt="" style="height:18px"><span>Komisi IM3</span><b>${fmt(S.komisiIm3)}</b></button>
      </div>`);
  }
  function pulsaConfirm(S, P) {
    const price = P.price || P.nom; const sp = pulsaSplit(S, price, P.wallet);
    const wl = P.wallet === 'komisi' ? 'Komisi IM3' : (sp.sd > 0 ? `<img src="${A}logo_im3_small.png" style="height:10px;display:inline">&nbsp;Saldo MOBO<br><img src="${A}ic_wallet_outline.png" style="height:12px;display:inline">&nbsp;Saldo Darurat` : 'Saldo MOBO');
    const r2 = P.wallet === 'komisi' ? [['Dari Komisi IM3', fmt(price)]] : [['Dari Saldo MOBO', fmt(sp.mobo)], ['Dari Saldo Darurat', fmt(sp.sd)]];
    return sheet(`<div class="sbody"><div class="center t16">Konfirmasi Isi Pulsa</div><div class="center t12 grey" style="margin-top:6px">Periksa rincian transaksi Anda di bawah ini.</div>
      <div class="rowsbox" style="margin-top:14px">${rows([['Nomor Pelanggan', (P.phone || '').replace(/\D/g, '')], ['Nominal Isi Pulsa', fmt(P.nom)], ['Nomor Outlet', '085612345678'], ['Wallet', wl], ['Harga', fmt(price), 1]])}</div>
      <div class="rowsbox" style="margin-top:12px">${rows(r2)}</div>
      <div class="t10 grey center" style="margin-top:12px">Ini adalah halaman konfirmasi akhir, tekan tombol di bawah untuk memproses pembayaran.</div></div>
      <div style="margin-top:12px"><button class="btn"${act('pulsaconfirm', 'Bayar (konfirmasi)')}>Bayar</button></div>`);
  }
  function pulsaSuccess(S, P) {
    const r2 = P.wallet === 'komisi' ? [['Dari Komisi IM3', fmt(P.price)]] : [['Dari Saldo MOBO', fmt(P.mobo)], ['Dari Saldo Darurat', fmt(P.sd)]];
    return page('succ', `${topbar('', { close: true })}<div class="scroll p16">
      <div class="illu"><img src="${A}il_success.png" alt=""></div>
      <div class="center t20">Isi Pulsa Berhasil</div><div class="center t12 grey" style="margin-top:4px">TID • ABC12341234</div>
      <div class="rowsbox" style="margin-top:20px">${rows([['Tanggal', dstr(P.ts)], ['Nomor Pelanggan', P.phone], ['Nominal Isi Pulsa', fmt(P.nom || P.price)], ['Nomor Outlet', '085612345678'], ['Wallet', P.wallet === 'komisi' ? 'Komisi IM3' : (P.sd > 0 ? 'Saldo MOBO<br>Saldo Darurat' : 'Saldo MOBO')], ['Harga', fmt(P.price), 1]])}</div>
      <div class="rowsbox" style="margin-top:12px">${rows(r2)}</div>
      ${P.wallet !== 'komisi' && S.status !== 'offer' ? `<div class="rowsbox" style="margin-top:12px">${rows([['Sisa Saldo Darurat', fmt(S.sd)]])}</div>` : ''}
      <div style="height:24px"></div></div>
      <div class="sticky" style="box-shadow:none"><div class="btns"><button class="btn"${act('home', 'Tutup')}>Tutup</button>
      <button class="btn outline"${act('tab', 'Riwayat Transaksi', 'riwayat')}>Riwayat Transaksi</button></div></div>`);
  }

  // ---------------- ISI ULANG SALDO ----------------
  const TNOMS = [50000, 100000, 250000, 500000, 750000, 1000000]; // Figma R1-03; each R task can carry its own list (S.tnoms)
  const BANKS = [['bca', 'BCA Virtual Account'], ['mandiri', 'Mandiri Virtual Account'], ['bri', 'BRI Virtual Account'], ['bni', 'BNI Virtual Account']];
  const bankName = k => (BANKS.find(b => b[0] === k) || BANKS[0])[1];
  const bankLogo = k => k === 'bca' || !k ? `<img class="lg" src="${A}logo_bca.png" alt="">` : `<span style="font-size:9px;font-weight:900;color:#1E4E9C;width:30px">${k.toUpperCase()}</span>`;
  function topup(S, P) {
    const w = P.wallet || 'mobo';
    const wc = (k, lg, name, val) => `<button class="wc${w === k ? ' on' : ''}"${act('twallet', 'Pilih wallet ' + name, k)}><span class="corner">${CHECK}</span>
      <div class="h"><img src="${A}${lg}" alt="">${name}</div><div class="v">${fmt(val)}<img src="${A}ic_plus_circle.png" alt=""></div>
      <div class="l">Limit</div><div class="lv">5.000.000</div><div class="d"><b>${k === 'mobo' ? '11' : '26'} Hari</b> (Reset 0 hari)</div></button>`;
    return page('', `${topbar('Isi Ulang Saldo', { right: `<button class="rt"${act('oos', 'Riwayat isi ulang', 'Riwayat isi ulang')}><img src="${A}ic_clipboard.png" alt=""></button>` })}<div class="scroll p16">
      <div class="t16">Wallet</div>
      <div class="wcards" style="margin-top:12px">${wc('mobo', 'logo_im3_small.png', 'Saldo MOBO', S.mobo)}${wc('sakti', 'logo_3_small.png', 'Saldo 3Sakti', S.sakti)}</div>
      ${S.status === 'bill' ? `<div style="margin-top:12px">${alertBox('Pengisian saldo ini akan terpotong tagihan Saldo Darurat sebesar ' + fmt(S.bill))}</div>` : ''}
      <div class="t16" style="margin-top:20px">Pilih Nominal</div>
      <div class="searchrow" style="margin-top:12px"><div class="inp"${act('oos', 'Cari nominal', 'Cari nominal')}>Cari Nominal<span style="flex:1"></span><img src="${A}ic_search2.png" alt=""></div><button class="rb"${act('oos', 'Urutkan nominal', 'Urutkan')}><img src="${A}ic_sort.png" alt=""></button></div>
      <div class="last"><div class="lt"><img src="${A}ic_star_box.png" alt="">Isi Ulang Terakhir</div><button class="nom c${P.nom === 50000 && P.last ? ' on' : ''}" style="width:100%"${act('tnom', 'Nominal 50.000 (terakhir)', '50000:last')}><b>50.000</b></button></div>
      <div class="sep">Atau pilih nominal lainnya</div>
      <div class="ngrid">${(S.tnoms || TNOMS).map(n => `<button class="nom c${P.nom === n && !P.last ? ' on' : ''}"${act('tnom', 'Nominal ' + fmt(n), n)}><span class="corner">${CHECK}</span><b>${fmt(n)}</b></button>`).join('')}</div>
      <div style="height:24px"></div></div>
      <div class="sticky"><button class="vabar"${act('go', 'Pilih metode pembayaran', 'topup_method')}>${bankLogo(P.bank || 'bca')}<span>${bankName(P.bank || 'bca')}</span><img class="c" src="${A}ic_chev_right.png" alt=""></button>
        <div class="paybar"><div class="tot" style="width:110px">Total<b>${P.nom ? rp(P.nom + ADMIN) : '-'}</b></div><button class="btn"${P.nom ? '' : ' disabled'}${act('topupnext', 'Isi Ulang Saldo')}>Isi Ulang Saldo</button></div></div>`);
  }
  function topupMethod(S, P) {
    const b = P.bank || 'bca';
    return sheet(`<div class="t16" style="margin-bottom:6px">Metode Pembayaran</div><div class="t12 grey" style="margin-bottom:14px">Virtual Account</div>
      ${BANKS.map(([k, n]) => `<button class="pm${b === k ? ' on' : ''}"${act('bank', 'Pilih ' + n, k)}>${bankLogo(k)}<span>${n}</span></button>`).join('')}`);
  }
  const ADMIN = 2500; // admin fee for paying a top-up by Virtual Account (added to what the outlet pays, not taken from the balance)
  function topupSplit(S, nom) { const pay = S.status === 'bill' ? Math.min(nom, S.bill) : 0; return { pay, recv: nom - pay }; }
  function topupConfirm(S, P) {
    const sp = topupSplit(S, P.nom);
    const wname = (P.wallet || 'mobo') === 'mobo' ? 'Saldo MOBO' : 'Saldo 3Sakti';
    return sheet(`<div class="sbody"><div class="center t16">Konfirmasi Isi Ulang Saldo</div><div class="center t12 grey" style="margin-top:6px">Periksa rincian transaksi Anda di bawah ini.</div>
      <div class="rowsbox" style="margin-top:14px">${rows([['Wallet', wname], ['Nominal Isi Ulang Saldo', fmt(P.nom)], ['Harga', rp(P.nom)], ['Biaya Admin', rp(ADMIN)], ['Total', rp(P.nom + ADMIN), 1]])}</div>
      ${S.status === 'bill' ? `<div class="rowsbox" style="margin-top:12px">${rows([['Potongan Tagihan', fmt(sp.pay)], ['Saldo Diterima', fmt(sp.recv), 1]])}</div>` : ''}
      <div class="rowsbox" style="margin-top:12px">${rows([['Metode Pembayaran', bankName(P.bank || 'bca')]])}</div>
      ${S.status === 'bill' ? `<div style="margin-top:12px">${alertBox('Isi ulang ini akan dipakai untuk bayar tagihan Saldo Darurat sebesar ' + fmt(sp.pay))}</div>` : ''}
      <div class="t10 grey center" style="margin-top:12px">Ini adalah halaman konfirmasi akhir, tekan tombol di bawah untuk memproses pembayaran.</div></div>
      <div style="margin-top:12px"><button class="btn"${act('topupconfirm', 'Isi Ulang Saldo (konfirmasi)')}>Isi Ulang Saldo</button></div>`);
  }
  // Menunggu Pembayaran (Figma 33817:34921): no button; the payment completes on its own after a few seconds
  const VA_WAIT = 58 * 60 * 1000; // countdown shown on the timer
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BANKCODE = { bca: '14', mandiri: '8', bri: '2', bni: '9' };
  function vaClock(ms) { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':'); }
  function vaDeadline(ts) { const d = new Date(ts + VA_WAIT); return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()].slice(0, 3)} ${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
  const HOWTO = {
    atm: ['Masukkan kartu ATM dan PIN Anda.', 'Pilih Transaksi Lainnya, lalu Transfer, lalu ke Rekening Virtual Account.', 'Masukkan Nomor Virtual Account, periksa detail, lalu konfirmasi.'],
    mb: ['Buka aplikasi mobile banking dan masuk ke akun Anda.', 'Pilih Transfer, lalu Virtual Account.', 'Masukkan Nomor Virtual Account, periksa detail, lalu masukkan PIN.'],
    ib: ['Masuk ke internet banking Anda.', 'Pilih Transfer Dana, lalu Transfer ke Virtual Account.', 'Masukkan Nomor Virtual Account, periksa detail, lalu konfirmasi dengan token.']
  };
  function topupVa(S, P) {
    const bk = P.bank || 'bca'; const name = bankName(bk);
    const ts = P.vts || Date.now(); const open = P.how == null ? 'ib' : P.how;
    const acc = (k, l) => `<div class="vah${open === k ? ' on' : ''}"><button class="vah-h"${act('vahow', 'Cara bayar ' + l, k)}><span>${l}</span><i class="chv"></i></button>
      ${open === k ? `<ol class="vah-b">${HOWTO[k].map(x => `<li>${x}</li>`).join('')}</ol>` : ''}</div>`;
    return page('', `${topbar('Menunggu Pembayaran')}<div class="scroll p16">
      <div class="center t16" style="line-height:22px;padding:0 12px">Selesaikan pembayaran sebelum waktu habis</div>
      <div class="center" style="margin-top:16px"><span class="vatimer"><i class="clk"></i><b id="vaTimer">${vaClock(VA_WAIT - (Date.now() - ts))}</b></span></div>
      <div class="vacard"><div class="vain">
        <div class="vr"><span class="vb">${bankLogo(bk)}<b>${name}</b></span><span class="t12">Kode Bank <b>${BANKCODE[bk] || '14'}</b></span></div>
        <div class="vr vno"><span class="t12 grey">Nomor Virtual Account</span><span class="r"><b>771241242145</b><button class="pinktx t12b"${act('vacopy', 'Salin nomor VA')}>Salin <i class="cpy"></i></button></span></div></div>
        <div class="vadl">Selesaikan sebelum <b>${vaDeadline(ts)}</b></div></div>
      <div class="vasum"><div class="vr"><div><b class="t14b">Isi Ulang Saldo</b><div class="t12 grey" style="margin-top:4px">${(P.wallet || 'mobo') === 'mobo' ? 'Saldo MOBO' : 'Saldo 3Sakti'}</div></div><b class="t14b">${rp(P.nom + ADMIN)}</b></div>
        <button class="vadet pinktx t12b"${act('vadet', 'Lihat detail transaksi')}>Lihat detail transaksi</button></div>
      <div class="t16" style="margin-top:24px">Cara Pembayaran</div>
      <div class="vahow">${acc('atm', 'via ATM')}${acc('mb', 'via Mobile Banking')}${acc('ib', 'via Internet Banking')}</div>
      <div style="height:24px"></div></div>`);
  }
  function vaDetail(S, P) {
    const p = P.src || {}; const sp = topupSplit(S, p.nom || 0);
    return sheet(`<div class="sbody"><div class="center t16">Detail Transaksi</div>
      <div class="rowsbox" style="margin-top:14px">${rows([['Wallet', (p.wallet || 'mobo') === 'mobo' ? 'Saldo MOBO' : 'Saldo 3Sakti'], ['Nominal Isi Ulang Saldo', fmt(p.nom || 0)], ['Harga', rp(p.nom || 0)], ['Biaya Admin', rp(ADMIN)], ['Total', rp((p.nom || 0) + ADMIN), 1]])}</div>
      ${S.status === 'bill' ? `<div class="rowsbox" style="margin-top:12px">${rows([['Potongan Tagihan', fmt(sp.pay)], ['Saldo Diterima', fmt(sp.recv), 1]])}</div>` : ''}
      <div class="rowsbox" style="margin-top:12px">${rows([['Metode Pembayaran', bankName(p.bank || 'bca')]])}</div></div>`);
  }
  function topupSuccess(S, P) {
    return page('succ', `${topbar('', { close: true })}<div class="scroll p16">
      <div class="illu"><img src="${A}il_success.png" alt=""></div>
      <div class="center t20">Isi Ulang Saldo Berhasil</div><div class="center t12 grey" style="margin-top:4px">ID Transaksi • ABC12341234</div>
      <div class="rowsbox" style="margin-top:20px">${rows([['Tanggal', dstr(P.ts)], ['Wallet', P.wname], ['Metode Pembayaran', bankName(P.bank)], ['Nominal Isi Ulang Saldo', fmt(P.nom)], ['Harga', rp(P.nom)], ['Biaya Admin', rp(ADMIN)], ['Total', rp(P.nom + ADMIN), 1]])}</div>
      ${P.wasBill ? `<div class="rowsbox" style="margin-top:12px">${rows([['Potongan Tagihan', fmt(P.pay)], ['Saldo Diterima', fmt(P.recv), 1]])}</div>
      <div style="margin-top:12px">${alertBox('Isi ulang ini sudah dipakai untuk bayar tagihan Saldo Darurat sebesar ' + fmt(P.pay))}</div>` : ''}
      <div style="height:24px"></div></div>
      <div class="sticky" style="box-shadow:none"><div class="btns"><button class="btn"${act('oos', 'Cetak Struk', 'Cetak Struk')}>Cetak Struk</button>
      <button class="btn outline"${act('go', 'Riwayat Saldo Darurat', 'sd_detail')}>Riwayat Saldo Darurat</button></div></div>`);
  }

  // ---------------- NOTIFICATIONS (DSE) ----------------
  const NICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#EC008C" stroke-width="2" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16M15 14h2"/></svg>';
  // DSE notification copy (Figma R3)
  function notifTitle(n) { return n.billAfter > 0 || n.pay === 0 ? 'Saldo terisi, sebagian tagihan terbayar' : 'Tagihan Saldo Darurat lunas'; }
  function notifBody(n) {
    return n.billAfter > 0 || n.pay === 0
      ? `Pengisian saldo ${fmt(n.amt)} melalui DSE berhasil. Potongan tagihan ${fmt(n.pay)}, saldo diterima ${fmt(n.recv)}. Sisa tagihan ${fmt(n.billAfter)}.`
      : `Pengisian saldo ${fmt(n.amt)} melalui DSE berhasil. Potongan tagihan ${fmt(n.pay)}, saldo diterima ${fmt(n.recv)}. Tagihan lunas, limit ${fmt(C.LIMIT)} bisa dipakai lagi.`;
  }
  function notifList(S) {
    const ns = (S.notifs || []).slice().reverse();
    return page('', `${topbar('Notifikasi')}<div class="scroll p16">
      <div class="tabs" style="margin-top:0"><button class="tb"${act('oos', 'Filter notifikasi', 'Filter')}><img src="${A}ic_filter.png" alt=""></button><button class="tb on"${act('noop', 'Tab Transaksi')}>Transaksi</button><button class="tb"${act('noop', 'Tab Komisi')}>Komisi</button><button class="tb"${act('noop', 'Tab Promo & Info')}>Promo & Info</button></div>
      ${ns.length ? ns.map(n => `<button class="ntf${n.read ? '' : ' unread'}"${act('notif', 'Item notifikasi DSE', n.id)}><span class="ni"><img src="${A}tx_wallet.png" alt="" style="width:16px"></span><div><b>${notifTitle(n)}</b><span class="clamp2">${notifBody(n)}</span><small>${dstr(n.ts)}</small></div></button>`).join('')
        : '<div class="t12 grey center" style="padding:40px 0">Belum ada notifikasi</div>'}
      </div>`);
  }
  function notifDetail(S, P) {
    const n = (S.notifs || []).find(x => x.id === P.nid) || {};
    const d = new Date(n.ts || Date.now());
    return page('', `${topbar('Detail Notifikasi')}<div class="scroll p16">
      <div class="t12 grey">${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} • ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</div>
      <div class="t16" style="margin-top:8px;line-height:22px">${notifTitle(n)}</div>
      <div class="t12" style="margin-top:8px">${notifBody(n)}</div>
      <div class="rowsbox" style="margin-top:16px">${rows([['Nama DSE', 'Ahmad Wedari'], ['Nominal Isi Ulang', fmt(n.amt)], ['Potongan Tagihan', fmt(n.pay)], ['Saldo Diterima', fmt(n.recv), 1]])}</div>
      <div class="rowsbox" style="margin-top:12px">${rows([['Sisa Tagihan Saldo Darurat', fmt(n.billAfter)]])}</div></div>
      <div class="sticky" style="box-shadow:none"><button class="btn"${act('go', 'Lihat Detail Saldo Darurat', 'sd_detail')}>Lihat Detail Saldo Darurat</button></div>`);
  }

  // ---------------- TABS ----------------
  function riwayat(S) {
    return page('', `<div class="topbar"><span class="rt"></span><h1>Riwayat</h1><span class="rt"></span></div><div class="scroll p16">
      <div class="search"${act('oos', 'Cari riwayat', 'Pencarian')}><img src="${A}ic_search.png" alt="">Nomor/Produk/Harga</div>
      <div class="tabs"><button class="tb"${act('oos', 'Filter riwayat', 'Filter')}><img src="${A}ic_filter.png" alt=""></button><button class="tb on"${act('noop', 'Tab Hari Ini')}>Hari Ini</button><button class="tb"${act('noop', 'Tab Minggu Ini')}>Minggu Ini</button><button class="tb"${act('noop', 'Tab Bulan Ini')}>Bulan Ini</button></div>
      ${historyList(S)}</div><div class="sticky" style="padding:0;box-shadow:none;background:transparent">${bnav('riwayat')}</div>`);
  }
  function akun() {
    const r = l => `<button class="pm"${act('oos', 'Akun: ' + l, l)}><span>${l}</span><img src="${A}ic_chev_right.png" alt="" style="width:16px"></button>`;
    return page('', `<div class="topbar"><span class="rt"></span><h1>Akun</h1><span class="rt"></span></div><div class="scroll p16">
      <div class="card" style="padding:14px;display:flex;gap:12px;align-items:center"><img src="${A}avatar.png" style="width:48px;height:48px;border-radius:50%" alt=""><div><div class="t14b">Hendra Jaya</div><div class="t12 grey">ID: 4829101 · Pemilik Outlet</div></div></div>
      <div style="margin-top:16px">${['Profil Outlet', 'Akun Bank', 'Ubah PIN', 'Bantuan', 'Syarat & Ketentuan'].map(r).join('')}</div></div>
      <div class="sticky" style="padding:0;box-shadow:none;background:transparent">${bnav('akun')}</div>`);
  }

  g.UTSCREENS = {
    fmt, dstr, wdCalc, pulsaSplit, topupSplit, NOMS, LASTNOM, TNOMS, ADMIN, bankName, notifTitle, notifBody, vaClock, VA_WAIT,
    render: {
      home, lihat_semua: lihatSemua, sd_offer: sdOffer, sd_terms: sdTerms, pin, processing, sd_active: sdActive,
      sd_withdraw: sdWithdraw, wd_confirm: wdConfirm, wd_success: wdSuccess, sd_detail: sdDetail, tx_detail: txDetail,
      pulsa, pay_method: payMethod, pulsa_confirm: pulsaConfirm, pulsa_success: pulsaSuccess,
      topup, topup_method: topupMethod, topup_confirm: topupConfirm, topup_va: topupVa, va_detail: vaDetail, topup_success: topupSuccess,
      notif_list: notifList, notif_detail: notifDetail, riwayat, akun
    }
  };
})(window);
