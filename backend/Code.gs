/**
 * ============================================================================
 * SISTEM MANAJEMEN KAFALAH DAI & MUTASI REKENING
 * Backend Serverless Google Apps Script (Google Sheets + Google Drive)
 * ============================================================================
 *
 * CARA PENGGUNAAN:
 * 1. Buka Google Spreadsheet -> menu Ekstensi -> Apps Script.
 * 2. Hapus kode lama lalu salin-tempel seluruh isi file Code.gs ini.
 * 3. Pilih fungsi `setupDatabase` pada toolbar editor, lalu klik "Jalankan" (Run)
 *    untuk otomatis menambahkan kolom baru (4 kategori kafalah & Keterangan_Manual)
 *    tanpa menghapus data yang sudah ada.
 * 4. Klik "Terapkan" (Deploy) -> "Kelola deployment" -> Edit -> Versi baru -> Terapkan.
 */

// ============================================================================
// KONFIGURASI UTAMA (MUDAH DIUBAH)
// ============================================================================
var DEFAULT_DRIVE_FOLDER_ID = '1i4615Lg-hSGi8Fn4SdqmG9jJt2tl9yzZ'; // Folder Arsip Mutasi & Logo Drive
var NAMA_LEMBAGA = 'Lajnah Dai - DUWD';
var NO_REKENING_BSI = '7777767407';
var DEFAULT_ADMIN_PASSCODE = '.';

// Nama-nama Tab Spreadsheet
var SHEET_NAMES = {
  KEBUTUHAN: 'Kebutuhan_Kafalah',
  MUTASI: 'Mutasi_Transaksi',
  KATEGORI: 'Master_Kategori',
  SUMBER_DANA: 'Master_Sumber_Dana',
  LOG_UPLOAD: 'Log_Upload_PDF',
  PENGATURAN: 'Pengaturan_Aplikasi'
};

// Definisi Header Kolom Resmi Setiap Tab
var SHEET_SCHEMAS = {
  Kebutuhan_Kafalah: [
    'ID_Kebutuhan',
    'Periode',
    'Jumlah_Dai',
    'Nominal_Dai',
    'Jumlah_Daiyah',
    'Nominal_Daiyah',
    'Jumlah_Tim_Lajnah',
    'Nominal_Tim_Lajnah',
    'Jumlah_Support_Lainnya',
    'Nominal_Support_Lainnya',
    'Total_Penerima',
    'Total_Kebutuhan',
    'Catatan',
    'Updated_At'
  ],
  Mutasi_Transaksi: [
    'Tx_ID',
    'Periode',
    'Tanggal',
    'Jam',
    'FT_Number',
    'Deskripsi',
    'Tipe',
    'Nominal',
    'Saldo',
    'Kategori',
    'Sumber_Dana',
    'Keterangan_Manual',
    'Status_Klasifikasi',
    'Nama_File_Arsip',
    'Drive_File_ID',
    'Created_At'
  ],
  Master_Kategori: [
    'ID_Kategori',
    'Nama_Kategori',
    'Berlaku_Untuk',
    'Warna_Badge',
    'Aktif',
    'Urutan'
  ],
  Master_Sumber_Dana: [
    'ID_Sumber',
    'Nama_Sumber',
    'Keterangan',
    'Aktif',
    'Urutan'
  ],
  Log_Upload_PDF: [
    'ID_Log',
    'Waktu_Upload',
    'Periode_Mutasi',
    'Nama_File_Asli',
    'Nama_File_Drive',
    'Drive_File_ID',
    'Link_Drive',
    'Total_Terbaca',
    'Transaksi_Baru',
    'Transaksi_Duplikat'
  ],
  Pengaturan_Aplikasi: [
    'Kunci',
    'Nilai',
    'Diperbarui_Pada'
  ]
};

// Kolom yang wajib disimpan dalam format teks polos ('@') agar tidak rusak otomatis oleh Sheets
var TEXT_COLUMNS = {
  ID_Kebutuhan: true,
  Periode: true,
  Tx_ID: true,
  Tanggal: true,
  Jam: true,
  FT_Number: true,
  Drive_File_ID: true,
  ID_Kategori: true,
  ID_Sumber: true,
  ID_Log: true,
  Periode_Mutasi: true,
  Kunci: true,
  Nilai: true
};

// ============================================================================
// FUNGSI INISIALISASI DATABASE SPREADSHEET
// ============================================================================

/**
 * Menyiapkan seluruh tab, header kolom (termasuk kolom baru tanpa merusak data lama),
 * format tampilan, dan data awal bawaan.
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet aktif tidak ditemukan. Pastikan skrip terikat pada Google Sheets.');
  }

  var nowIso = formatIsoNow_();

  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    var headers = SHEET_SCHEMAS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }

    ensureHeaders_(sheet, headers);
    styleHeaderRow_(sheet, headers.length);
  });

  // 1. Seed Master_Kategori jika masih kosong (dengan palet 15 Warna Terang CR & 15 Warna Gelap DB)
  var kategoriSheet = ss.getSheetByName(SHEET_NAMES.KATEGORI);
  if (kategoriSheet.getLastRow() <= 1) {
    var defaultKategori = [
      { ID_Kategori: 'KAT-001', Nama_Kategori: 'Kafalah Dai', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-emerald', Aktif: true, Urutan: 1 },
      { ID_Kategori: 'KAT-002', Nama_Kategori: 'Kafalah Daiyah', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-teal', Aktif: true, Urutan: 2 },
      { ID_Kategori: 'KAT-003', Nama_Kategori: 'Support / Bantuan Dai', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-ocean', Aktif: true, Urutan: 3 },
      { ID_Kategori: 'KAT-004', Nama_Kategori: 'Operasional', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-bronze', Aktif: true, Urutan: 4 },
      { ID_Kategori: 'KAT-005', Nama_Kategori: 'Biaya Admin Bank', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-charcoal', Aktif: true, Urutan: 5 },
      { ID_Kategori: 'KAT-006', Nama_Kategori: 'Pajak Bank', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-maroon', Aktif: true, Urutan: 6 },
      { ID_Kategori: 'KAT-007', Nama_Kategori: 'Donasi / Infak Dai', Berlaku_Untuk: 'CR', Warna_Badge: 'light-mint', Aktif: true, Urutan: 7 },
      { ID_Kategori: 'KAT-008', Nama_Kategori: 'Setoran Lembaga / Unit', Berlaku_Untuk: 'CR', Warna_Badge: 'light-teal', Aktif: true, Urutan: 8 },
      { ID_Kategori: 'KAT-009', Nama_Kategori: 'Pemindahan Dana', Berlaku_Untuk: 'Keduanya', Warna_Badge: 'light-blue', Aktif: true, Urutan: 9 },
      { ID_Kategori: 'KAT-010', Nama_Kategori: 'Dana Talangan / Pinjaman', Berlaku_Untuk: 'Keduanya', Warna_Badge: 'light-indigo', Aktif: true, Urutan: 10 },
      { ID_Kategori: 'KAT-011', Nama_Kategori: 'Bagi Hasil Bank', Berlaku_Untuk: 'CR', Warna_Badge: 'light-cyan', Aktif: true, Urutan: 11 }
    ];
    appendObjectsByHeader_(kategoriSheet, defaultKategori);
  } else {
    // Pastikan 3 kategori paten BSI tersedia tanpa mengubah kategori lama milik admin
    var existingKatRows = readSheetAsObjects_(kategoriSheet);
    var existingKatNames = {};
    var maxKatOrder = existingKatRows.length;
    existingKatRows.forEach(function (row) {
      var nm = String(row.Nama_Kategori || '').trim().toLowerCase();
      if (nm) existingKatNames[nm] = true;
      var u = toNumber_(row.Urutan);
      if (u > maxKatOrder) maxKatOrder = u;
    });
    var patenDefaults = [
      { ID_Kategori: 'KAT-PATEN-ADM', Nama_Kategori: 'Biaya Admin Bank', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-charcoal', Aktif: true },
      { ID_Kategori: 'KAT-PATEN-PJK', Nama_Kategori: 'Pajak Bank', Berlaku_Untuk: 'DB', Warna_Badge: 'dark-maroon', Aktif: true },
      { ID_Kategori: 'KAT-PATEN-BGH', Nama_Kategori: 'Bagi Hasil Bank', Berlaku_Untuk: 'CR', Warna_Badge: 'light-cyan', Aktif: true }
    ];
    var missingPaten = patenDefaults.filter(function (item) {
      return !existingKatNames[item.Nama_Kategori.toLowerCase()];
    }).map(function (item, idx) {
      item.Urutan = maxKatOrder + idx + 1;
      return item;
    });
    if (missingPaten.length > 0) {
      appendObjectsByHeader_(kategoriSheet, missingPaten);
    }
  }

  // 2. Seed Master_Sumber_Dana jika masih kosong
  var sumberSheet = ss.getSheetByName(SHEET_NAMES.SUMBER_DANA);
  if (sumberSheet.getLastRow() <= 1) {
    var defaultSumber = [
      { ID_Sumber: 'SBR-001', Nama_Sumber: 'DPP / DUWD', Keterangan: 'Alokasi dana pusat dari DPP / DUWD', Aktif: true, Urutan: 1 },
      { ID_Sumber: 'SBR-002', Nama_Sumber: 'DPW / DPD Daerah', Keterangan: 'Setoran kafalah dari wilayah dan daerah', Aktif: true, Urutan: 2 },
      { ID_Sumber: 'SBR-003', Nama_Sumber: 'WIZ (Wahdah Inspirasi Zakat)', Keterangan: 'Penyaluran dana dari Wahdah Inspirasi Zakat', Aktif: true, Urutan: 3 },
      { ID_Sumber: 'SBR-004', Nama_Sumber: 'Amal Usaha / Unit Bisnis', Keterangan: 'Kontribusi unit amal usaha lembaga', Aktif: true, Urutan: 4 },
      { ID_Sumber: 'SBR-005', Nama_Sumber: 'Donatur Perorangan', Keterangan: 'Donasi dan infak donatur individu', Aktif: true, Urutan: 5 },
      { ID_Sumber: 'SBR-006', Nama_Sumber: 'Lembaga / Mitra', Keterangan: 'Kerjasama dan bantuan lembaga mitra', Aktif: true, Urutan: 6 },
      { ID_Sumber: 'SBR-007', Nama_Sumber: 'Bank / Bagi Hasil', Keterangan: 'Bagi hasil atau bonus tabungan rekening BSI', Aktif: true, Urutan: 7 }
    ];
    appendObjectsByHeader_(sumberSheet, defaultSumber);
  }

  // 3. Seed Pengaturan_Aplikasi jika belum ada kuncinya
  var pengaturanSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  var existingConfig = readConfigMap_(pengaturanSheet);
  var defaultsConfig = [
    { Kunci: 'admin_passcode', Nilai: DEFAULT_ADMIN_PASSCODE, Diperbarui_Pada: nowIso },
    { Kunci: 'logo_url', Nilai: '', Diperbarui_Pada: nowIso },
    { Kunci: 'logo_drive_id', Nilai: '', Diperbarui_Pada: nowIso },
    { Kunci: 'drive_folder_id', Nilai: extractDriveFolderId_(DEFAULT_DRIVE_FOLDER_ID), Diperbarui_Pada: nowIso },
    { Kunci: 'nama_lembaga', Nilai: NAMA_LEMBAGA, Diperbarui_Pada: nowIso },
    { Kunci: 'no_rekening_bsi', Nilai: NO_REKENING_BSI, Diperbarui_Pada: nowIso }
  ];

  var missingConfigRows = [];
  defaultsConfig.forEach(function (item) {
    if (!(item.Kunci in existingConfig)) {
      missingConfigRows.push(item);
    }
  });
  if (missingConfigRows.length > 0) {
    appendObjectsByHeader_(pengaturanSheet, missingConfigRows);
  }

  return {
    success: true,
    message: 'Database berhasil disiapkan dan seluruh 6 tab telah dirapikan.'
  };
}

/**
 * Alias agar mudah dipanggil dengan nama setupSheets()
 */
