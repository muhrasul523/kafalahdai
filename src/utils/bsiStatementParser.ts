import * as XLSX from 'xlsx';
import type {
  BalanceAuditResult,
  MasterKategori,
  MasterSumberDana,
  ParsedBsiTransaction,
  StatementExtractionResult,
  TxType,
} from '../types/kafalah';
import { extractBsiMutasiFromPdf } from './bsiPdfParser';
import { buildTxId } from './formatters';

interface PatenRuleResult {
  tipe: TxType;
  kategori: string;
  sumberDana: string;
  reason: string;
}

/**
 * Mengklasifikasikan otomatis transaksi bank yang format keterangannya sudah paten di BSI:
 * 1. Biaya Administrasi / Biaya Pemindahbukuan e-Banking -> DB | Biaya Admin Bank
 * 2. Pajak -> DB | Pajak Bank
 * 3. Bagi Hasil atau Bonus -> CR | Bagi Hasil Bank (Sumber Dana: Bank / Bagi Hasil)
 */
export function detectPatenBankClassification(
  deskripsi: string,
  tipe: TxType,
  masterKategori: MasterKategori[],
  masterSumberDana: MasterSumberDana[]
): PatenRuleResult | null {
  const clean = deskripsi.replace(/\s+/g, ' ').trim();
  const lower = clean.toLowerCase();

  const findCategoryByKeywords = (
    targetTipe: TxType,
    keywords: string[],
    fallbackName: string
  ): string => {
    const active = masterKategori.filter(
      (k) => k.aktif && (k.berlakuUntuk === targetTipe || k.berlakuUntuk === 'Keduanya')
    );
    // Prioritas 1: cocok persis dengan nama fallback
    const exact = active.find(
      (k) => k.namaKategori.trim().toLowerCase() === fallbackName.toLowerCase()
    );
    if (exact) return exact.namaKategori;

    // Prioritas 2: mengandung salah satu kata kunci spesifik
    for (const kw of keywords) {
      const hit = active.find((k) => k.namaKategori.toLowerCase().includes(kw));
      if (hit) return hit.namaKategori;
    }

    return fallbackName;
  };

  const findBankSource = (): string => {
    const active = masterSumberDana.filter((s) => s.aktif);
    const hit = active.find((s) => {
      const n = s.namaSumber.toLowerCase();
      return n.includes('bagi hasil') || n.includes('bank') || n.includes('bsi');
    });
    return hit ? hit.namaSumber : 'Bank / Bagi Hasil';
  };

  // 1. Biaya Administrasi & Biaya Pemindahbukuan e-Banking (selalu DB)
  if (
    /^biaya\s+administrasi\b/i.test(clean) ||
    /^biaya\s+pemindahbukuan\b/i.test(clean) ||
    /^biaya\s+admin\b/i.test(clean) ||
    lower === 'biaya administrasi' ||
    lower.startsWith('biaya pemindahbukuan e-banking')
  ) {
    return {
      tipe: 'DB',
      kategori: findCategoryByKeywords('DB', ['biaya admin', 'admin bank', 'administrasi'], 'Biaya Admin Bank'),
      sumberDana: '',
      reason: 'Otomatis: Biaya Admin Bank (Paten BSI)',
    };
  }

  // 2. Pajak (selalu DB)
  if (
    /^pajak(\s|$)/i.test(clean) ||
    lower === 'pajak' ||
    lower.startsWith('pajak bagi hasil') ||
    lower.startsWith('pajak bank')
  ) {
    return {
      tipe: 'DB',
      kategori: findCategoryByKeywords('DB', ['pajak'], 'Pajak Bank'),
      sumberDana: '',
      reason: 'Otomatis: Pajak Bank (Paten BSI)',
    };
  }

  // 3. Bagi Hasil atau Bonus (selalu CR)
  if (
    /^bagi\s+hasil\b/i.test(clean) ||
    lower.includes('bagi hasil atau bonus') ||
    (tipe === 'CR' && lower === 'bonus')
  ) {
    return {
      tipe: 'CR',
      kategori: findCategoryByKeywords('CR', ['bagi hasil', 'bonus'], 'Bagi Hasil Bank'),
      sumberDana: findBankSource(),
      reason: 'Otomatis: Bagi Hasil Bank (Paten BSI)',
    };
  }

  return null;
}

