"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Lo que necesita `useStoreHidratado` de un store de zustand con `persist`. */
export interface StorePersistido {
  persist: {
    hasHydrated(): boolean;
    onFinishHydration(escucha: () => void): () => void;
  };
}

/**
 * `true` cuando el store persistido ya leyó `localStorage`. En el servidor y
 * en el primer pintado es `false`, así no hay desajuste de hidratación.
 */
export function useStoreHidratado(store: StorePersistido): boolean {
  const suscribir = useCallback(
    (aviso: () => void) => store.persist.onFinishHydration(aviso),
    [store],
  );
  return useSyncExternalStore(
    suscribir,
    () => store.persist.hasHydrated(),
    () => false,
  );
}