function setupSheets() {
  return setupDatabase();
}

/**
 * Menyamakan pengaturan dasar Spreadsheet dengan konstanta terbaru di atas.
 */
function syncDefaultSettings() {
  var ss = ensureInitializedSpreadsheet_();
  var pengaturanSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  upsertConfigKey_(pengaturanSheet, 'admin_passcode', DEFAULT_ADMIN_PASSCODE);
  upsertConfigKey_(pengaturanSheet, 'drive_folder_id', extractDriveFolderId_(DEFAULT_DRIVE_FOLDER_ID));
  upsertConfigKey_(pengaturanSheet, 'nama_lembaga', NAMA_LEMBAGA);
  upsertConfigKey_(pengaturanSheet, 'no_rekening_bsi', NO_REKENING_BSI);
  return {
    success: true,
    message: 'Pengaturan default (kode akses "." dan folder Drive) berhasil disinkronkan ke Spreadsheet.'
  };
}

// ============================================================================
// HTTP ENTRYPOINTS (doGet & doPost)
// ============================================================================

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'getInitialData';
    if (action === 'getInitialData') {
      return jsonResponse_(handleGetInitialData_());
    }
    if (action === 'ping') {
      return jsonResponse_({
        success: true,
        message: 'Layanan Backend Kafalah Dai & Mutasi Rekening aktif.',
        timestamp: formatIsoNow_()
      });
    }
    return jsonResponse_({
      success: false,
      error: 'Aksi GET tidak dikenali: ' + action
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    var action = payload && payload.action ? String(payload.action) : '';

    switch (action) {
      case 'getInitialData':
        return jsonResponse_(handleGetInitialData_());

      case 'verifyAdminCode':
        return jsonResponse_(handleVerifyAdminCode_(payload));

      case 'updateAdminCode':
        return withScriptLock_(function () {
          return handleUpdateAdminCode_(payload);
        });

      case 'uploadAppLogo':
        return withScriptLock_(function () {
          return handleUploadAppLogo_(payload);
        });

      case 'previewCheckDuplicates':
        return jsonResponse_(handlePreviewCheckDuplicates_(payload));

      case 'importMutasiBatch':
        return withScriptLock_(function () {
          return handleImportMutasiBatch_(payload);
        });

      case 'updateTransaksiKlasifikasi':
        return withScriptLock_(function () {
          return handleUpdateTransaksiKlasifikasi_(payload);
        });

      case 'batchUpdateTransaksi':
        return withScriptLock_(function () {
          return handleBatchUpdateTransaksi_(payload);
        });

      case 'deleteTransaksi':
        return withScriptLock_(function () {
          return handleDeleteTransaksi_(payload);
        });

      case 'saveKebutuhanKafalah':
        return withScriptLock_(function () {
          return handleSaveKebutuhanKafalah_(payload);
        });

      case 'deleteKebutuhanKafalah':
        return withScriptLock_(function () {
          return handleDeleteKebutuhanKafalah_(payload);
        });

      case 'saveMasterKategori':
        return withScriptLock_(function () {
          return handleSaveMasterKategori_(payload);
        });

      case 'batchSaveMasterKategori':
        return withScriptLock_(function () {
          return handleBatchSaveMasterKategori_(payload);
        });

      case 'reorderMasterKategori':
        return withScriptLock_(function () {
          return handleReorderMasterKategori_(payload);
        });

      case 'saveMasterSumberDana':
        return withScriptLock_(function () {
          return handleSaveMasterSumberDana_(payload);
        });

      case 'batchSaveMasterSumberDana':
        return withScriptLock_(function () {
          return handleBatchSaveMasterSumberDana_(payload);
        });

      case 'reorderMasterSumberDana':
        return withScriptLock_(function () {
          return handleReorderMasterSumberDana_(payload);
        });

      case 'saveAppConfig':
        return withScriptLock_(function () {
          return handleSaveAppConfig_(payload);
        });

      default:
        return jsonResponse_({
          success: false,
          error: 'Aksi POST tidak dikenali: ' + action
        });
    }
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

// ============================================================================
// HANDLER AKSI BACKEND
// ============================================================================

function handleGetInitialData_() {
  var ss = ensureInitializedSpreadsheet_();
  var configMap = readConfigMap_(ss.getSheetByName(SHEET_NAMES.PENGATURAN));

  var kebutuhanList = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.KEBUTUHAN)).map(function (row) {
    var jumlahDai = toNumber_(row.Jumlah_Dai);
    var nominalDai = toNumber_(row.Nominal_Dai);
    var jumlahDaiyah = toNumber_(row.Jumlah_Daiyah);
    var nominalDaiyah = toNumber_(row.Nominal_Daiyah);
    var jumlahTimLajnah = toNumber_(row.Jumlah_Tim_Lajnah);
    var nominalTimLajnah = toNumber_(row.Nominal_Tim_Lajnah);
    var jumlahSupportLainnya = toNumber_(row.Jumlah_Support_Lainnya);
    var nominalSupportLainnya = toNumber_(row.Nominal_Support_Lainnya);

    var sumNominal = nominalDai + nominalDaiyah + nominalTimLajnah + nominalSupportLainnya;
    var legacyTotal = toNumber_(row.Total_Kebutuhan);

    // Kompatibilitas data lama (sebelum pemecahan 4 kategori)
    if (sumNominal === 0 && legacyTotal > 0) {
      nominalDai = legacyTotal;
      sumNominal = legacyTotal;
    }

    var totalPenerima = jumlahDai + jumlahDaiyah + jumlahTimLajnah + jumlahSupportLainnya;

    return {
      idKebutuhan: String(row.ID_Kebutuhan || ''),
      periode: normalizePeriode_(row.Periode),
      jumlahDai: jumlahDai,
      nominalDai: nominalDai,
      jumlahDaiyah: jumlahDaiyah,
      nominalDaiyah: nominalDaiyah,
      jumlahTimLajnah: jumlahTimLajnah,
      nominalTimLajnah: nominalTimLajnah,
      jumlahSupportLainnya: jumlahSupportLainnya,
      nominalSupportLainnya: nominalSupportLainnya,
      totalPenerima: totalPenerima,
      totalKebutuhan: sumNominal,
      catatan: String(row.Catatan || ''),
      updatedAt: String(row.Updated_At || '')
    };
  });

  var transaksiList = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.MUTASI)).map(function (row) {
    var tipe = String(row.Tipe || '').toUpperCase() === 'CR' ? 'CR' : 'DB';
    var kategori = String(row.Kategori || '').trim();
    var sumberDana = String(row.Sumber_Dana || '').trim();
    var keterangan = String(row.Keterangan_Manual || '').trim();
    var rawStatus = String(row.Status_Klasifikasi || '').trim();
    var status = rawStatus === 'Diabaikan'
      ? 'Diabaikan'
      : (kategori !== '' ? 'Sudah Diverifikasi' : 'Belum Diverifikasi');

    return {
      txId: String(row.Tx_ID || ''),
      periode: normalizePeriode_(row.Periode),
      tanggal: normalizeDateValue_(row.Tanggal),
      jam: normalizeTimeValue_(row.Jam),
      ftNumber: String(row.FT_Number || ''),
      deskripsi: String(row.Deskripsi || ''),
      tipe: tipe,
      nominal: toNumber_(row.Nominal),
      saldo: toNumber_(row.Saldo),
      kategori: kategori,
      sumberDana: sumberDana,
      keterangan: keterangan,
      statusKlasifikasi: status,
      namaFileArsip: String(row.Nama_File_Arsip || ''),
      driveFileId: String(row.Drive_File_ID || ''),
      createdAt: String(row.Created_At || '')
    };
  });

  var kategoriList = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.KATEGORI)).map(function (row, idx) {
    var rawOrder = toNumber_(row.Urutan);
    return {
      idKategori: String(row.ID_Kategori || ''),
      namaKategori: String(row.Nama_Kategori || ''),
      berlakuUntuk: normalizeBerlakuUntuk_(row.Berlaku_Untuk),
      warnaBadge: String(row.Warna_Badge || 'emerald'),
      aktif: toBoolean_(row.Aktif, true),
      urutan: rawOrder > 0 ? rawOrder : (idx + 1),
      _idx: idx
    };
  }).sort(function (a, b) {
    return (a.urutan - b.urutan) || (a._idx - b._idx);
  }).map(function (item, idx) {
    return {
      idKategori: item.idKategori,
      namaKategori: item.namaKategori,
      berlakuUntuk: item.berlakuUntuk,
      warnaBadge: item.warnaBadge,
      aktif: item.aktif,
      urutan: idx + 1
    };
  });

  var sumberDanaList = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.SUMBER_DANA)).map(function (row, idx) {
    var rawOrder = toNumber_(row.Urutan);
    return {
      idSumber: String(row.ID_Sumber || ''),
      namaSumber: String(row.Nama_Sumber || ''),
      keterangan: String(row.Keterangan || ''),
      aktif: toBoolean_(row.Aktif, true),
      urutan: rawOrder > 0 ? rawOrder : (idx + 1),
      _idx: idx
    };
  }).sort(function (a, b) {
    return (a.urutan - b.urutan) || (a._idx - b._idx);
  }).map(function (item, idx) {
    return {
      idSumber: item.idSumber,
      namaSumber: item.namaSumber,
      keterangan: item.keterangan,
      aktif: item.aktif,
      urutan: idx + 1
    };
  });

  var logUploadList = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.LOG_UPLOAD)).map(function (row) {
    return {
      idLog: String(row.ID_Log || ''),
      waktuUpload: String(row.Waktu_Upload || ''),
      periodeMutasi: normalizePeriode_(row.Periode_Mutasi),
      namaFileAsli: String(row.Nama_File_Asli || ''),
      namaFileDrive: String(row.Nama_File_Drive || ''),
      driveFileId: String(row.Drive_File_ID || ''),
      linkDrive: String(row.Link_Drive || ''),
      totalTerbaca: toNumber_(row.Total_Terbaca),
      transaksiBaru: toNumber_(row.Transaksi_Baru),
      transaksiDuplikat: toNumber_(row.Transaksi_Duplikat)
    };
  });

  // Catatan keamanan: admin_passcode TIDAK dikirim ke publik dalam payload initialData.
  var publicConfig = {
    namaLembaga: String(configMap.nama_lembaga || NAMA_LEMBAGA),
    noRekeningBsi: String(configMap.no_rekening_bsi || NO_REKENING_BSI),
    logoUrl: String(configMap.logo_url || ''),
    logoDriveId: String(configMap.logo_drive_id || ''),
    driveFolderId: String(configMap.drive_folder_id || extractDriveFolderId_(DEFAULT_DRIVE_FOLDER_ID))
  };

  return {
    success: true,
    data: {
      config: publicConfig,
      kebutuhanKafalah: kebutuhanList,
      transaksi: transaksiList,
      masterKategori: kategoriList,
      masterSumberDana: sumberDanaList,
      logUploadPdf: logUploadList
    }
  };
}