export function applyAutoClassificationToTransactions(
  transactions: ParsedBsiTransaction[],
  masterKategori: MasterKategori[],
  masterSumberDana: MasterSumberDana[]
): { transactions: ParsedBsiTransaction[]; autoClassifiedCount: number } {
  let autoClassifiedCount = 0;
  const enriched = transactions.map((tx) => {
    const paten = detectPatenBankClassification(
      tx.deskripsi,
      tx.tipe,
      masterKategori,
      masterSumberDana
    );
    if (!paten) {
      return {
        ...tx,
        kategori: tx.kategori || '',
        sumberDana: tx.sumberDana || '',
        statusKlasifikasi: tx.statusKlasifikasi || ('Belum Diverifikasi' as const),
      };
    }

    autoClassifiedCount += 1;
    // Pastikan tipe CR/DB sesuai paten dan txId sinkron jika tipe berubah
    const finalTipe = paten.tipe;
    const finalTxId =
      finalTipe === tx.tipe
        ? tx.txId
        : buildTxId(tx.tanggal, tx.jam, tx.ftNumber, finalTipe, tx.nominal, tx.saldo);

    return {
      ...tx,
      txId: finalTxId,
      tipe: finalTipe,
      kategori: paten.kategori,
      sumberDana: paten.sumberDana,
      statusKlasifikasi: 'Sudah Diverifikasi' as const,
      autoClassifiedReason: paten.reason,
    };
  });

  return { transactions: enriched, autoClassifiedCount };
}

/**
 * Audit rekonsiliasi saldo baris-per-baris untuk memastikan akurasi 100%
 */
export function auditBalanceContinuity(
  transactions: ParsedBsiTransaction[]
): BalanceAuditResult {
  if (transactions.length === 0) {
    return {
      checkedCount: 0,
      mismatchCount: 0,
      openingBalance: null,
      closingBalance: null,
      expectedClosingBalance: null,
      isPerfectMatch: false,
    };
  }

  const first = transactions[0];
  const last = transactions[transactions.length - 1];
  const openingBalance =
    first.saldo > 0
      ? Number(
          (first.tipe === 'CR'
            ? first.saldo - first.nominal
            : first.saldo + first.nominal
          ).toFixed(2)
        )
      : null;

  let checkedCount = 0;
  let mismatchCount = 0;

  for (let i = 1; i < transactions.length; i++) {
    const prev = transactions[i - 1];
    const curr = transactions[i];
    if (prev.saldo <= 0 || curr.saldo <= 0) continue;

    checkedCount += 1;
    const expected =
      curr.tipe === 'CR' ? prev.saldo + curr.nominal : prev.saldo - curr.nominal;
    if (Math.abs(expected - curr.saldo) > 0.05) {
      mismatchCount += 1;
    }
  }

  let totalCr = 0;
  let totalDb = 0;
  for (const tx of transactions) {
    if (tx.tipe === 'CR') totalCr += tx.nominal;
    else totalDb += tx.nominal;
  }

  const closingBalance = last.saldo > 0 ? Number(last.saldo.toFixed(2)) : null;
  const expectedClosingBalance =
    openingBalance !== null
      ? Number((openingBalance + totalCr - totalDb).toFixed(2))
      : null;

  const closingMatches =
    closingBalance !== null &&
    expectedClosingBalance !== null &&
    Math.abs(closingBalance - expectedClosingBalance) <= 0.05;

  return {
    checkedCount,
    mismatchCount,
    openingBalance,
    closingBalance,
    expectedClosingBalance,
    isPerfectMatch: checkedCount > 0 && mismatchCount === 0 && closingMatches,
  };
}

/**
 * Parser CSV standar RFC-4180 (menangani BOM UTF-8, tanda kutip dengan koma di dalamnya,
 * baris baru Windows/Unix, dan koma ekstra di akhir baris BSI).
 */
function parseCsvToMatrix(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const char = cleaned[i];
    const nextChar = cleaned[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (char === '\r' && nextChar === '\n') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i += 1;
      } else if (char === '\n' || char === '\r') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell !== ''));
}

