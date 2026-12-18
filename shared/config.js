/* Saldo Darurat UT — shared configuration.
   Used by the prototype (index.html) and the dashboard (dashboard/).
   Task wording, questions and expected paths here are DEFAULTS; edits made in the
   dashboard are stored in the Google Sheet (config) and override these. */
(function (g) {
  'use strict';

  const LIMIT = 1000000;

  // ---------- Screens (ids are shared by prototype + dashboard) ----------
  // kind: page = full screen, sheet = bottom drawer, dialog = centred/overlay
  const SCREENS = [
    { id: 'home',           name: 'Beranda',                         kind: 'page'  },
    { id: 'lihat_semua',    name: 'Lihat Semua Menu',                kind: 'page'  },
    { id: 'sd_offer',       name: 'Penawaran Saldo Darurat',         kind: 'page'  },
    { id: 'sd_terms',       name: 'Persetujuan Outlet',              kind: 'sheet' },
    { id: 'pin',            name: 'Masukkan PIN',                    kind: 'sheet' },
    { id: 'processing',     name: 'Memproses',                       kind: 'sheet' },
    { id: 'sd_active',      name: 'Saldo Darurat Aktif',             kind: 'sheet' },
    { id: 'sd_withdraw',    name: 'Tarik Limit',                     kind: 'page'  },
    { id: 'wd_confirm',     name: 'Konfirmasi Penarikan',            kind: 'sheet' },
    { id: 'wd_success',     name: 'Tarik Limit Berhasil',            kind: 'page'  },
    { id: 'sd_detail',      name: 'Saldo Darurat (detail & riwayat)', kind: 'page' },
    { id: 'tx_detail',      name: 'Detail Transaksi',                kind: 'page'  },
    { id: 'pulsa',          name: 'Isi Pulsa',                       kind: 'page'  },
    { id: 'pay_method',     name: 'Metode Pembayaran',               kind: 'page'  },
    { id: 'pulsa_confirm',  name: 'Konfirmasi Isi Pulsa',            kind: 'sheet' },
    { id: 'pulsa_success',  name: 'Isi Pulsa Berhasil',              kind: 'page'  },
    { id: 'topup',          name: 'Isi Ulang Saldo',                 kind: 'page'  },
    { id: 'topup_method',   name: 'Pilih Metode Isi Ulang',          kind: 'sheet' },
    { id: 'topup_confirm',  name: 'Konfirmasi Isi Ulang Saldo',      kind: 'sheet' },
    { id: 'topup_va',       name: 'Menunggu Pembayaran',             kind: 'page'  },
    { id: 'va_detail',      name: 'Detail Transaksi (Menunggu Pembayaran)', kind: 'sheet' },
    { id: 'topup_success',  name: 'Isi Ulang Saldo Berhasil',        kind: 'page'  },
    { id: 'notif_list',     name: 'Notifikasi',                      kind: 'page'  },
    { id: 'notif_detail',   name: 'Detail Notifikasi',               kind: 'page'  },
    { id: 'riwayat',        name: 'Riwayat (tab)',                   kind: 'page'  },
    { id: 'akun',           name: 'Akun (tab)',                      kind: 'page'  }
  ];

  // ---------- Starting balances, straight from the Balances sheet ----------
  // status: offer (not active) | active (no bill) | bill (loan running)
  function base(extra) {
    return Object.assign({
      status: 'active', mobo: 5000, sakti: 0, komisiIm3: 30000, komisiTri: 20000,
      sd: 0, bill: 0, billOrig: 0, loanType: null, history: []
    }, extra || {});
  }
  const H_WD_PART = { k: 'wd', amt: 400000, sign: '+', val: 404000 };
  const H_WD_FULL = { k: 'wd', amt: 1000000, sign: '+', val: 1010000 };
  // T1: pulsa 20.000 fully from Saldo Darurat (MOBO 0). T2: 5.000 from MOBO + 15.000 from Saldo Darurat.
  const H_T1 = { k: 'pulsa', amt: 20000, sign: '-', val: 20000, from: 'sd' };
  const H_T2 = { k: 'pulsa', amt: 20000, sign: '-', val: 15000, from: 'mix' };
  // spending before the repayment tasks (Balances sheet / Figma R screens): PULSA 300.000, -295.000 from Saldo Darurat
  const H_SPEND = { k: 'pulsa', amt: 300000, sign: '-', val: 295000, from: 'mix' };
  // top-up nominal choices per scenario, as in the Figma R screens
  const NOMS_R1 = [50000, 100000, 250000, 500000, 750000, 1000000];
  const NOMS_SMALL = [10000, 25000, 50000, 100000, 250000, 500000, 750000, 1000000];
  const NOMS_R4 = [250000, 500000, 1000000, 1500000, 2000000, 2500000];
  function partialLoan(bill, sd, mobo, hist, tnoms) {
    return base({ status: 'bill', loanType: 'partial', sd: sd, bill: bill, billOrig: 404000, mobo: mobo, history: hist, tnoms: tnoms || null });
  }
  function fullLoan(bill, sd, mobo, hist, tnoms) {
    return base({ status: 'bill', loanType: 'full', sd: sd, bill: bill, billOrig: 1010000, mobo: mobo, history: hist, tnoms: tnoms || null });
  }
  const payRow = (v) => ({ k: 'pay', amt: v, sign: '', val: v });

  // ---------- Tasks: 10 scenarios, 16 tasks, in the deck's test order ----------
  // end: the screen that marks the task as complete. feedback: show rating + questions after this task.
  // ---------- Tasks: "Proposal_UT_Scenario_Outlet_Emergency_Loan.xlsx" (6 tasks, run in this order) ----------
  // Balances carry over from task 1 to task 5; task 6 starts from a new, separate loan.
  //   2: MOBO 15.000, withdraw 400.000 > bill 404.000
  //   3: pulsa 50.000 = 15.000 MOBO + 35.000 Saldo Darurat > Saldo Darurat 365.000
  //   4: DSE tops up 200.000 > all of it pays the bill > bill 204.000, MOBO stays 0
  //   5: pay off 204.000 with the normal nominals (one or several top-ups)
  //   6: new bill 202.000 (withdrew 200.000); pay it off and get at least 200.000 into Saldo MOBO
  // end: the screen that completes the task. goal (optional): what must also be true there,
  // otherwise the task stays open (the participant can top up again, or the moderator skips it).
  const H_PULSA50 = { k: 'pulsa', amt: 50000, sign: '-', val: 35000, from: 'mix' };
  const H_WD_200 = { k: 'wd', amt: 200000, sign: '+', val: 202000 };
  const H_SPEND200 = { k: 'pulsa', amt: 200000, sign: '-', val: 200000, from: 'sd' };
  const dseRow = (v) => ({ k: 'pay', amt: v, sign: '', val: v, ch: 'dse' });
  const fmtN = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // got(S): what the participant actually ended up with, shown in the data when the goal isn't met
  // shown to the moderator after "Mulai sesi", before the session starts
  const GUIDE = [
    { title: 'Sebelum pelaksanaan', items: [
      'Perkenalkan diri dan maksud datang ke outlet ingin melakukan testing layanan baru menggunakan aplikasi testing iSimpel+.',
      'Jelaskan sesi ini akan memakan waktu paling tidak 60 menit dan akan diberikan insentif setelah selesai sesi (beri tahukan insentif dan nilainya).',
      'Sesi ini akan direkam. Rekaman maupun data yang diberikan pada sesi ini hanya akan digunakan untuk riset internal dan tidak akan disebarluaskan.',
      'Karena aplikasi testing, fungsinya terbatas. Akan terdapat hal-hal yang tidak dapat diakses atau digunakan di luar hal yang ditest.',
      'Tidak ada jawaban benar atau salah, silakan berikan jawaban dan pendapat sejujur-jujurnya. Kita menguji desain aplikasi bukan menguji user.',
      'Adanya fitur/layanan pada tahap testing, bukan berarti fitur/layanan ini akan ada di aplikasi sesungguhnya.'] },
    { title: 'Cara pelaksanaan', items: [
      'HP moderator akan digunakan untuk testing dengan link yang sudah disediakan.',
      'Moderator akan menyerahkan ponsel kepada partisipan hanya ketika tugas akan dimulai dan soal diperlihatkan.',
      'Minta user membacakan tugasnya dan mencoba memahami tugasnya sebelum memulai tugas.',
      'User diharapkan mengerjakan tugas sebisanya, bisa bertanya tapi moderator tidak boleh menjawab dengan mengarahkan. Contoh: User bertanya "kalau saya klik ini, apa yang terjadi". Moderator bisa bertanya balik, "ekspektasi anda apa?" kemudian encourage user untuk mencoba klik saja. Dari hasil tersebut moderator bisa menggali lebih banyak lagi, kenapa user ragu.',
      'Jika user tidak menemukan cara atau menyerah, kita bisa memilih "menyerah". Kemudian membantu user menyelesaikan task atau skip task ke task selanjutnya.',
      'Moderator yang mengisi rating dan feedback setiap selesai sesi per tugas dengan bertanya kepada user.',
      'Jika internet bermasalah, data akan disimpan sementara pada ponsel moderator. Jika internet sudah normal data dapat diupload kembali pada panel moderator.'] }
  ];
  const GOALS = {
    wd400: { label: 'Tarik saldo darurat tepat 400.000', test: S => S.lastWd === 400000, got: S => 'Tarik ' + fmtN(S.lastWd) },
    pulsa50: { label: 'Isi pulsa 50.000 dibayar dengan Saldo Darurat', test: S => !!S.lastPulsa && S.lastPulsa.nom === 50000 && S.lastPulsa.sd > 0,
      got: S => S.lastPulsa ? 'Pulsa ' + fmtN(S.lastPulsa.nom) + (S.lastPulsa.sd > 0 ? '' : ' tanpa Saldo Darurat') : '-' },
    paid: { label: 'Tagihan lunas', test: S => S.status !== 'bill' || S.bill <= 0, got: S => 'Sisa tagihan ' + fmtN(S.bill) },
    paid_mobo200: { label: 'Tagihan lunas dan Saldo MOBO minimal 200.000', test: S => (S.status !== 'bill' || S.bill <= 0) && S.mobo >= 200000,
      got: S => (S.status === 'bill' && S.bill > 0 ? 'Sisa tagihan ' + fmtN(S.bill) + ', ' : '') + 'Saldo MOBO ' + fmtN(S.mobo) }
  };
  const TASKS = [
    { id: 'S1', scenario: 'S1', title: 'Aktivasi saldo darurat', end: 'sd_active', feedback: true,
      text: 'Anda mendengar kabar bahwa kini ada layanan Saldo Darurat, cari dan aktifkan layanan tersebut.',
      start: base({ status: 'offer', mobo: 15000 }), startScreen: 'home',
      expected: ['home', 'sd_offer', 'sd_terms', 'pin', 'processing', 'sd_active'] },

    { id: 'S2', scenario: 'S2', title: 'Tarik saldo darurat', end: 'wd_success', goal: 'wd400', feedback: true,
      text: 'Saldo mobo Anda tinggal 15.000 dan belum sempat top up, sedangkan untuk transaksi hari ini memerlukan setidaknya saldo 400.000. Ambil saldo darurat senilai 400.000.',
      start: base({ mobo: 15000 }), startScreen: 'home',
      expected: ['home', 'sd_withdraw', 'wd_confirm', 'pin', 'processing', 'wd_success'] },

    { id: 'S3', scenario: 'S3', title: 'Penggunaan saldo darurat', end: 'pulsa_success', goal: 'pulsa50', feedback: true,
      text: 'Pelanggan meminta Anda untuk isi ulang pulsa 50.000 ke nomor Indosat 085612345678, gunakan saldo darurat yang sudah Anda tarik untuk menyelesaikan transaksi ini.',
      start: partialLoan(404000, 400000, 15000, [H_WD_PART]), startScreen: 'home',
      expected: ['home', 'pulsa', 'pulsa_confirm', 'pin', 'processing', 'pulsa_success'] },

    { id: 'S4', scenario: 'S4', title: 'Konsep pembayaran saldo darurat 1/3', end: 'notif_detail', feedback: true, dse: 200000,
      text: 'Anda meminta bantuan DSE untuk melakukan top up saldo mobo senilai 200.000. Anda mendapatkan notifikasi sebagai bukti bahwa top up 200.000 berhasil. Buka notifikasi tersebut lihat berapa saldo mobo yang Anda dapatkan.',
      start: partialLoan(404000, 365000, 0, [H_WD_PART, H_PULSA50]), startScreen: 'home',
      expected: ['home', 'notif_list', 'notif_detail'] },

    { id: 'S5', scenario: 'S5', title: 'Konsep pembayaran saldo darurat 2/3', end: 'topup_success', goal: 'paid', feedback: true,
      text: 'Anda ingin melunasi semua tagihan saldo darurat pada aplikasi iSimpel+, tunjukkan bagaimana caranya.',
      start: partialLoan(204000, 365000, 0, [H_WD_PART, H_PULSA50, dseRow(200000)], NOMS_SMALL), startScreen: 'home',
      expected: ['home', 'sd_detail', 'topup', 'topup_confirm', 'topup_va', 'topup_success'] },

    { id: 'S6', scenario: 'S6', title: 'Konsep pembayaran saldo darurat 3/3', end: 'topup_success', goal: 'paid_mobo200', feedback: true,
      text: 'Anda memiliki tagihan saldo darurat baru, senilai 202.000. Lunasi seluruh tagihan saldo darurat, sekaligus mengisi saldo mobo senilai 200.000',
      start: base({ status: 'bill', loanType: 'partial', sd: 0, bill: 202000, billOrig: 202000, mobo: 0, history: [H_WD_200, H_SPEND200], tnoms: NOMS_SMALL }), startScreen: 'home',
      expected: ['home', 'sd_detail', 'topup', 'topup_confirm', 'topup_va', 'topup_success'] }
  ];

  const SCENARIOS = {
    S1: { title: 'Aktivasi saldo darurat', stage: 'Aktivasi', validate: 'Entry point (discoverability) dan flow aktivasi.' },
    S2: { title: 'Tarik saldo darurat', stage: 'Penarikan', validate: 'Flow withdraw, cek kejelasan dan discoverability informasi tagihan yang harus dibayar, pemahaman kenapa ada limit yang dikunci, bagaimana limit ini bisa dibuka.' },
    S3: { title: 'Penggunaan saldo darurat', stage: 'Transaksi', validate: 'Ekspektasi user mengenai penggunaan saldo darurat. Cek apakah user sadar bahwa transaksi ini menggunakan sisa Saldo mobo + saldo darurat.' },
    S4: { title: 'Konsep pembayaran saldo darurat 1/3', stage: 'Pelunasan', validate: 'Apakah user paham bahwa top up saldo mobo akan selalu melunasi dahulu saldo darurat, sehingga bisa jadi saldo mobo yang didapat hanya 0.' },
    S5: { title: 'Konsep pembayaran saldo darurat 2/3', stage: 'Pelunasan', validate: 'Apakah user paham cara melunasi seluruh saldo darurat? Apakah user paham bahwa melunasi seluruh saldo darurat tidak menambah saldo mobo?' },
    S6: { title: 'Konsep pembayaran saldo darurat 3/3', stage: 'Pelunasan', validate: 'Cara pembayaran tagihan penuh dan kemudahan kalkulasi agar nilai top up saldo mobo sesuai dengan keinginan outlet.' }
  };

  // Rating asked first after each task (1-5, editable per scenario in the dashboard)
  const RATING_QUESTION = 'Seberapa mudah tugas ini?';
  const RATING_LABELS = ['Sangat sulit', 'Sulit', 'Biasa saja', 'Mudah', 'Sangat mudah'];
  const RATINGS = {
    S1: 'Beri rating (1-5) seberapa mudah mengaktifkan saldo darurat?',
    S2: 'Beri rating (1-5) seberapa mudah untuk menarik saldo darurat?',
    S3: 'Beri rating (1-5) seberapa mudah untuk menggunakan saldo darurat untuk transaksi?',
    S4: 'Beri rating (1-5) seberapa mudah memahami informasi saldo darurat?',
    S5: 'Beri rating (1-5) seberapa mudah melunasi seluruh saldo darurat?',
    S6: 'Beri rating (1-5) seberapa mudah melunasi seluruh tagihan saldo darurat sekaligus top up saldo mobo?'
  };
  // Follow-up questions per scenario (editable in the dashboard). type: text | choice | rating (1-5)
  const WHY = 'Kenapa memberi rating tersebut?';
  const QUESTIONS = {
    S1: [{ id: 'S1q1', type: 'text', q: WHY },
         { id: 'S1q2', type: 'text', q: 'Apakah ada yang membuat Anda tertarik untuk mengajukan saldo darurat?' }],
    S2: [{ id: 'S2q1', type: 'text', q: WHY },
         { id: 'S2q4', type: 'rating', q: 'Beri rating (1-5) seberapa jelas informasi mengenai saldo darurat?' },
         { id: 'S2q5', type: 'text', q: WHY },
         { id: 'S2q2', type: 'text', q: 'Apakah skema biaya saldo darurat ini sudah sesuai dengan ekspektasi Anda?' },
         { id: 'S2q3', type: 'text', q: 'Kenapa ada limit yang terkunci setelah Anda mengambil saldo darurat dan bagaimana kira-kira cara agar limitnya terbuka?' }],
    S3: [{ id: 'S3q1', type: 'text', q: WHY },
         { id: 'S3q2', type: 'text', q: 'Bisakah Anda jelaskan saldo apa yang digunakan untuk membayar transaksi isi ulang pulsa tadi?' },
         { id: 'S3q3', type: 'text', q: 'Apakah pembayaran yang dikombinasikan saldo mobo + saldo darurat sesuai dengan ekspektasi Anda?' }],
    S4: [{ id: 'S4q1', type: 'text', q: WHY },
         { id: 'S4q2', type: 'text', q: 'Apakah Anda bisa menjelaskan kenapa saldo mobo Anda masih 0?' },
         { id: 'S4q3', type: 'text', q: 'Apakah cara pembayaran saldo darurat ini sudah sesuai ekspektasi Anda?' }],
    S5: [{ id: 'S5q1', type: 'text', q: WHY },
         { id: 'S5q2', type: 'text', q: 'Apakah Anda bisa menjelaskan mengenai saldo mobo yang Anda terima setelah pelunasan saldo darurat?' }],
    S6: [{ id: 'S6q1', type: 'text', q: WHY },
         { id: 'S6q2', type: 'rating', q: 'Beri rating (1-5) keseluruhan pengalaman menggunakan saldo darurat dari aktivasi, tarik saldo, penggunaan, pembayaran dan pelunasan.' },
         { id: 'S6q4', type: 'text', q: 'Jelaskan bagaimana Anda bisa melunasi seluruh tagihan saldo darurat' },
         { id: 'S6q3', type: 'text', q: 'Apa ada hal yang ingin Anda tambahkan agar layanan saldo darurat ini menjadi lebih baik?' }]
  };

  const PIN_HINT = 'PIN untuk sesi ini: 123456';

  g.UTCONFIG = {
    version: '1.0.0',
    LIMIT, SCREENS, TASKS, SCENARIOS, QUESTIONS, RATING_QUESTION, RATING_LABELS, RATINGS, GOALS, PIN_HINT,
    ratingFor(scn, cfg) { return (cfg && cfg.ratings && cfg.ratings[scn]) || RATINGS[scn] || RATING_QUESTION; },
    GUIDE,
    goalMet(t, S) { const g2 = t && t.goal && GOALS[t.goal]; return !g2 || g2.test(S); },
    goalGot(t, S) { const g2 = t && t.goal && GOALS[t.goal]; try { return g2 && g2.got ? g2.got(S) : ''; } catch (e) { return ''; } },
    screenName(id) { const s = SCREENS.find(x => x.id === id); return s ? s.name : id; },
    // Apply dashboard overrides (task text/title, questions, expected paths) on top of defaults
    merged(overrides) {
      const o = overrides || {};
      const tasks = TASKS.map(t => {
        const ov = (o.tasks || {})[t.id] || {};
        return Object.assign({}, t, {
          title: ov.title || t.title, text: ov.text || t.text,
          expected: (ov.expected && ov.expected.length) ? ov.expected : t.expected
        });
      });
      const questions = {};
      Object.keys(QUESTIONS).forEach(k => { questions[k] = (o.questions && o.questions[k]) ? o.questions[k] : QUESTIONS[k]; });
      const ratings = {};
      Object.keys(RATINGS).forEach(k => { ratings[k] = (o.ratings && o.ratings[k]) ? o.ratings[k] : RATINGS[k]; });
      return { tasks, questions, ratings, scenarios: SCENARIOS };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