function handleVerifyAdminCode_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  var code = String((payload && payload.adminCode) || '').trim();
  var valid = isAdminCodeValid_(ss, code);
  return {
    success: true,
    valid: valid,
    message: valid ? 'Kode akses valid.' : 'Kode akses admin tidak sesuai.'
  };
}

function handleUpdateAdminCode_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var newCode = String((payload && payload.newAdminCode) || '').trim();
  if (newCode.length < 1) {
    throw new Error('Kode akses admin baru tidak boleh kosong.');
  }

  var pengaturanSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  upsertConfigKey_(pengaturanSheet, 'admin_passcode', newCode);

  return {
    success: true,
    message: 'Kode akses admin berhasil diperbarui.'
  };
}

function handleUploadAppLogo_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var pengaturanSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  var configMap = readConfigMap_(pengaturanSheet);

  if (payload.resetToDefault === true) {
    upsertConfigKey_(pengaturanSheet, 'logo_url', '');
    upsertConfigKey_(pengaturanSheet, 'logo_drive_id', '');
    return {
      success: true,
      logoUrl: '',
      logoDriveId: '',
      message: 'Logo aplikasi dikembalikan ke ikon bawaan.'
    };
  }

  var base64Data = String(payload.base64Data || '');
  var mimeType = String(payload.mimeType || 'image/png');
  var originalName = String(payload.fileName || 'logo_aplikasi.png');

  if (!base64Data) {
    throw new Error('Data gambar logo tidak ditemukan.');
  }

  var cleanBase64 = base64Data.indexOf(',') > -1 ? base64Data.split(',')[1] : base64Data;
  var bytes = Utilities.base64Decode(cleanBase64);
  var ext = guessExtensionFromMime_(mimeType, originalName);
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Makassar', 'yyyyMMdd_HHmmss');
  var safeLogoName = 'Logo_Aplikasi_' + timestamp + '.' + ext;

  var folderInput = String(payload.driveFolderId || configMap.drive_folder_id || DEFAULT_DRIVE_FOLDER_ID || '').trim();
  var folderId = extractDriveFolderId_(folderInput);

  var blob = Utilities.newBlob(bytes, mimeType, safeLogoName);
  var file;
  if (folderId) {
    var folder = DriveApp.getFolderById(folderId);
    file = folder.createFile(blob);
  } else {
    file = DriveApp.createFile(blob);
  }

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Jika kebijakan domain membatasi publik, tetap simpan ID
  }

  var fileId = file.getId();
  var logoUrl = 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w512';

  upsertConfigKey_(pengaturanSheet, 'logo_url', logoUrl);
  upsertConfigKey_(pengaturanSheet, 'logo_drive_id', fileId);

  return {
    success: true,
    logoUrl: logoUrl,
    logoDriveId: fileId,
    fileName: safeLogoName,
    message: 'Logo aplikasi berhasil diunggah ke Google Drive dan diterapkan.'
  };
}

function handlePreviewCheckDuplicates_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  var items = Array.isArray(payload.transactions) ? payload.transactions : [];
  var existingIds = getExistingTxIdSet_(ss.getSheetByName(SHEET_NAMES.MUTASI));

  var seenInBatch = {};
  var results = items.map(function (tx, index) {
    var normalized = normalizeIncomingTx_(tx);
    var inDb = Boolean(existingIds[normalized.txId]);
    var inBatch = Boolean(seenInBatch[normalized.txId]);
    var isDup = inDb || inBatch;
    seenInBatch[normalized.txId] = true;
    return {
      index: index,
      txId: normalized.txId,
      isDuplicate: isDup,
      duplicateSource: inDb ? 'database' : (inBatch ? 'pdf' : '')
    };
  });

  var duplicateCount = results.filter(function (r) { return r.isDuplicate; }).length;
  var newCount = results.length - duplicateCount;

  return {
    success: true,
    totalChecked: results.length,
    newCount: newCount,
    duplicateCount: duplicateCount,
    items: results
  };
}

