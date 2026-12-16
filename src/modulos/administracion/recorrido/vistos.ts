import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { CLAVE_RECORRIDO } from "@/nucleo/claves";
import type { IdPaquete } from "@/nucleo/modulos/paquetes";

import { alternarVisto, sinVistosDe } from "./agregados";

interface EstadoRecorrido {
  /** Claves `"<paquete>/<flujo>/<paso>"` de los pasos ya vistos. */
  vistos: readonly string[];
  alternar(clave: string): void;
  /** Olvida los pasos vistos de un paquete; los de los demás se conservan. */
  reiniciar(paquete: IdPaquete): void;
}

/**
 * Store persistido de los pasos vistos del Recorrido de demo. Usa
 * `skipHydration`: lo rehidrata la pantalla del recorrido al montar.
 */
export const storeRecorrido = create<EstadoRecorrido>()(
  persist(
    (set) => ({
      vistos: [],
      alternar(clave) {
        set(({ vistos }) => ({ vistos: alternarVisto(vistos, clave) }));
      },
      reiniciar(paquete) {
        set(({ vistos }) => ({ vistos: sinVistosDe(vistos, paquete) }));
      },
    }),
    {
      name: CLAVE_RECORRIDO,
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ vistos }) => ({ vistos }),
    },
  ),
);
