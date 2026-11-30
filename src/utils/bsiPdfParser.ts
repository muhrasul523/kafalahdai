import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ParsedBsiTransaction, PdfExtractionResult, TxType } from '../types/kafalah';
import { buildTxId } from './formatters';

// Menggunakan worker lokal hasil bundle Vite agar 100% aman di GitHub Pages (base: './')
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

interface VisualRow {
  y: number;
  items: PositionedTextItem[];
  text: string;
}

interface ColumnLayout {
  debitX: number | null;
  creditX: number | null;
  saldoX: number | null;
}

const MONTH_NAME_MAP: Record<string, string> = {
  jan: '01',
  januari: '01',
  january: '01',
  feb: '02',
  februari: '02',
  february: '02',
  mar: '03',
  maret: '03',
  march: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  june: '06',
  jul: '07',
  juli: '07',
  july: '07',
  agu: '08',
  agt: '08',
  agustus: '08',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oktober: '10',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  des: '12',
  desember: '12',
  dec: '12',
  december: '12',
};

const SKIP_ROW_PATTERNS: RegExp[] = [
  /^halaman\s*\d+/i,
  /^page\s*\d+/i,
  /^pt\s+bank\s+syariah\s+indonesia/i,
  /^rekening\s+koran/i,
  /^account\s+statement/i,
  /^mutasi\s+rekening/i,
  /^saldo\s+awal/i,
  /^saldo\s+akhir/i,
  /^opening\s+balance/i,
  /^closing\s+balance/i,
  /^total\s+mutasi/i,
  /^total\s+debit/i,
  /^total\s+kredit/i,
  /^total\s+credit/i,
  /^jumlah\s+transaksi/i,
  /^tanggal\s+(jam|waktu|valuta|transaksi|ref|no|deskripsi|uraian|keterangan)/i,
  /^date\s+(time|ref|description|debit|credit|balance)/i,
  /^no\.?\s*rekening/i,
  /^nomor\s+rekening/i,
  /^nama\s+rekening/i,
  /^mata\s+uang/i,
  /^cabang\s*:/i,
  /^periode\s*(mutasi|laporan)?\s*:/i,
  /^dicetak\s+pada/i,
  /^printed\s+on/i,
  /^disclaimer/i,
  /^dokumen\s+ini\s+dicetak/i,
];

function parseAmountString(raw: string): number | null {
  const cleaned = raw
    .replace(/\b(CR|DB|IDR|RP)\b/gi, '')
    .replace(/[+\s]/g, '')
    .trim();

  if (!/^[-]?[\d.,]+$/.test(cleaned)) return null;
  if (!/\d/.test(cleaned)) return null;

  // Pastikan format angka rekening minimal memiliki format desimal atau pemisah ribuan
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (lastComma > lastDot) {
    // Format Indonesia: 1.250.000,00
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    // Format Internasional BSI: 1,250,000.00
    const afterDot = cleaned.substring(lastDot + 1);
    if (afterDot.length === 2) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(/\./g, '');
    }
  } else if (lastComma > -1) {
    const afterComma = cleaned.substring(lastComma + 1);
    normalized = afterComma.length === 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? Math.abs(parsed) : null;
}

function isMonetaryToken(str: string): boolean {
  const trimmed = str.trim().replace(/\b(CR|DB)\b/gi, '').trim();
  // Cocokkan angka seperti 6,500.00 atau 1.250.000,00 atau 0.00
  return /^[-]?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})$/.test(trimmed) ||
    /^[-]?\d+[.,]\d{2}$/.test(trimmed);
}

function extractDateFromText(text: string): { isoDate: string; matchedText: string } | null {
  // Format YYYY-MM-DD atau YYYY/MM/DD
  const ymd = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (ymd) {
    const iso = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    return { isoDate: iso, matchedText: ymd[0] };
  }

  // Format DD/MM/YYYY atau DD-MM-YYYY atau DD/MM/YY
  const dmy = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|\d{2})\b/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const month = parseInt(dmy[2], 10);
    const day = parseInt(dmy[1], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        matchedText: dmy[0],
      };
    }
  }

  // Format DD MMM YYYY (contoh: 25 Nov 2026)
  const dMonY = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/);
  if (dMonY) {
    const m = MONTH_NAME_MAP[dMonY[2].toLowerCase()];
    if (m) {
      return {
        isoDate: `${dMonY[3]}-${m}-${dMonY[1].padStart(2, '0')}`,
        matchedText: dMonY[0],
      };
    }
  }

  return null;
}

function extractTimeFromText(text: string): { time: string; matchedText: string } | null {
  const match = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b/);
  if (!match) return null;
  const hh = match[1].padStart(2, '0');
  const mm = match[2];
  const ss = match[3] || '00';
  return {
    time: `${hh}:${mm}:${ss}`,
    matchedText: match[0],
  };
}

