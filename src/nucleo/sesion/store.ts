import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { CLAVE_SESION } from "../claves";

interface EstadoSesion {
  usuarioId: string | null;
  /** Solo cuenta para un rol `GLOBAL`; `null` es "Todas". */
  sucursalElegidaId: string | null;
  /** Escribe usuario y sucursal elegida de una sola vez (sin tramo intermedio). */
  fijarSesion(usuarioId: string, sucursalElegidaId: string | null): void;
  fijarSucursalElegida(sucursalId: string | null): void;
  limpiar(): void;
}

/**
 * Store persistido de la sesión: solo el id del usuario y la sucursal elegida.
 * Usa `skipHydration`: lo rehidrata `proveedores.tsx` al montar.
 */
export const storeSesion = create<EstadoSesion>()(
  persist(
    (set) => ({
      usuarioId: null,
      sucursalElegidaId: null,
      fijarSesion(usuarioId, sucursalElegidaId) {
        set({ usuarioId, sucursalElegidaId });
      },
      fijarSucursalElegida(sucursalElegidaId) {
        set({ sucursalElegidaId });
      },
      limpiar() {
        set({ usuarioId: null, sucursalElegidaId: null });
      },
    }),
    {
      name: CLAVE_SESION,
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ usuarioId, sucursalElegidaId }) => ({
        usuarioId,
        sucursalElegidaId,
      }),
    },
  ),
);