function parseFlexibleNumber(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.abs(raw) : 0;
  }
  const str = String(raw ?? '')
    .replace(/\b(IDR|RP|CR|DB)\b/gi, '')
    .replace(/[+\s]/g, '')
    .trim();
  if (!str || str === '-') return 0;

  const lastComma = str.lastIndexOf(',');
  const lastDot = str.lastIndexOf('.');
  let normalized = str;

  if (lastComma > lastDot) {
    // Format Indonesia: 1.250.000,00
    normalized = str.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    // Format BSI CSV/Excel: 3,600,000.00
    const afterDot = str.substring(lastDot + 1);
    if (afterDot.length <= 2) {
      normalized = str.replace(/,/g, '');
    } else {
      normalized = str.replace(/\./g, '');
    }
  } else if (lastComma > -1) {
    const afterComma = str.substring(lastComma + 1);
    normalized = afterComma.length <= 2 ? str.replace(',', '.') : str.replace(/,/g, '');
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function parseDateAndTimeCell(raw: unknown): { tanggal: string; jam: string } | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    const hh = String(raw.getHours()).padStart(2, '0');
    const mm = String(raw.getMinutes()).padStart(2, '0');
    const ss = String(raw.getSeconds()).padStart(2, '0');
    return { tanggal: `${y}-${m}-${d}`, jam: `${hh}:${mm}:${ss}` };
  }

  // Excel serial date number
  if (typeof raw === 'number' && raw > 30000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return {
        tanggal: `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`,
        jam: `${String(parsed.H || 0).padStart(2, '0')}:${String(parsed.M || 0).padStart(2, '0')}:${String(Math.floor(parsed.S || 0)).padStart(2, '0')}`,
      };
    }
  }

  const str = String(raw ?? '').trim();
  if (!str) return null;

  // Format BSI CSV: "2026-11-01 16:10:08" atau "2026/11/01 16:10:08"
  const ymd = str.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (ymd) {
    return {
      tanggal: `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`,
      jam: ymd[4]
        ? `${ymd[4].padStart(2, '0')}:${ymd[5]}:${ymd[6] || '00'}`
        : '00:00:00',
    };
  }

  // Format DD/MM/YYYY HH:mm:ss atau DD-MM-YYYY
  const dmy = str.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|\d{2})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return {
      tanggal: `${year}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`,
      jam: dmy[4]
        ? `${dmy[4].padStart(2, '0')}:${dmy[5]}:${dmy[6] || '00'}`
        : '00:00:00',
    };
  }

  return null;
}

function detectAccountFromFileNameOrRows(fileName: string, matrix: unknown[][]): string {
  const fromName = fileName.match(/\b(\d{10,16})\b/);
  if (fromName) return fromName[1];

  for (const row of matrix.slice(0, 15)) {
    const joined = row.map((c) => String(c ?? '')).join(' ');
    const accMatch = joined.match(/(?:rekening|account|no\.?\s*rek)[^0-9]{0,16}(\d{8,16})/i);
    if (accMatch) return accMatch[1];
  }

  // Cek referensi non-FT BSI seperti "7777767407.10.202611"
  for (const row of matrix) {
    for (const cell of row) {
      const s = String(cell ?? '').trim();
      const refMatch = s.match(/^(\d{10})(?:\.\d+\.\d+)?$/);
      if (refMatch) return refMatch[1];
    }
  }

  return '';
}