function extractFtNumber(text: string): string {
  // Referensi BSI umumnya berpola FT diikuti 10-16 alfanumerik (misal FT26329ABCDE1)
  const match = text.match(/\b(FT[0-9A-Z]{6,20})\b/i);
  return match ? match[1].toUpperCase() : '';
}

function shouldSkipRow(rowText: string): boolean {
  const trimmed = rowText.trim();
  if (!trimmed) return true;
  return SKIP_ROW_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function detectColumnLayout(rows: VisualRow[]): ColumnLayout {
  const layout: ColumnLayout = {
    debitX: null,
    creditX: null,
    saldoX: null,
  };

  for (const row of rows) {
    const lower = row.text.toLowerCase();
    const looksLikeHeader =
      (lower.includes('saldo') || lower.includes('balance')) &&
      (lower.includes('debit') ||
        lower.includes('debet') ||
        lower.includes('kredit') ||
        lower.includes('credit') ||
        lower.includes('mutasi'));

    if (!looksLikeHeader) continue;

    for (const item of row.items) {
      const token = item.str.trim().toLowerCase();
      const centerX = item.x + item.width / 2;
      if (token.includes('debit') || token.includes('debet')) {
        layout.debitX = centerX;
      } else if (token.includes('kredit') || token.includes('credit')) {
        layout.creditX = centerX;
      } else if (token.includes('saldo') || token.includes('balance')) {
        layout.saldoX = centerX;
      }
    }

    if (layout.saldoX !== null) break;
  }

  return layout;
}

function clusterItemsIntoRows(items: PositionedTextItem[], yTolerance = 3.5): VisualRow[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) {
      return b.y - a.y; // Atas ke bawah (koordinat Y PDF membesar ke atas)
    }
    return a.x - b.x;
  });

  const clusters: Array<{ avgY: number; items: PositionedTextItem[] }> = [];

  for (const item of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(last.avgY - item.y) <= yTolerance) {
      last.items.push(item);
      last.avgY =
        last.items.reduce((acc, cur) => acc + cur.y, 0) / last.items.length;
    } else {
      clusters.push({ avgY: item.y, items: [item] });
    }
  }

  return clusters.map((cluster) => {
    const lineItems = [...cluster.items].sort((a, b) => a.x - b.x);
    const text = lineItems
      .map((i) => i.str.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      y: cluster.avgY,
      items: lineItems,
      text,
    };
  });
}

function inferTypeByKeywords(desc: string): TxType | null {
  const lower = desc.toLowerCase();
  if (
    lower.includes('bagi hasil') ||
    lower.includes('bonus') ||
    lower.includes('setoran') ||
    lower.includes('transfer masuk') ||
    lower.includes('credit') ||
    lower.includes('kredit') ||
    lower.includes('infaq') ||
    lower.includes('infak') ||
    lower.includes('donasi')
  ) {
    return 'CR';
  }
  if (
    lower.includes('biaya administrasi') ||
    lower.includes('biaya pemindahbukuan') ||
    lower.includes('biaya admin') ||
    lower.includes('pajak') ||
    lower.includes('tax') ||
    lower.includes('tarikan') ||
    lower.includes('pembayaran') ||
    lower.includes('kafalah') ||
    lower.includes('debit') ||
    lower.includes('debet')
  ) {
    return 'DB';
  }
  return null;
}

interface RawTxBlock {
  tanggal: string;
  jam: string;
  ftNumber: string;
  descParts: string[];
  moneyTokens: Array<{ value: number; x: number; raw: string; explicitType: TxType | null }>;
  explicitRowType: TxType | null;
}

/**
 * Mengekstrak transaksi mutasi rekening koran Bank Syariah Indonesia (BSI) dari PDF
 * menggunakan koordinat X dan Y teks (`pdfjs-dist`), mendukung:
 * - Baris ber-FT dan non-FT (`Biaya Administrasi`, `Bagi Hasil atau Bonus`, `Pajak`)
 * - Deskripsi transaksi multi-baris
 * - Pemisahan kolom Debit / Kredit / Saldo maupun penanda CR / DB
 * - Cross-check saldo untuk akurasi penentuan CR vs DB
 */
