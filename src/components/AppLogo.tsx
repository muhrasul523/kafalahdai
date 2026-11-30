import React, { useEffect, useState } from 'react';

interface AppLogoProps {
  logoUrl?: string;
  alt?: string;
  sizeClass?: string;
}

/**
 * Logo aplikasi dinamis:
 * - Default memakai ikon vektor geometris 8-sudut bernuansa hijau zamrud-teal-biru
 *   yang bersih, elegan, dan tanpa gambar makhluk bernyawa.
 * - Jika admin telah mengunggah logo kustom, menampilkan gambar logo tersebut
 *   dengan fallback aman otomatis bila gambar gagal dimuat.
 */
export const AppLogo: React.FC<AppLogoProps> = ({
  logoUrl,
  alt = 'Logo Lajnah Dai - DUWD',
  sizeClass = 'w-10 h-10',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const trimmedUrl = (logoUrl || '').trim();

  if (trimmedUrl && !imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-xl overflow-hidden bg-white border border-slate-200/80 shadow-sm flex items-center justify-center shrink-0`}
      >
        <img
          src={trimmedUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl overflow-hidden shadow-sm shrink-0`}
      aria-label={alt}
    >
      <svg
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="kafalahLogoGrad" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="52%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id="kafalahLogoSheen" x1="64" y1="0" x2="64" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#kafalahLogoGrad)" />
        <rect x="4" y="4" width="120" height="62" rx="28" fill="url(#kafalahLogoSheen)" />
        <rect
          x="5.5"
          y="5.5"
          width="117"
          height="117"
          rx="26.5"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="3"
        />
        <g transform="translate(64 64)">
          <rect
            x="-25"
            y="-25"
            width="50"
            height="50"
            rx="6"
            stroke="#FFFFFF"
            strokeWidth="5"
            fill="#FFFFFF"
            fillOpacity="0.14"
          />
          <rect
            x="-25"
            y="-25"
            width="50"
            height="50"
            rx="6"
            transform="rotate(45)"
            stroke="#FFFFFF"
            strokeWidth="5"
            fill="#FFFFFF"
            fillOpacity="0.14"
          />
          <circle cx="0" cy="0" r="10" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
};