function handleImportMutasiBatch_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var mutasiSheet = ss.getSheetByName(SHEET_NAMES.MUTASI);
  ensureHeaders_(mutasiSheet, SHEET_SCHEMAS.Mutasi_Transaksi);

  var logSheet = ss.getSheetByName(SHEET_NAMES.LOG_UPLOAD);
  var pengaturanSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  var configMap = readConfigMap_(pengaturanSheet);

  var items = Array.isArray(payload.transactions) ? payload.transactions : [];
  if (items.length === 0) {
    throw new Error('Tidak ada data transaksi yang dikirim untuk diimpor.');
  }

  var periodeMutasi = normalizePeriode_(payload.periodeMutasi || (items[0] && items[0].periode) || '');
  var noRek = String(configMap.no_rekening_bsi || NO_REKENING_BSI).replace(/[^0-9A-Za-z]/g, '') || '7777767407';
  var originalFileName = String(payload.originalFileName || 'Mutasi_BSI.csv');
  var tz = Session.getScriptTimeZone() || 'Asia/Makassar';
  var stamp = Utilities.formatDate(new Date(), tz, 'yyyyMMdd_HHmmss');

  // Deteksi ekstensi & MIME asli file mutasi (CSV, XLSX, XLS, atau PDF)
  var fileInfo = resolveStatementFileMeta_(originalFileName, payload.fileMimeType);
  var formattedArchiveName = 'Mutasi_BSI_' + noRek + '_' + (periodeMutasi || 'PERIODE') + '_' + stamp + '.' + fileInfo.ext;

  var driveFileId = '';
  var driveFileUrl = '';

  // Simpan file mutasi asli (CSV / Excel / PDF) ke Google Drive apabila dikirim dalam Base64
  var rawBase64Payload = payload.fileBase64 || payload.pdfBase64 || '';
  if (rawBase64Payload) {
    var folderInput = String(payload.driveFolderId || configMap.drive_folder_id || DEFAULT_DRIVE_FOLDER_ID || '').trim();
    var folderId = extractDriveFolderId_(folderInput);

    var cleanBase64 = String(rawBase64Payload);
    if (cleanBase64.indexOf(',') > -1) {
      cleanBase64 = cleanBase64.split(',')[1];
    }
    var fileBytes = Utilities.base64Decode(cleanBase64);
    var archiveBlob = Utilities.newBlob(fileBytes, fileInfo.mimeType, formattedArchiveName);

    var archiveFile;
    if (folderId) {
      var targetFolder = DriveApp.getFolderById(folderId);
      archiveFile = targetFolder.createFile(archiveBlob);
    } else {
      archiveFile = DriveApp.createFile(archiveBlob);
    }

    driveFileId = archiveFile.getId();
    driveFileUrl = archiveFile.getUrl();
  }

  var existingIds = getExistingTxIdSet_(mutasiSheet);
  var seenInBatch = {};
  var rowsToInsert = [];
  var insertedTransactions = [];
  var duplicateSkippedCount = 0;
  var duplicateKeptCount = 0;
  var nowIso = formatIsoNow_();

  items.forEach(function (rawTx) {
    var tx = normalizeIncomingTx_(rawTx);
    var forceKeep = Boolean(rawTx && rawTx.forceKeepDuplicate === true);
    var isCollision = Boolean(existingIds[tx.txId] || seenInBatch[tx.txId]);
    var finalTxId = tx.txId;

    if (isCollision) {
      if (!forceKeep) {
        duplicateSkippedCount++;
        return;
      }
      // Admin memilih "Simpan Keduanya": beri akhiran unik agar kedua baris tetap tersimpan terpisah
      var dupCounter = 2;
      while (existingIds[tx.txId + '#DUP-' + dupCounter] || seenInBatch[tx.txId + '#DUP-' + dupCounter]) {
        dupCounter++;
      }
      finalTxId = tx.txId + '#DUP-' + dupCounter;
      duplicateKeptCount++;
    }

    seenInBatch[finalTxId] = true;
    existingIds[finalTxId] = true;

    var statusKlasifikasi = tx.kategori ? 'Sudah Diverifikasi' : 'Belum Diverifikasi';
    var sumberFinal = tx.tipe === 'CR' ? (tx.sumberDana || '') : '';
    var ketFinal = tx.keterangan || '';

    rowsToInsert.push({
      Tx_ID: finalTxId,
      Periode: tx.periode,
      Tanggal: tx.tanggal,
      Jam: tx.jam,
      FT_Number: tx.ftNumber,
      Deskripsi: tx.deskripsi,
      Tipe: tx.tipe,
      Nominal: tx.nominal,
      Saldo: tx.saldo,
      Kategori: tx.kategori || '',
      Sumber_Dana: sumberFinal,
      Keterangan_Manual: ketFinal,
      Status_Klasifikasi: statusKlasifikasi,
      Nama_File_Arsip: formattedArchiveName,
      Drive_File_ID: driveFileId,
      Created_At: nowIso
    });

    insertedTransactions.push({
      txId: finalTxId,
      periode: tx.periode,
      tanggal: tx.tanggal,
      jam: tx.jam,
      ftNumber: tx.ftNumber,
      deskripsi: tx.deskripsi,
      tipe: tx.tipe,
      nominal: tx.nominal,
      saldo: tx.saldo,
      kategori: tx.kategori || '',
      sumberDana: sumberFinal,
      keterangan: ketFinal,
      statusKlasifikasi: statusKlasifikasi,
      namaFileArsip: formattedArchiveName,
      driveFileId: driveFileId,
      createdAt: nowIso
    });
  });

  if (rowsToInsert.length > 0) {
    appendObjectsByHeader_(mutasiSheet, rowsToInsert);
  }

  // Catat ke tab Log_Upload_PDF
  var logId = 'LOG-' + stamp + '-' + Math.floor(Math.random() * 900 + 100);
  var logEntry = {
    ID_Log: logId,
    Waktu_Upload: nowIso,
    Periode_Mutasi: periodeMutasi,
    Nama_File_Asli: originalFileName,
    Nama_File_Drive: formattedArchiveName,
    Drive_File_ID: driveFileId,
    Link_Drive: driveFileUrl,
    Total_Terbaca: items.length,
    Transaksi_Baru: rowsToInsert.length,
    Transaksi_Duplikat: duplicateSkippedCount
  };
  appendObjectsByHeader_(logSheet, [logEntry]);

  var msgParts = [rowsToInsert.length + ' transaksi disimpan'];
  if (duplicateKeptCount > 0) {
    msgParts.push(duplicateKeptCount + ' duplikat disimpan keduanya');
  }
  if (duplicateSkippedCount > 0) {
    msgParts.push(duplicateSkippedCount + ' duplikat dilewati');
  }

  return {
    success: true,
    totalTerbaca: items.length,
    transaksiBaru: rowsToInsert.length,
    transaksiDuplikat: duplicateSkippedCount,
    duplikatDisimpan: duplicateKeptCount,
    namaFileDrive: formattedArchiveName,
    driveFileId: driveFileId,
    linkDrive: driveFileUrl,
    insertedTransactions: insertedTransactions,
    logEntry: {
      idLog: logEntry.ID_Log,
      waktuUpload: logEntry.Waktu_Upload,
      periodeMutasi: logEntry.Periode_Mutasi,
      namaFileAsli: logEntry.Nama_File_Asli,
      namaFileDrive: logEntry.Nama_File_Drive,
      driveFileId: logEntry.Drive_File_ID,
      linkDrive: logEntry.Link_Drive,
      totalTerbaca: logEntry.Total_Terbaca,
      transaksiBaru: logEntry.Transaksi_Baru,
      transaksiDuplikat: logEntry.Transaksi_Duplikat
    },
    message: 'Import selesai: ' + msgParts.join(', ') + '.'
  };
}

/**
 * Pembaruan banyak transaksi sekaligus (tiap baris bisa beda kategori, sumber dana, & keterangan)
 * dalam satu kali lock dan satu kali tulis Spreadsheet agar verifikasi di latar belakang super cepat.
 */
function handleBatchUpdateTransaksi_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.MUTASI);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Mutasi_Transaksi);

  var headerMap = getHeaderMap_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return {
      success: true,
      updatedCount: 0,
      message: 'Belum ada data transaksi di spreadsheet.'
    };
  }

  var updates = Array.isArray(payload.updates) ? payload.updates : [];
  if (updates.length === 0) {
    return {
      success: true,
      updatedCount: 0,
      message: 'Tidak ada perubahan yang dikirim.'
    };
  }

  var patchById = {};
  updates.forEach(function (u) {
    if (u && u.txId) {
      patchById[String(u.txId)] = u;
    }
  });

  var colTxId = headerMap.Tx_ID;
  var colTipe = headerMap.Tipe;
  var colKategori = headerMap.Kategori;
  var colSumber = headerMap.Sumber_Dana;
  var colKeterangan = headerMap.Keterangan_Manual;
  var colStatus = headerMap.Status_Klasifikasi;

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var updatedCount = 0;

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var rowTxId = String(row[colTxId - 1] || '');
    var patch = patchById[rowTxId];
    if (!patch) continue;

    var rowTipe = String(row[colTipe - 1] || '').toUpperCase();
    var existingStatus = String(row[colStatus - 1] || '').trim();
    var finalKategori = typeof patch.kategori === 'string'
      ? String(patch.kategori).trim()
      : String(row[colKategori - 1] || '').trim();

    var finalSumber = rowTipe === 'CR'
      ? (typeof patch.sumberDana === 'string'
          ? String(patch.sumberDana).trim()
          : String(row[colSumber - 1] || '').trim())
      : '';

    var finalKeterangan = typeof patch.keterangan === 'string'
      ? String(patch.keterangan).trim()
      : (colKeterangan ? String(row[colKeterangan - 1] || '').trim() : '');

    var finalStatus;
    if (patch.statusKlasifikasi === 'Diabaikan') {
      finalStatus = 'Diabaikan';
      finalKategori = '';
    } else if (patch.statusKlasifikasi === 'Belum Diverifikasi') {
      finalStatus = 'Belum Diverifikasi';
      if (typeof patch.kategori !== 'string') {
        finalKategori = '';
      }
    } else if (finalKategori !== '') {
      finalStatus = 'Sudah Diverifikasi';
    } else if (typeof patch.kategori === 'string' && finalKategori === '') {
      finalStatus = 'Belum Diverifikasi';
    } else {
      finalStatus = existingStatus === 'Diabaikan' ? 'Diabaikan' : 'Belum Diverifikasi';
    }

    row[colKategori - 1] = finalKategori;
    row[colSumber - 1] = finalSumber;
    if (colKeterangan) {
      row[colKeterangan - 1] = finalKeterangan;
    }
    row[colStatus - 1] = finalStatus;
    updatedCount++;
  }

  if (updatedCount > 0) {
    sheet.getRange(2, 1, values.length, lastCol).setValues(values);
  }

  return {
    success: true,
    updatedCount: updatedCount,
    message: updatedCount + ' transaksi berhasil disimpan.'
  };
}

