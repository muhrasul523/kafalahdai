import { useCallback, useState } from 'react';

const TAB_STATE_PREFIX = 'kafalah_tab_state_v1:';
const memoryStore = new Map<string, unknown>();

function readInitialValue<T>(key: string, defaultValue: T): T {
  if (memoryStore.has(key)) {
    return memoryStore.get(key) as T;
  }
  try {
    const raw = sessionStorage.getItem(TAB_STATE_PREFIX + key);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as T;
      memoryStore.set(key, parsed);
      return parsed;
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
  memoryStore.set(key, defaultValue);
  return defaultValue;
}

/**
 * State yang bertahan meskipun komponen di-unmount saat pengguna berpindah-pindah tab.
 * Tersimpan di memori modul (0ms) dan dicadangkan ke sessionStorage selama sesi browser aktif.
 */
export function useTabPersistentState<T>(
  key: string,
  defaultValue: T
): [T, (value: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(() => readInitialValue(key, defaultValue));

  const setPersistentState = useCallback(
    (value: T | ((prev: T) => T)) => {
      setState((prev) => {
        const next = typeof value === 'function' ? (value as (p: T) => T)(prev) : value;
        memoryStore.set(key, next);
        try {
          sessionStorage.setItem(TAB_STATE_PREFIX + key, JSON.stringify(next));
        } catch {
          // Abaikan jika kuota penuh
        }
        return next;
      });
    },
    [key]
  );

  return [state, setPersistentState];
}