function normalizeHeaderName(cell: unknown): string {
  return String(cell ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Mengubah matriks tabular (dari CSV atau sheet Excel BSI) menjadi daftar ParsedBsiTransaction
 */
function parseTabularBsiMatrix(
  matrix: unknown[][],
  fileName: string
): {
  transactions: ParsedBsiTransaction[];
  detectedAccountNumber: string;
  detectedPeriode: string;
  rawLineCount: number;
} {
  let headerRowIdx = -1;
  let colDate = -1;
  let colTime = -1;
  let colFt = -1;
  let colDesc = -1;
  let colAmount = -1;
  let colDb = -1;
  let colCr = -1;
  let colBalance = -1;

  for (let r = 0; r < Math.min(matrix.length, 30); r++) {
    const row = matrix[r];
    if (!row || row.length < 4) continue;
    const normalized = row.map(normalizeHeaderName);

    const dateIdx = normalized.findIndex(
      (h) => h === 'date' || h === 'tanggal' || h === 'tgl' || h === 'datetime' || h === 'postingdate'
    );
    const descIdx = normalized.findIndex(
      (h) => h === 'description' || h === 'deskripsi' || h === 'uraian' || h === 'keterangan' || h === 'remarks'
    );
    const balIdx = normalized.findIndex(
      (h) => h === 'balance' || h === 'saldo' || h === 'runningbalance'
    );

    if (dateIdx !== -1 && (descIdx !== -1 || balIdx !== -1)) {
      headerRowIdx = r;
      colDate = dateIdx;
      colTime = normalized.findIndex((h) => h === 'time' || h === 'jam' || h === 'waktu');
      colFt = normalized.findIndex(
        (h) => h === 'ftnumber' || h === 'ftno' || h === 'noref' || h === 'referensi' || h === 'reference' || h === 'refno'
      );
      colDesc = descIdx;
      colAmount = normalized.findIndex((h) => h === 'amount' || h === 'nominal' || h === 'mutasi');
      colDb = normalized.findIndex((h) => h === 'db' || h === 'debit' || h === 'debet');
      colCr = normalized.findIndex((h) => h === 'cr' || h === 'credit' || h === 'kredit');
      colBalance = balIdx;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Header tabel mutasi BSI tidak ditemukan. Pastikan file memiliki kolom Date/Tanggal, Description/Uraian, Amount/DB/CR, dan Balance/Saldo.'
    );
  }

  const transactions: ParsedBsiTransaction[] = [];
  let prevSaldo: number | null = null;

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.length === 0) continue;

    const parsedDt = parseDateAndTimeCell(row[colDate]);
    if (!parsedDt) continue;

    let jam = parsedDt.jam;
    if (colTime !== -1 && row[colTime]) {
      const timeStr = String(row[colTime]).trim();
      const tm = timeStr.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b/);
      if (tm) {
        jam = `${tm[1].padStart(2, '0')}:${tm[2]}:${tm[3] || '00'}`;
      }
    }

    const ftNumber = colFt !== -1 ? String(row[colFt] ?? '').trim() : '';
    const deskripsi =
      colDesc !== -1
        ? String(row[colDesc] ?? '').replace(/\s+/g, ' ').trim()
        : 'Transaksi Mutasi BSI';
    const saldo = colBalance !== -1 ? parseFlexibleNumber(row[colBalance]) : 0;

    const rawDb = colDb !== -1 ? String(row[colDb] ?? '').trim() : '';
    const rawCr = colCr !== -1 ? String(row[colCr] ?? '').trim() : '';
    const rawAmount = colAmount !== -1 ? parseFlexibleNumber(row[colAmount]) : 0;

    let tipe: TxType | null = null;
    let nominal = rawAmount;

    // Pola 1: Format BSI CSV resmi -> Amount berisi angka, kolom DB berisi "DB" atau kolom CR berisi "CR"
    if (/^(DB|DEBIT|DEBET|D)$/i.test(rawDb)) {
      tipe = 'DB';
    } else if (/^(CR|CREDIT|KREDIT|C)$/i.test(rawCr)) {
      tipe = 'CR';
    } else {
      // Pola 2: Format Excel dengan angka terpisah di kolom Debit dan Kredit
      const dbNum = parseFlexibleNumber(rawDb);
      const crNum = parseFlexibleNumber(rawCr);
      if (crNum > 0 && dbNum === 0) {
        tipe = 'CR';
        nominal = nominal > 0 ? nominal : crNum;
      } else if (dbNum > 0 && crNum === 0) {
        tipe = 'DB';
        nominal = nominal > 0 ? nominal : dbNum;
      }
    }

    // Fallback berbasis selisih saldo jika penanda CR/DB kosong
    if (!tipe && prevSaldo !== null && saldo > 0 && nominal > 0) {
      if (Math.abs(prevSaldo + nominal - saldo) <= 0.1) {
        tipe = 'CR';
      } else if (Math.abs(prevSaldo - nominal - saldo) <= 0.1) {
        tipe = 'DB';
      }
    }

    if (!tipe) {
      tipe = /bagi hasil|bonus|setoran|infaq|infak|donasi/i.test(deskripsi) ? 'CR' : 'DB';
    }

    if (nominal <= 0 && saldo <= 0) continue;

    if (saldo > 0) {
      prevSaldo = saldo;
    }

    const periode = parsedDt.tanggal.substring(0, 7);
    const txId = buildTxId(parsedDt.tanggal, jam, ftNumber, tipe, nominal, saldo);

    transactions.push({
      txId,
      periode,
      tanggal: parsedDt.tanggal,
      jam,
      ftNumber,
      deskripsi: deskripsi || 'Transaksi Mutasi BSI',
      tipe,
      nominal,
      saldo,
    });
  }

  // Deteksi periode dominan
  let detectedPeriode = '';
  if (transactions.length > 0) {
    const counts: Record<string, number> = {};
    for (const tx of transactions) {
      counts[tx.periode] = (counts[tx.periode] || 0) + 1;
    }
    detectedPeriode = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }

  return {
    transactions,
    detectedAccountNumber: detectAccountFromFileNameOrRows(fileName, matrix),
    detectedPeriode,
    rawLineCount: matrix.length,
  };
}