function handleUpdateTransaksiKlasifikasi_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.MUTASI);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Mutasi_Transaksi);

  var headerMap = getHeaderMap_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('Belum ada data transaksi di spreadsheet.');
  }

  var targetIds = [];
  if (Array.isArray(payload.txIds) && payload.txIds.length > 0) {
    targetIds = payload.txIds.map(function (id) { return String(id); });
  } else if (payload.txId) {
    targetIds = [String(payload.txId)];
  } else {
    throw new Error('Parameter txId atau txIds wajib diisi.');
  }

  var targetSet = {};
  targetIds.forEach(function (id) { targetSet[id] = true; });

  var colTxId = headerMap.Tx_ID;
  var colTipe = headerMap.Tipe;
  var colKategori = headerMap.Kategori;
  var colSumber = headerMap.Sumber_Dana;
  var colKeterangan = headerMap.Keterangan_Manual;
  var colStatus = headerMap.Status_Klasifikasi;

  if (!colTxId || !colKategori || !colSumber || !colStatus) {
    throw new Error('Header tab Mutasi_Transaksi tidak lengkap. Jalankan setupDatabase() terlebih dahulu.');
  }

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var updatedCount = 0;

  var hasKategori = typeof payload.kategori === 'string';
  var hasSumber = typeof payload.sumberDana === 'string';
  var hasKeterangan = typeof payload.keterangan === 'string';
  var newKategori = hasKategori ? String(payload.kategori).trim() : null;
  var newSumber = hasSumber ? String(payload.sumberDana).trim() : null;
  var newKeterangan = hasKeterangan ? String(payload.keterangan).trim() : null;

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var rowTxId = String(row[colTxId - 1] || '');
    if (!targetSet[rowTxId]) {
      continue;
    }

    var rowTipe = String(row[colTipe - 1] || '').toUpperCase();
    var finalKategori = hasKategori ? newKategori : String(row[colKategori - 1] || '').trim();
    var finalSumber = rowTipe === 'CR'
      ? (hasSumber ? newSumber : String(row[colSumber - 1] || '').trim())
      : '';
    var finalKeterangan = hasKeterangan
      ? newKeterangan
      : (colKeterangan ? String(row[colKeterangan - 1] || '').trim() : '');

    var finalStatus = finalKategori !== ''
      ? 'Sudah Diverifikasi'
      : 'Belum Diverifikasi';

    if (payload.statusKlasifikasi === 'Diabaikan') {
      finalStatus = 'Diabaikan';
      finalKategori = '';
    } else if (
      payload.statusKlasifikasi === 'Belum Diverifikasi' ||
      payload.statusKlasifikasi === 'Sudah Diverifikasi' ||
      payload.statusKlasifikasi === 'Belum Ditandai' ||
      payload.statusKlasifikasi === 'Sudah Ditandai'
    ) {
      finalStatus =
        payload.statusKlasifikasi === 'Sudah Diverifikasi' ||
        payload.statusKlasifikasi === 'Sudah Ditandai'
          ? 'Sudah Diverifikasi'
          : 'Belum Diverifikasi';
    }

    row[colKategori - 1] = finalKategori;
    row[colSumber - 1] = finalSumber;
    if (colKeterangan) {
      row[colKeterangan - 1] = finalKeterangan;
    }
    row[colStatus - 1] = finalStatus;
    updatedCount++;
  }

  if (updatedCount > 0) {
    sheet.getRange(2, 1, values.length, lastCol).setValues(values);
  }

  return {
    success: true,
    updatedCount: updatedCount,
    message: updatedCount + ' transaksi berhasil diperbarui klasifikasinya.'
  };
}

function handleDeleteTransaksi_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.MUTASI);
  var headerMap = getHeaderMap_(sheet);
  var colTxId = headerMap.Tx_ID;
  var txId = String(payload.txId || '').trim();
  if (!txId) {
    throw new Error('Tx_ID wajib disertakan untuk menghapus transaksi.');
  }

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('Data transaksi kosong.');
  }

  var idValues = sheet.getRange(2, colTxId, lastRow - 1, 1).getValues();
  for (var i = idValues.length - 1; i >= 0; i--) {
    if (String(idValues[i][0] || '') === txId) {
      sheet.deleteRow(i + 2);
      return {
        success: true,
        message: 'Transaksi berhasil dihapus.'
      };
    }
  }

  throw new Error('Transaksi dengan Tx_ID tersebut tidak ditemukan.');
}

function handleSaveKebutuhanKafalah_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.KEBUTUHAN);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Kebutuhan_Kafalah);
  var headerMap = getHeaderMap_(sheet);

  var periode = normalizePeriode_(payload.periode);
  if (!/^\d{4}-\d{2}$/.test(periode)) {
    throw new Error('Format periode wajib YYYY-MM (contoh: 2026-10).');
  }

  var jumlahDai = Math.max(0, toNumber_(payload.jumlahDai));
  var nominalDai = Math.max(0, toNumber_(payload.nominalDai));
  var jumlahDaiyah = Math.max(0, toNumber_(payload.jumlahDaiyah));
  var nominalDaiyah = Math.max(0, toNumber_(payload.nominalDaiyah));
  var jumlahTimLajnah = Math.max(0, toNumber_(payload.jumlahTimLajnah));
  var nominalTimLajnah = Math.max(0, toNumber_(payload.nominalTimLajnah));
  var jumlahSupportLainnya = Math.max(0, toNumber_(payload.jumlahSupportLainnya));
  var nominalSupportLainnya = Math.max(0, toNumber_(payload.nominalSupportLainnya));

  var totalPenerima = jumlahDai + jumlahDaiyah + jumlahTimLajnah + jumlahSupportLainnya;
  var totalKebutuhan = nominalDai + nominalDaiyah + nominalTimLajnah + nominalSupportLainnya;
  var catatan = String(payload.catatan || '').trim();
  var nowIso = formatIsoNow_();

  var idKebutuhan = String(payload.idKebutuhan || '').trim();
  var lastRow = sheet.getLastRow();
  var foundRowNumber = -1;

  if (lastRow > 1) {
    var rows = readSheetAsObjects_(sheet);
    for (var i = 0; i < rows.length; i++) {
      var existingId = String(rows[i].ID_Kebutuhan || '');
      var existingPeriode = normalizePeriode_(rows[i].Periode);
      if ((idKebutuhan && existingId === idKebutuhan) || existingPeriode === periode) {
        foundRowNumber = i + 2;
        idKebutuhan = existingId || idKebutuhan;
        break;
      }
    }
  }

  if (!idKebutuhan) {
    idKebutuhan = 'KEB-' + periode.replace('-', '');
  }

  var record = {
    ID_Kebutuhan: idKebutuhan,
    Periode: periode,
    Jumlah_Dai: jumlahDai,
    Nominal_Dai: nominalDai,
    Jumlah_Daiyah: jumlahDaiyah,
    Nominal_Daiyah: nominalDaiyah,
    Jumlah_Tim_Lajnah: jumlahTimLajnah,
    Nominal_Tim_Lajnah: nominalTimLajnah,
    Jumlah_Support_Lainnya: jumlahSupportLainnya,
    Nominal_Support_Lainnya: nominalSupportLainnya,
    Total_Penerima: totalPenerima,
    Total_Kebutuhan: totalKebutuhan,
    Catatan: catatan,
    Updated_At: nowIso
  };

  if (foundRowNumber > 0) {
    updateRowByHeader_(sheet, headerMap, foundRowNumber, record);
  } else {
    appendObjectsByHeader_(sheet, [record]);
  }

  return {
    success: true,
    item: {
      idKebutuhan: record.ID_Kebutuhan,
      periode: record.Periode,
      jumlahDai: record.Jumlah_Dai,
      nominalDai: record.Nominal_Dai,
      jumlahDaiyah: record.Jumlah_Daiyah,
      nominalDaiyah: record.Nominal_Daiyah,
      jumlahTimLajnah: record.Jumlah_Tim_Lajnah,
      nominalTimLajnah: record.Nominal_Tim_Lajnah,
      jumlahSupportLainnya: record.Jumlah_Support_Lainnya,
      nominalSupportLainnya: record.Nominal_Support_Lainnya,
      totalPenerima: record.Total_Penerima,
      totalKebutuhan: record.Total_Kebutuhan,
      catatan: record.Catatan,
      updatedAt: record.Updated_At
    },
    message: 'Kebutuhan kafalah periode ' + periode + ' berhasil disimpan.'
  };
}

