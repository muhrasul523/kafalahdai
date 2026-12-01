import { useLayoutEffect, useEffect, useRef } from 'react';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Menjaga posisi gulir layar tetap stabil (tidak melompat kasar ke atas tanpa transisi)
 * ketika tinggi konten menyusut akibat klik filter atau penyaringan data.
 *
 * - Jika konten yang relevan masih terlihat di layar, layar tetap diam di tempat (0px lompatan)
 *   dan ruang penyangga otomatis menyusut halus saat pengguna menggulir ke atas.
 * - Jika hasil filter menyusut drastis sehingga area layar hampir kosong, layar bergulir
 *   secara lembut (soft ease-out) menuju konten hasil filter tanpa menyentak mata.
 */
export function useSmoothScrollStabilizer(filterKey: string, isReady = true) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isGlidingRef = useRef<boolean>(false);
  const hasMountedRef = useRef<boolean>(false);

  const cancelGlide = () => {
    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    isGlidingRef.current = false;
  };

  const getGeometry = () => {
    const outer = outerRef.current;
    const content = contentRef.current;
    if (!outer || !content) return null;

    const scrollY = window.scrollY;
    const innerHeight = window.innerHeight;
    const outerTop = outer.getBoundingClientRect().top + scrollY;
    const outerHeight = outer.offsetHeight;
    const docHeight = document.documentElement.scrollHeight;
    const footerAllowance = Math.max(0, docHeight - (outerTop + outerHeight));
    const naturalHeight = content.offsetHeight;
    const naturalBottom = outerTop + naturalHeight + footerAllowance;
    const naturalMaxScroll = Math.max(0, naturalBottom - innerHeight);
    const minNeededToStayPut = Math.max(
      0,
      scrollY + innerHeight - outerTop - footerAllowance
    );

    return {
      outer,
      content,
      scrollY,
      innerHeight,
      outerTop,
      footerAllowance,
      naturalHeight,
      naturalBottom,
      naturalMaxScroll,
      minNeededToStayPut,
    };
  };

  const startSoftGlide = (targetY: number) => {
    cancelGlide();
    const initial = getGeometry();
    if (!initial) return;

    const startY = initial.scrollY;
    const delta = targetY - startY;
    if (Math.abs(delta) < 4) {
      initial.outer.style.minHeight =
        targetY > 2 ? `${Math.ceil(initial.naturalHeight)}px` : '';
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      window.scrollTo(0, targetY);
      initial.outer.style.minHeight =
        targetY > 2 ? `${Math.ceil(initial.naturalHeight)}px` : '';
      return;
    }

    const duration = Math.min(460, Math.max(280, Math.abs(delta) * 0.45));
    const startTime = performance.now();
    isGlidingRef.current = true;

    const step = (now: number) => {
      if (!isGlidingRef.current) return;
      const g = getGeometry();
      if (!g) {
        cancelGlide();
        return;
      }

      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeOutCubic(progress);
      const nextY = startY + delta * eased;

      const frameMinHeight = Math.max(
        g.naturalHeight,
        Math.max(0, nextY + g.innerHeight - g.outerTop - g.footerAllowance)
      );
      g.outer.style.minHeight = `${Math.ceil(frameMinHeight)}px`;
      window.scrollTo(0, nextY);

      if (progress < 1) {
        animFrameRef.current = window.requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        isGlidingRef.current = false;
        g.outer.style.minHeight =
          nextY > 2 ? `${Math.ceil(g.naturalHeight)}px` : '';
      }
    };

    animFrameRef.current = window.requestAnimationFrame(step);
  };

  // Sinkronkan tinggi pelindung saat menggulir & saat ukuran konten berubah (mis. panel filter dibuka/ditutup)
  useEffect(() => {
    if (!isReady) return;
    const syncOnScroll = () => {
      if (isGlidingRef.current) return;
      const g = getGeometry();
      if (!g) return;

      if (g.scrollY <= 2) {
        if (g.outer.style.minHeight !== '') {
          g.outer.style.minHeight = '';
        }
        return;
      }

      const nextMin = Math.ceil(Math.max(g.naturalHeight, g.minNeededToStayPut));
      g.outer.style.minHeight = `${nextMin}px`;
    };

    const handleManualInterrupt = () => {
      if (isGlidingRef.current) {
        cancelGlide();
        syncOnScroll();
      }
    };

    window.addEventListener('scroll', syncOnScroll, { passive: true });
    window.addEventListener('wheel', handleManualInterrupt, { passive: true });
    window.addEventListener('touchstart', handleManualInterrupt, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && contentRef.current) {
      resizeObserver = new ResizeObserver(() => {
        if (isGlidingRef.current) return;
        const g = getGeometry();
        if (!g) return;

        if (g.scrollY <= 2) {
          g.outer.style.minHeight = '';
          return;
        }

        if (g.scrollY <= g.naturalMaxScroll) {
          g.outer.style.minHeight = `${Math.ceil(g.naturalHeight)}px`;
        } else {
          g.outer.style.minHeight = `${Math.ceil(g.minNeededToStayPut)}px`;
        }
      });
      resizeObserver.observe(contentRef.current);
    }

    return () => {
      cancelGlide();
      window.removeEventListener('scroll', syncOnScroll);
      window.removeEventListener('wheel', handleManualInterrupt);
      window.removeEventListener('touchstart', handleManualInterrupt);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [isReady]);

  // Stabilkan posisi gulir tepat sebelum browser menggambar hasil perubahan filter
  useLayoutEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const g = getGeometry();
    if (!g) return;

    if (g.scrollY <= 2) {
      cancelGlide();
      g.outer.style.minHeight = '';
      return;
    }

    if (g.scrollY <= g.naturalMaxScroll) {
      // Konten masih lebih panjang dari batas bawah layar: tetap di tempat tanpa bergerak
      cancelGlide();
      g.outer.style.minHeight = `${Math.ceil(g.naturalHeight)}px`;
      return;
    }

    // Tinggi konten menyusut melewati posisi scroll saat ini:
    // kunci minHeight dulu agar browser tidak menyentak ke atas secara paksa.
    g.outer.style.minHeight = `${Math.ceil(g.minNeededToStayPut)}px`;

    const visibleContentPx = g.naturalBottom - g.scrollY;
    const minComfortableContent = Math.min(280, g.innerHeight * 0.4);

    if (visibleContentPx >= minComfortableContent) {
      // Filter & kartu hasil masih terlihat jelas di layar -> biarkan tetap diam di tempat
      cancelGlide();
    } else {
      // Konten menyusut jauh ke atas (mis. klik item di bagian paling bawah daftar panjang) ->
      // gulir lembut (soft ease-out) agar hasil filter masuk ke layar tanpa mengagetkan mata
      startSoftGlide(g.naturalMaxScroll);
    }
  }, [filterKey]);

  return { outerRef, contentRef };
}