export async function extractBsiMutasiFromPdf(file: File): Promise<PdfExtractionResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  let detectedAccountNumber = '';
  let detectedPeriode = '';
  let rawLineCount = 0;

  const allBlocks: RawTxBlock[] = [];
  let globalLayout: ColumnLayout = { debitX: null, creditX: null, saldoX: null };

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    const positioned: PositionedTextItem[] = [];
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || !rawItem.str || !rawItem.str.trim()) continue;
      const transform = rawItem.transform as number[];
      positioned.push({
        str: rawItem.str,
        x: transform[4] ?? 0,
        y: transform[5] ?? 0,
        width: rawItem.width ?? 0,
      });
    }

    const rows = clusterItemsIntoRows(positioned);
    rawLineCount += rows.length;

    // Deteksi header kolom pada halaman pertama (atau jika belum terdeteksi)
    if (globalLayout.saldoX === null) {
      const detected = detectColumnLayout(rows);
      if (detected.saldoX !== null || detected.debitX !== null || detected.creditX !== null) {
        globalLayout = detected;
      }
    }

    // Ekstrak metadata rekening & periode bila tersedia di bagian atas halaman
    for (const row of rows.slice(0, 14)) {
      if (!detectedAccountNumber) {
        const accMatch = row.text.match(/(?:rekening|account)[^0-9]{0,18}(\d{8,16})/i);
        if (accMatch) detectedAccountNumber = accMatch[1];
      }
      if (!detectedPeriode) {
        const perMatch = row.text.match(/periode[^0-9]{0,20}(\d{1,2}[-/]\d{1,2}[-/]20\d{2}|20\d{2}[-/]\d{1,2})/i);
        if (perMatch) {
          const parsedPer = extractDateFromText(perMatch[1]);
          if (parsedPer) detectedPeriode = parsedPer.isoDate.substring(0, 7);
        }
      }
    }

    let currentBlock: RawTxBlock | null = null;

    for (const row of rows) {
      if (shouldSkipRow(row.text)) {
        // Jika menyentuh footer tabel ("Total Mutasi" / "Halaman"), akhiri blok aktif
        if (currentBlock && /^(total|saldo\s+akhir|halaman|page)/i.test(row.text.trim())) {
          allBlocks.push(currentBlock);
          currentBlock = null;
        }
        continue;
      }

      // Periksa apakah baris dimulai dengan tanggal di area kolom kiri (x < 165)
      const leftText = row.items
        .filter((item) => item.x < 165)
        .map((item) => item.str.trim())
        .join(' ');
      const dateHit = extractDateFromText(leftText);

      // Kumpulkan token nominal & penanda CR/DB pada baris ini
      const rowMoneyTokens: Array<{
        value: number;
        x: number;
        raw: string;
        explicitType: TxType | null;
      }> = [];
      let rowExplicitType: TxType | null = null;
      const nonMoneyItems: PositionedTextItem[] = [];

      for (const item of row.items) {
        const cleanStr = item.str.trim();
        if (!cleanStr) continue;

        if (/^(CR|KREDIT|CREDIT|C)$/i.test(cleanStr)) {
          rowExplicitType = 'CR';
          continue;
        }
        if (/^(DB|DEBIT|DEBET|D)$/i.test(cleanStr)) {
          rowExplicitType = 'DB';
          continue;
        }

        if (isMonetaryToken(cleanStr)) {
          const parsedVal = parseAmountString(cleanStr);
          if (parsedVal !== null) {
            let tokenType: TxType | null = null;
            if (/\bCR\b/i.test(cleanStr)) tokenType = 'CR';
            else if (/\bDB\b/i.test(cleanStr)) tokenType = 'DB';

            rowMoneyTokens.push({
              value: parsedVal,
              x: item.x + item.width / 2,
              raw: cleanStr,
              explicitType: tokenType,
            });
            continue;
          }
        }

        nonMoneyItems.push(item);
      }

      if (dateHit) {
        // Tutup blok sebelumnya sebelum membuka transaksi baru
        if (currentBlock) {
          allBlocks.push(currentBlock);
        }

        const timeHit = extractTimeFromText(row.text);
        const ftHit = extractFtNumber(row.text);

        let descLine = nonMoneyItems
          .map((item) => item.str.trim())
          .join(' ')
          .replace(dateHit.matchedText, '')
          .trim();

        if (timeHit) {
          descLine = descLine.replace(timeHit.matchedText, '').trim();
        }
        if (ftHit) {
          descLine = descLine.replace(new RegExp(`\\b${ftHit}\\b`, 'i'), '').trim();
        }
        descLine = descLine.replace(/\s+/g, ' ').trim();

        currentBlock = {
          tanggal: dateHit.isoDate,
          jam: timeHit ? timeHit.time : '00:00:00',
          ftNumber: ftHit,
          descParts: descLine ? [descLine] : [],
          moneyTokens: [...rowMoneyTokens],
          explicitRowType: rowExplicitType,
        };
      } else if (currentBlock) {
        // Baris lanjutan: bisa berisi Jam di bawah Tanggal, FT Number lanjutan, Deskripsi multi-baris, atau angka nominal/saldo
        const timeHit = extractTimeFromText(leftText || row.text);
        if (timeHit && currentBlock.jam === '00:00:00') {
          currentBlock.jam = timeHit.time;
        }

        const ftHit = extractFtNumber(row.text);
        if (ftHit && !currentBlock.ftNumber) {
          currentBlock.ftNumber = ftHit;
        }

        if (rowExplicitType && !currentBlock.explicitRowType) {
          currentBlock.explicitRowType = rowExplicitType;
        }

        if (rowMoneyTokens.length > 0) {
          currentBlock.moneyTokens.push(...rowMoneyTokens);
        }

        let contDesc = nonMoneyItems
          .map((item) => item.str.trim())
          .join(' ')
          .trim();

        if (timeHit) {
          contDesc = contDesc.replace(timeHit.matchedText, '').trim();
        }
        if (ftHit) {
          contDesc = contDesc.replace(new RegExp(`\\b${ftHit}\\b`, 'i'), '').trim();
        }
        contDesc = contDesc.replace(/\s+/g, ' ').trim();

        if (contDesc) {
          currentBlock.descParts.push(contDesc);
        }
      }
    }

    if (currentBlock) {
      allBlocks.push(currentBlock);
    }
  }

  // Konversi blok mentah menjadi ParsedBsiTransaction yang bersih dan terverifikasi
  const transactions: ParsedBsiTransaction[] = [];
  let prevSaldo: number | null = null;

  for (const block of allBlocks) {
    if (block.moneyTokens.length === 0) continue;

    // Urutkan token uang dari kiri ke kanan (X membesar -> kolom Saldo paling kanan)
    const sortedMoney = [...block.moneyTokens].sort((a, b) => a.x - b.x);

    let saldo = 0;
    let nominal = 0;
    let nominalToken = sortedMoney[0];

    if (sortedMoney.length >= 2) {
      const saldoToken = sortedMoney[sortedMoney.length - 1];
      saldo = saldoToken.value;
      // Cari token non-nol di antara kolom selain saldo (untuk kasus kolom Debit=0.00 dan Kredit=500,000.00)
      const amountCandidates = sortedMoney.slice(0, sortedMoney.length - 1);
      const nonZero = amountCandidates.find((t) => t.value > 0);
      nominalToken = nonZero ?? amountCandidates[amountCandidates.length - 1];
      nominal = nominalToken.value;
    } else {
      nominalToken = sortedMoney[0];
      nominal = nominalToken.value;
      saldo = 0;
    }

    if (nominal <= 0 && saldo <= 0) continue;

    const deskripsi = block.descParts.join(' ').replace(/\s+/g, ' ').trim() || 'Transaksi Mutasi BSI';

    // Penentuan tipe CR vs DB secara berlapis (eksplisit -> koordinat kolom -> selisih saldo -> kata kunci)
    let tipe: TxType | null = nominalToken.explicitType ?? block.explicitRowType;

    if (!tipe && globalLayout.debitX !== null && globalLayout.creditX !== null) {
      const distDebit = Math.abs(nominalToken.x - globalLayout.debitX);
      const distCredit = Math.abs(nominalToken.x - globalLayout.creditX);
      if (Math.abs(distDebit - distCredit) > 12) {
        tipe = distCredit < distDebit ? 'CR' : 'DB';
      }
    }

    if (!tipe && prevSaldo !== null && saldo > 0 && nominal > 0) {
      if (Math.abs(prevSaldo + nominal - saldo) <= 1) {
        tipe = 'CR';
      } else if (Math.abs(prevSaldo - nominal - saldo) <= 1) {
        tipe = 'DB';
      }
    }

    if (!tipe) {
      tipe = inferTypeByKeywords(deskripsi) ?? 'DB';
    }

    if (saldo > 0) {
      prevSaldo = saldo;
    }

    const periode = block.tanggal.substring(0, 7);
    const txId = buildTxId(block.tanggal, block.jam, block.ftNumber, tipe, nominal, saldo);

    transactions.push({
      txId,
      periode,
      tanggal: block.tanggal,
      jam: block.jam,
      ftNumber: block.ftNumber,
      deskripsi,
      tipe,
      nominal,
      saldo,
    });
  }

  // Pilih periode dominan dari hasil transaksi bila header PDF tidak mencantumkannya
  if (!detectedPeriode && transactions.length > 0) {
    const counts: Record<string, number> = {};
    for (const tx of transactions) {
      counts[tx.periode] = (counts[tx.periode] || 0) + 1;
    }
    detectedPeriode = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }

  return {
    transactions,
    detectedAccountNumber,
    detectedPeriode,
    totalPages: pdf.numPages,
    rawLineCount,
  };
}