function handleDeleteKebutuhanKafalah_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.KEBUTUHAN);
  var headerMap = getHeaderMap_(sheet);
  var colId = headerMap.ID_Kebutuhan;
  var idKebutuhan = String(payload.idKebutuhan || '').trim();

  if (!idKebutuhan) {
    throw new Error('ID_Kebutuhan wajib disertakan.');
  }

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('Data kebutuhan kafalah kosong.');
  }

  var idValues = sheet.getRange(2, colId, lastRow - 1, 1).getValues();
  for (var i = idValues.length - 1; i >= 0; i--) {
    if (String(idValues[i][0] || '') === idKebutuhan) {
      sheet.deleteRow(i + 2);
      return {
        success: true,
        message: 'Data kebutuhan kafalah berhasil dihapus.'
      };
    }
  }

  throw new Error('Data kebutuhan kafalah tidak ditemukan.');
}

function handleSaveMasterKategori_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.KATEGORI);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Master_Kategori);
  var headerMap = getHeaderMap_(sheet);

  if (payload.mode === 'delete') {
    var deleteId = String(payload.idKategori || '').trim();
    if (!deleteId) throw new Error('ID_Kategori wajib diisi untuk menghapus.');
    var deleted = deleteRowByKey_(sheet, headerMap.ID_Kategori, deleteId);
    if (!deleted) throw new Error('Kategori tidak ditemukan.');
    return { success: true, message: 'Master kategori berhasil dihapus.' };
  }

  var namaKategori = String(payload.namaKategori || '').trim();
  if (!namaKategori) {
    throw new Error('Nama kategori tidak boleh kosong.');
  }

  var idKategori = String(payload.idKategori || '').trim();
  var berlakuUntuk = normalizeBerlakuUntuk_(payload.berlakuUntuk);
  var warnaBadge = String(payload.warnaBadge || 'emerald').trim();
  var aktif = toBoolean_(payload.aktif, true);

  var lastRow = sheet.getLastRow();
  var foundRowNumber = -1;
  var existingUrutan = 0;

  if (lastRow > 1 && idKategori) {
    var idValues = sheet.getRange(2, headerMap.ID_Kategori, lastRow - 1, 1).getValues();
    for (var i = 0; i < idValues.length; i++) {
      if (String(idValues[i][0] || '') === idKategori) {
        foundRowNumber = i + 2;
        if (headerMap.Urutan) {
          existingUrutan = toNumber_(sheet.getRange(foundRowNumber, headerMap.Urutan).getValue());
        }
        break;
      }
    }
  }

  if (!idKategori) {
    idKategori = 'KAT-' + Utilities.formatDate(new Date(), 'GMT+8', 'HHmmss') + Math.floor(Math.random() * 90 + 10);
  }

  var finalUrutan = existingUrutan > 0 ? existingUrutan : Math.max(1, lastRow);
  if (payload.urutan !== undefined && toNumber_(payload.urutan) > 0) {
    finalUrutan = toNumber_(payload.urutan);
  } else if (foundRowNumber < 0) {
    var existingRows = readSheetAsObjects_(sheet);
    var maxOrder = existingRows.length;
    existingRows.forEach(function (r) {
      var u = toNumber_(r.Urutan);
      if (u > maxOrder) maxOrder = u;
    });
    finalUrutan = maxOrder + 1;
  }

  var record = {
    ID_Kategori: idKategori,
    Nama_Kategori: namaKategori,
    Berlaku_Untuk: berlakuUntuk,
    Warna_Badge: warnaBadge,
    Aktif: aktif,
    Urutan: finalUrutan
  };

  if (foundRowNumber > 0) {
    updateRowByHeader_(sheet, headerMap, foundRowNumber, record);
  } else {
    appendObjectsByHeader_(sheet, [record]);
  }

  return {
    success: true,
    item: {
      idKategori: record.ID_Kategori,
      namaKategori: record.Nama_Kategori,
      berlakuUntuk: record.Berlaku_Untuk,
      warnaBadge: record.Warna_Badge,
      aktif: record.Aktif,
      urutan: record.Urutan
    },
    message: 'Master kategori berhasil disimpan.'
  };
}

function handleSaveMasterSumberDana_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.SUMBER_DANA);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Master_Sumber_Dana);
  var headerMap = getHeaderMap_(sheet);

  if (payload.mode === 'delete') {
    var deleteId = String(payload.idSumber || '').trim();
    if (!deleteId) throw new Error('ID_Sumber wajib diisi untuk menghapus.');
    var deleted = deleteRowByKey_(sheet, headerMap.ID_Sumber, deleteId);
    if (!deleted) throw new Error('Sumber dana tidak ditemukan.');
    return { success: true, message: 'Master sumber dana berhasil dihapus.' };
  }

  var namaSumber = String(payload.namaSumber || '').trim();
  if (!namaSumber) {
    throw new Error('Nama sumber dana tidak boleh kosong.');
  }

  var idSumber = String(payload.idSumber || '').trim();
  var keterangan = String(payload.keterangan || '').trim();
  var aktif = toBoolean_(payload.aktif, true);

  var lastRow = sheet.getLastRow();
  var foundRowNumber = -1;
  var existingUrutan = 0;

  if (lastRow > 1 && idSumber) {
    var idValues = sheet.getRange(2, headerMap.ID_Sumber, lastRow - 1, 1).getValues();
    for (var i = 0; i < idValues.length; i++) {
      if (String(idValues[i][0] || '') === idSumber) {
        foundRowNumber = i + 2;
        if (headerMap.Urutan) {
          existingUrutan = toNumber_(sheet.getRange(foundRowNumber, headerMap.Urutan).getValue());
        }
        break;
      }
    }
  }

  if (!idSumber) {
    idSumber = 'SBR-' + Utilities.formatDate(new Date(), 'GMT+8', 'HHmmss') + Math.floor(Math.random() * 90 + 10);
  }

  var finalUrutan = existingUrutan > 0 ? existingUrutan : Math.max(1, lastRow);
  if (payload.urutan !== undefined && toNumber_(payload.urutan) > 0) {
    finalUrutan = toNumber_(payload.urutan);
  } else if (foundRowNumber < 0) {
    var existingRows = readSheetAsObjects_(sheet);
    var maxOrder = existingRows.length;
    existingRows.forEach(function (r) {
      var u = toNumber_(r.Urutan);
      if (u > maxOrder) maxOrder = u;
    });
    finalUrutan = maxOrder + 1;
  }

  var record = {
    ID_Sumber: idSumber,
    Nama_Sumber: namaSumber,
    Keterangan: keterangan,
    Aktif: aktif,
    Urutan: finalUrutan
  };

  if (foundRowNumber > 0) {
    updateRowByHeader_(sheet, headerMap, foundRowNumber, record);
  } else {
    appendObjectsByHeader_(sheet, [record]);
  }

  return {
    success: true,
    item: {
      idSumber: record.ID_Sumber,
      namaSumber: record.Nama_Sumber,
      keterangan: record.Keterangan,
      aktif: record.Aktif,
      urutan: record.Urutan
    },
    message: 'Master sumber dana berhasil disimpan.'
  };
}

/**
 * Menambahkan banyak Master Kategori sekaligus dalam satu operasi tulis Spreadsheet
 */
function handleBatchSaveMasterKategori_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.KATEGORI);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Master_Kategori);

  var items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) {
    throw new Error('Daftar kategori yang akan disimpan masih kosong.');
  }

  var existingRows = readSheetAsObjects_(sheet);
  var existingNames = {};
  var maxOrder = existingRows.length;
  existingRows.forEach(function (r) {
    var nm = String(r.Nama_Kategori || '').trim().toLowerCase();
    if (nm) existingNames[nm] = true;
    var u = toNumber_(r.Urutan);
    if (u > maxOrder) maxOrder = u;
  });

  var rowsToInsert = [];
  var savedItems = [];
  var skippedCount = 0;
  var baseStamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Makassar', 'HHmmss');

  items.forEach(function (raw, idx) {
    var nama = String((raw && raw.namaKategori) || '').trim();
    if (!nama) return;
    if (existingNames[nama.toLowerCase()]) {
      skippedCount++;
      return;
    }

    var berlaku = normalizeBerlakuUntuk_(raw.berlakuUntuk);
    var warna = String(raw.warnaBadge || (berlaku === 'DB' ? 'dark-emerald' : 'light-mint')).trim();
    var aktif = toBoolean_(raw.aktif, true);
    var idKat = 'KAT-' + baseStamp + '-' + ('0' + (idx + 1)).slice(-2) + Math.floor(Math.random() * 90 + 10);
    maxOrder++;

    existingNames[nama.toLowerCase()] = true;
    rowsToInsert.push({
      ID_Kategori: idKat,
      Nama_Kategori: nama,
      Berlaku_Untuk: berlaku,
      Warna_Badge: warna,
      Aktif: aktif,
      Urutan: maxOrder
    });

    savedItems.push({
      idKategori: idKat,
      namaKategori: nama,
      berlakuUntuk: berlaku,
      warnaBadge: warna,
      aktif: aktif,
      urutan: maxOrder
    });
  });

  if (rowsToInsert.length > 0) {
    appendObjectsByHeader_(sheet, rowsToInsert);
  }

  var msg = savedItems.length + ' kategori baru berhasil ditambahkan sekaligus.';
  if (skippedCount > 0) {
    msg += ' (' + skippedCount + ' nama yang sudah ada dilewati.)';
  }

  return {
    success: true,
    items: savedItems,
    skippedCount: skippedCount,
    message: msg
  };
}