/**
 * Titik masuk tunggal untuk membaca file mutasi BSI format:
 * - CSV (.csv) — Direkomendasikan (presisi 100%, tanpa potongan kolom)
 * - Excel (.xlsx / .xls) — Direkomendasikan
 * - PDF (.pdf) — Cadangan
 * Dilengkapi auto-klasifikasi transaksi paten BSI & audit rekonsiliasi saldo.
 */
export async function parseBsiStatementFile(
  file: File,
  masterKategori: MasterKategori[],
  masterSumberDana: MasterSumberDana[]
): Promise<StatementExtractionResult> {
  const lowerName = file.name.toLowerCase();

  let sourceFormat: 'csv' | 'excel' | 'pdf' = 'csv';
  let baseTransactions: ParsedBsiTransaction[] = [];
  let detectedAccountNumber = '';
  let detectedPeriode = '';
  let totalPages = 1;
  let rawLineCount = 0;

  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    sourceFormat = 'csv';
    const text = await file.text();
    const matrix = parseCsvToMatrix(text);
    const parsed = parseTabularBsiMatrix(matrix, file.name);
    baseTransactions = parsed.transactions;
    detectedAccountNumber = parsed.detectedAccountNumber;
    detectedPeriode = parsed.detectedPeriode;
    rawLineCount = parsed.rawLineCount;
  } else if (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    file.type.includes('spreadsheet') ||
    file.type.includes('excel')
  ) {
    sourceFormat = 'excel';
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('File Excel tidak memiliki lembar kerja (sheet) yang dapat dibaca.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    });
    const parsed = parseTabularBsiMatrix(matrix, file.name);
    baseTransactions = parsed.transactions;
    detectedAccountNumber = parsed.detectedAccountNumber;
    detectedPeriode = parsed.detectedPeriode;
    rawLineCount = parsed.rawLineCount;
  } else if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    sourceFormat = 'pdf';
    const pdfRes = await extractBsiMutasiFromPdf(file);
    baseTransactions = pdfRes.transactions;
    detectedAccountNumber = pdfRes.detectedAccountNumber;
    detectedPeriode = pdfRes.detectedPeriode;
    totalPages = pdfRes.totalPages;
    rawLineCount = pdfRes.rawLineCount;
  } else {
    throw new Error(
      'Format file tidak didukung. Gunakan file Mutasi BSI berformat .csv, .xlsx, .xls, atau .pdf.'
    );
  }

  const { transactions, autoClassifiedCount } = applyAutoClassificationToTransactions(
    baseTransactions,
    masterKategori,
    masterSumberDana
  );

  const balanceAudit = auditBalanceContinuity(transactions);

  return {
    sourceFormat,
    transactions,
    detectedAccountNumber,
    detectedPeriode,
    totalPages,
    rawLineCount,
    autoClassifiedCount,
    balanceAudit,
  };
}
