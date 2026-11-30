import { STORAGE_KEYS } from '../config/appConfig';

export function getCachedLogoDataUrl(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.LOGO_DATAURL_CACHE) || '';
  } catch {
    return '';
  }
}

export function setCachedLogoDataUrl(dataUrl: string): void {
  try {
    if (!dataUrl) {
      localStorage.removeItem(STORAGE_KEYS.LOGO_DATAURL_CACHE);
    } else {
      localStorage.setItem(STORAGE_KEYS.LOGO_DATAURL_CACHE, dataUrl);
    }
  } catch {
    // Abaikan jika storage penuh
  }
}

/**
 * Mengatur favicon browser secara dinamis agar WAJIB menggunakan logo yang diunggah admin.
 * Juga memperbarui meta tag og:image/twitter:image pada DOM saat runtime.
 */
export function applyDynamicFavicon(logoUrl: string): void {
  if (typeof document === 'undefined') return;

  const cachedLocal = getCachedLogoDataUrl();
  const effectiveHref = logoUrl?.trim() || cachedLocal || './favicon.png';

  const upsertLink = (rel: string, href: string, type?: string) => {
    let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    if (type) {
      link.type = type;
    } else {
      link.removeAttribute('type');
    }
    link.href = href;
  };

  // Hapus link svg favicon bawaan saat logo custom aktif agar browser tidak memprioritaskan svg default
  if (logoUrl?.trim() || cachedLocal) {
    const svgIcons = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="icon"][type="image/svg+xml"]'
    );
    svgIcons.forEach((el) => el.remove());

    upsertLink('icon', effectiveHref);
    upsertLink('shortcut icon', effectiveHref);
    upsertLink('apple-touch-icon', effectiveHref);
  } else {
    upsertLink('icon', './favicon.png', 'image/png');
    upsertLink('apple-touch-icon', './favicon.png');
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar logo untuk dirender.'));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Menghasilkan file PNG 256x256 (favicon.png) dari logo yang diunggah admin.
 */
export async function generateFaviconPngFromLogo(logoSource: string): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser.');

  // Latar lembut putih rounded agar logo terlihat tajam di tab terang maupun gelap
  drawRoundedRect(ctx, 8, 8, 240, 240, 56);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
  ctx.stroke();

  if (logoSource) {
    const img = await loadImageElement(logoSource);
    const pad = 28;
    const maxW = 256 - pad * 2;
    const maxH = 256 - pad * 2;
    const scale = Math.min(maxW / img.width, maxH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, (256 - drawW) / 2, (256 - drawH) / 2, drawW, drawH);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Menghasilkan gambar Preview Link WhatsApp (1200x630 JPG) dengan Logo di tengah atas
 * dan Teks identitas aplikasi di bawahnya.
 */
export async function generateWaPreviewJpg(params: {
  logoSource: string;
  judul: string;
  subjudul: string;
  barisBawah: string;
}): Promise<string> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser.');

  // 1. Gradien latar emerald-teal-blue yang cerah & elegan
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#047857');
  bgGrad.addColorStop(0.55, '#0d9488');
  bgGrad.addColorStop(1, '#0369a1');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Kilau cahaya lembut (non-distracting)
  const glowLeft = ctx.createRadialGradient(220, 120, 20, 220, 120, 420);
  glowLeft.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  glowLeft.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, width, height);

  const glowRight = ctx.createRadialGradient(980, 520, 20, 980, 520, 440);
  glowRight.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
  glowRight.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, width, height);

  // 2. Kartu kaca tengah
  drawRoundedRect(ctx, 72, 54, width - 144, height - 108, 40);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.stroke();

  // 3. Bingkai logo putih bersih di bagian atas tengah
  const boxSize = 186;
  const boxX = (width - boxSize) / 2;
  const boxY = 104;
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 38);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.stroke();

  if (params.logoSource) {
    try {
      const img = await loadImageElement(params.logoSource);
      const pad = 22;
      const maxDim = boxSize - pad * 2;
      const scale = Math.min(maxDim / img.width, maxDim / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(
        img,
        boxX + (boxSize - drawW) / 2,
        boxY + (boxSize - drawH) / 2,
        drawW,
        drawH
      );
    } catch {
      // Jika logo cross-origin tidak mengizinkan CORS canvas, tampilkan inisial bersih
      ctx.fillStyle = '#047857';
      ctx.font = '700 64px Montserrat, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LD', width / 2, boxY + boxSize / 2);
    }
  } else {
    ctx.fillStyle = '#047857';
    ctx.font = '700 64px Montserrat, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LD', width / 2, boxY + boxSize / 2);
  }

  // 4. Teks di bawah logo
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px Montserrat, system-ui, sans-serif';
  ctx.fillText((params.judul || 'Sistem Manajemen Kafalah Dai').slice(0, 44), width / 2, 366);

  ctx.fillStyle = 'rgba(236, 253, 245, 0.95)';
  ctx.font = '600 26px Montserrat, system-ui, sans-serif';
  ctx.fillText(
    (params.subjudul || 'Lajnah Dai - DUWD · Transparansi Mutasi Rekening').slice(0, 66),
    width / 2,
    420
  );

  // Garis pemisah halus
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 190, 456);
  ctx.lineTo(width / 2 + 190, 456);
  ctx.stroke();

  ctx.fillStyle = 'rgba(224, 242, 254, 0.94)';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText((params.barisBawah || 'kafalahdai.duwd.web.id').slice(0, 68), width / 2, 504);

  return canvas.toDataURL('image/jpeg', 0.92);
}

export function triggerDataUrlDownload(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