/**
 * Menyimpan urutan tampilan (atas ke bawah) untuk Master Kategori dalam 1 kali tulis Spreadsheet
 */
function handleReorderMasterKategori_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.KATEGORI);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Master_Kategori);
  var headerMap = getHeaderMap_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { success: true, message: 'Tidak ada kategori untuk diurutkan.' };
  }

  var orderedIds = Array.isArray(payload.orderedIds) ? payload.orderedIds : [];
  var rankMap = {};
  orderedIds.forEach(function (id, idx) {
    var key = String(id || '').trim();
    if (key) rankMap[key] = idx + 1;
  });

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var colId = headerMap.ID_Kategori - 1;
  var colUrutan = headerMap.Urutan - 1;
  var fallbackOrder = orderedIds.length + 1;

  for (var i = 0; i < values.length; i++) {
    var rowId = String(values[i][colId] || '').trim();
    if (rankMap[rowId]) {
      values[i][colUrutan] = rankMap[rowId];
    } else {
      values[i][colUrutan] = fallbackOrder++;
    }
  }

  sheet.getRange(2, 1, values.length, lastCol).setValues(values);
  return {
    success: true,
    message: 'Urutan Master Kategori berhasil disimpan.'
  };
}

/**
 * Menambahkan banyak Master Sumber Dana sekaligus dalam satu operasi tulis Spreadsheet
 */
function handleBatchSaveMasterSumberDana_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.SUMBER_DANA);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Master_Sumber_Dana);

  var items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) {
    throw new Error('Daftar sumber dana yang akan disimpan masih kosong.');
  }

  var existingRows = readSheetAsObjects_(sheet);
  var existingNames = {};
  var maxOrder = existingRows.length;
  existingRows.forEach(function (r) {
    var nm = String(r.Nama_Sumber || '').trim().toLowerCase();
    if (nm) existingNames[nm] = true;
    var u = toNumber_(r.Urutan);
    if (u > maxOrder) maxOrder = u;
  });

  var rowsToInsert = [];
  var savedItems = [];
  var skippedCount = 0;
  var baseStamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Makassar', 'HHmmss');

  items.forEach(function (raw, idx) {
    var nama = String((raw && raw.namaSumber) || '').trim();
    if (!nama) return;
    if (existingNames[nama.toLowerCase()]) {
      skippedCount++;
      return;
    }

    var ket = String((raw && raw.keterangan) || '').trim();
    var aktif = toBoolean_(raw.aktif, true);
    var idSbr = 'SBR-' + baseStamp + '-' + ('0' + (idx + 1)).slice(-2) + Math.floor(Math.random() * 90 + 10);
    maxOrder++;

    existingNames[nama.toLowerCase()] = true;
    rowsToInsert.push({
      ID_Sumber: idSbr,
      Nama_Sumber: nama,
      Keterangan: ket,
      Aktif: aktif,
      Urutan: maxOrder
    });

    savedItems.push({
      idSumber: idSbr,
      namaSumber: nama,
      keterangan: ket,
      aktif: aktif,
      urutan: maxOrder
    });
  });

  if (rowsToInsert.length > 0) {
    appendObjectsByHeader_(sheet, rowsToInsert);
  }

  var msg = savedItems.length + ' sumber dana baru berhasil ditambahkan sekaligus.';
  if (skippedCount > 0) {
    msg += ' (' + skippedCount + ' nama yang sudah ada dilewati.)';
  }

  return {
    success: true,
    items: savedItems,
    skippedCount: skippedCount,
    message: msg
  };
}

/**
 * Menyimpan urutan tampilan (atas ke bawah) untuk Master Sumber Dana dalam 1 kali tulis Spreadsheet
 */
function handleReorderMasterSumberDana_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.SUMBER_DANA);
  ensureHeaders_(sheet, SHEET_SCHEMAS.Master_Sumber_Dana);
  var headerMap = getHeaderMap_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { success: true, message: 'Tidak ada sumber dana untuk diurutkan.' };
  }

  var orderedIds = Array.isArray(payload.orderedIds) ? payload.orderedIds : [];
  var rankMap = {};
  orderedIds.forEach(function (id, idx) {
    var key = String(id || '').trim();
    if (key) rankMap[key] = idx + 1;
  });

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var colId = headerMap.ID_Sumber - 1;
  var colUrutan = headerMap.Urutan - 1;
  var fallbackOrder = orderedIds.length + 1;

  for (var i = 0; i < values.length; i++) {
    var rowId = String(values[i][colId] || '').trim();
    if (rankMap[rowId]) {
      values[i][colUrutan] = rankMap[rowId];
    } else {
      values[i][colUrutan] = fallbackOrder++;
    }
  }

  sheet.getRange(2, 1, values.length, lastCol).setValues(values);
  return {
    success: true,
    message: 'Urutan Master Sumber Dana berhasil disimpan.'
  };
}

function handleSaveAppConfig_(payload) {
  var ss = ensureInitializedSpreadsheet_();
  assertAdminAuth_(ss, payload.adminCode);

  var sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);

  if (payload.driveFolderId !== undefined) {
    var extractedId = extractDriveFolderId_(String(payload.driveFolderId || ''));
    upsertConfigKey_(sheet, 'drive_folder_id', extractedId);
  }
  if (payload.namaLembaga !== undefined && String(payload.namaLembaga).trim() !== '') {
    upsertConfigKey_(sheet, 'nama_lembaga', String(payload.namaLembaga).trim());
  }
  if (payload.noRekeningBsi !== undefined && String(payload.noRekeningBsi).trim() !== '') {
    upsertConfigKey_(sheet, 'no_rekening_bsi', String(payload.noRekeningBsi).trim());
  }

  var updatedMap = readConfigMap_(sheet);
  return {
    success: true,
    config: {
      namaLembaga: String(updatedMap.nama_lembaga || NAMA_LEMBAGA),
      noRekeningBsi: String(updatedMap.no_rekening_bsi || NO_REKENING_BSI),
      logoUrl: String(updatedMap.logo_url || ''),
      logoDriveId: String(updatedMap.logo_drive_id || ''),
      driveFolderId: String(updatedMap.drive_folder_id || '')
    },
    message: 'Pengaturan aplikasi berhasil disimpan.'
  };
}

// ============================================================================
// UTILITAS INTERNAL & PEMETAAN DINAMIS BERDASARKAN NAMA HEADER
// ============================================================================

function ensureInitializedSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet aktif tidak ditemukan.');
  }
  var required = Object.keys(SHEET_SCHEMAS);
  var needSetup = false;
  for (var i = 0; i < required.length; i++) {
    if (!ss.getSheetByName(required[i])) {
      needSetup = true;
      break;
    }
  }
  if (needSetup) {
    setupDatabase();
  }
  return ss;
}

function withScriptLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var result = callback();
    return jsonResponse_(result);
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureHeaders_(sheet, expectedHeaders) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    return;
  }

  var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  var isEmptyHeaderRow = existingHeaders.every(function (h) { return h === ''; });
  if (isEmptyHeaderRow) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    return;
  }

  // Tambahkan header yang belum ada di ujung kanan tanpa merusak urutan kolom yang sudah ada
  var missing = [];
  expectedHeaders.forEach(function (h) {
    if (existingHeaders.indexOf(h) === -1) {
      missing.push(h);
    }
  });
  if (missing.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
}

function styleHeaderRow_(sheet, colCount) {
  var headerRange = sheet.getRange(1, 1, 1, Math.max(colCount, sheet.getLastColumn()));
  headerRange
    .setBackground('#047857')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
}

function getHeaderMap_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    return {};
  }
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || '').trim();
    if (key) {
      map[key] = i + 1;
    }
  }
  return map;
}

function readSheetAsObjects_(sheet) {
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var result = [];

  for (var r = 0; r < data.length; r++) {
    var rowArr = data[r];
    var isBlank = rowArr.every(function (cell) {
      return cell === '' || cell === null || cell === undefined;
    });
    if (isBlank) continue;

    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) {
        obj[headers[c]] = rowArr[c];
      }
    }
    result.push(obj);
  }
  return result;
}

function appendObjectsByHeader_(sheet, objects) {
  if (!objects || objects.length === 0) return;
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  var rowsMatrix = objects.map(function (obj) {
    return headers.map(function (h) {
      return obj.hasOwnProperty(h) ? obj[h] : '';
    });
  });

  var startRow = sheet.getLastRow() + 1;
  var targetRange = sheet.getRange(startRow, 1, rowsMatrix.length, lastCol);

  for (var c = 0; c < headers.length; c++) {
    if (TEXT_COLUMNS[headers[c]]) {
      sheet.getRange(startRow, c + 1, rowsMatrix.length, 1).setNumberFormat('@');
    }
  }

  targetRange.setValues(rowsMatrix);
}

function updateRowByHeader_(sheet, headerMap, rowNumber, obj) {
  var lastCol = sheet.getLastColumn();
  var rowValues = sheet.getRange(rowNumber, 1, 1, lastCol).getValues()[0];

  Object.keys(obj).forEach(function (key) {
    var colIdx = headerMap[key];
    if (colIdx) {
      if (TEXT_COLUMNS[key]) {
        sheet.getRange(rowNumber, colIdx).setNumberFormat('@');
      }
      rowValues[colIdx - 1] = obj[key];
    }
  });

  sheet.getRange(rowNumber, 1, 1, lastCol).setValues([rowValues]);
}

function deleteRowByKey_(sheet, colIdx, keyValue) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1 || !colIdx) return false;
  var values = sheet.getRange(2, colIdx, lastRow - 1, 1).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0] || '') === keyValue) {
      sheet.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function readConfigMap_(pengaturanSheet) {
  var rows = readSheetAsObjects_(pengaturanSheet);
  var map = {};
  rows.forEach(function (r) {
    var k = String(r.Kunci || '').trim();
    if (k) {
      map[k] = r.Nilai !== undefined && r.Nilai !== null ? String(r.Nilai) : '';
    }
  });
  return map;
}

function upsertConfigKey_(pengaturanSheet, key, value) {
  var headerMap = getHeaderMap_(pengaturanSheet);
  var lastRow = pengaturanSheet.getLastRow();
  var nowIso = formatIsoNow_();

  if (lastRow > 1 && headerMap.Kunci) {
    var keyValues = pengaturanSheet.getRange(2, headerMap.Kunci, lastRow - 1, 1).getValues();
    for (var i = 0; i < keyValues.length; i++) {
      if (String(keyValues[i][0] || '').trim() === key) {
        updateRowByHeader_(pengaturanSheet, headerMap, i + 2, {
          Kunci: key,
          Nilai: String(value),
          Diperbarui_Pada: nowIso
        });
        return;
      }
    }
  }

  appendObjectsByHeader_(pengaturanSheet, [{
    Kunci: key,
    Nilai: String(value),
    Diperbarui_Pada: nowIso
  }]);
}

function isAdminCodeValid_(ss, inputCode) {
  var configMap = readConfigMap_(ss.getSheetByName(SHEET_NAMES.PENGATURAN));
  var activeCode = String(configMap.admin_passcode || DEFAULT_ADMIN_PASSCODE).trim();
  return String(inputCode || '').trim() === activeCode;
}

function assertAdminAuth_(ss, inputCode) {
  if (!isAdminCodeValid_(ss, inputCode)) {
    throw new Error('Akses ditolak: Kode Akses Admin tidak valid.');
  }
}

function getExistingTxIdSet_(mutasiSheet) {
  var set = {};
  var headerMap = getHeaderMap_(mutasiSheet);
  var colTxId = headerMap.Tx_ID;
  var lastRow = mutasiSheet.getLastRow();
  if (!colTxId || lastRow <= 1) return set;

  var values = mutasiSheet.getRange(2, colTxId, lastRow - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    var id = String(values[i][0] || '').trim();
    if (id) set[id] = true;
  }
  return set;
}

function buildTxId_(tanggal, jam, ftNumber, tipe, nominal, saldo) {
  var cleanDate = normalizeDateValue_(tanggal);
  var cleanTime = normalizeTimeValue_(jam) || '00:00:00';
  var cleanFt = String(ftNumber || '').trim().toUpperCase() || 'NONFT';
  var cleanTipe = String(tipe || '').toUpperCase() === 'CR' ? 'CR' : 'DB';
  var cleanNom = toNumber_(nominal).toFixed(2);
  var cleanSaldo = toNumber_(saldo).toFixed(2);
  return [cleanDate, cleanTime, cleanFt, cleanTipe, cleanNom, cleanSaldo].join('|');
}

function normalizeIncomingTx_(tx) {
  var tanggal = normalizeDateValue_(tx.tanggal);
  var jam = normalizeTimeValue_(tx.jam) || '00:00:00';
  var ftNumber = String(tx.ftNumber || '').trim();
  var deskripsi = String(tx.deskripsi || '').replace(/\s+/g, ' ').trim();
  var tipe = String(tx.tipe || '').toUpperCase() === 'CR' ? 'CR' : 'DB';
  var nominal = toNumber_(tx.nominal);
  var saldo = toNumber_(tx.saldo);
  var periode = normalizePeriode_(tx.periode || (tanggal ? tanggal.substring(0, 7) : ''));
  var txId = buildTxId_(tanggal, jam, ftNumber, tipe, nominal, saldo);

  return {
    txId: txId,
    periode: periode,
    tanggal: tanggal,
    jam: jam,
    ftNumber: ftNumber,
    deskripsi: deskripsi,
    tipe: tipe,
    nominal: nominal,
    saldo: saldo,
    kategori: String(tx.kategori || '').trim(),
    sumberDana: String(tx.sumberDana || '').trim(),
    keterangan: String(tx.keterangan || '').trim()
  };
}

function extractDriveFolderId_(input) {
  var raw = String(input || '').trim();
  if (!raw) return '';
  var folderMatch = raw.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch && folderMatch[1]) {
    return folderMatch[1];
  }
  var idParamMatch = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch && idParamMatch[1]) {
    return idParamMatch[1];
  }
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

function guessExtensionFromMime_(mimeType, fileName) {
  var lowerMime = String(mimeType || '').toLowerCase();
  if (lowerMime.indexOf('svg') > -1) return 'svg';
  if (lowerMime.indexOf('png') > -1) return 'png';
  if (lowerMime.indexOf('webp') > -1) return 'webp';
  if (lowerMime.indexOf('jpeg') > -1 || lowerMime.indexOf('jpg') > -1) return 'jpg';
  var parts = String(fileName || '').split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : 'png';
}

function resolveStatementFileMeta_(fileName, rawMime) {
  var lowerName = String(fileName || '').toLowerCase();
  var lowerMime = String(rawMime || '').toLowerCase();
  if (lowerName.slice(-4) === '.csv' || lowerMime.indexOf('csv') > -1) {
    return { ext: 'csv', mimeType: 'text/csv' };
  }
  if (lowerName.slice(-5) === '.xlsx' || lowerMime.indexOf('spreadsheetml') > -1) {
    return { ext: 'xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }
  if (lowerName.slice(-4) === '.xls' || lowerMime.indexOf('ms-excel') > -1) {
    return { ext: 'xls', mimeType: 'application/vnd.ms-excel' };
  }
  return { ext: 'pdf', mimeType: 'application/pdf' };
}

function normalizePeriode_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Makassar', 'yyyy-MM');
  }
  var str = String(val).trim();
  var match = str.match(/(\d{4})[-/](\d{1,2})/);
  if (match) {
    var m = ('0' + match[2]).slice(-2);
    return match[1] + '-' + m;
  }
  return str;
}

function normalizeDateValue_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Makassar', 'yyyy-MM-dd');
  }
  var str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  var dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return dmy[3] + '-' + ('0' + dmy[2]).slice(-2) + '-' + ('0' + dmy[1]).slice(-2);
  }
  return str;
}

function normalizeTimeValue_(val) {
  if (!val) return '00:00:00';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Makassar', 'HH:mm:ss');
  }
  var str = String(val).trim();
  var match = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (match) {
    return ('0' + match[1]).slice(-2) + ':' + match[2] + ':' + (match[3] || '00');
  }
  return '00:00:00';
}

function normalizeBerlakuUntuk_(val) {
  var str = String(val || '').trim();
  var upper = str.toUpperCase();
  if (upper === 'CR') return 'CR';
  if (upper === 'DB') return 'DB';
  return 'Keduanya';
}

function toNumber_(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (val === null || val === undefined || val === '') return 0;
  var str = String(val).trim().replace(/[^0-9.,-]/g, '');
  if (!str) return 0;
  var lastComma = str.lastIndexOf(',');
  var lastDot = str.lastIndexOf('.');
  if (lastComma > lastDot) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else {
    str = str.replace(/,/g, '');
  }
  var num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

function toBoolean_(val, defaultVal) {
  if (typeof val === 'boolean') return val;
  if (val === undefined || val === null || val === '') return Boolean(defaultVal);
  var s = String(val).trim().toUpperCase();
  if (s === 'TRUE' || s === '1' || s === 'YA' || s === 'AKTIF') return true;
  if (s === 'FALSE' || s === '0' || s === 'TIDAK' || s === 'NONAKTIF') return false;
  return Boolean(defaultVal);
}

function formatIsoNow_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Makassar', "yyyy-MM-dd'T'HH:mm:ssXXX");
}
