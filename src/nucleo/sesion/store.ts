import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { CLAVE_SESION } from "../claves";
import type { PortalExterno } from "./titular-de-portal";

interface EstadoSesion {
  usuarioId: string | null;
  /** Solo cuenta para un rol `GLOBAL`; `null` es "Todas". */
  sucursalElegidaId: string | null;
  /** Como quién ve cada portal externo quien los supervisa; se olvida al cambiar de usuario. */
  titularesElegidos: Partial<Record<PortalExterno, string>>;
  /** Escribe usuario y sucursal elegida de una sola vez (sin tramo intermedio). */
  fijarSesion(usuarioId: string, sucursalElegidaId: string | null): void;
  fijarSucursalElegida(sucursalId: string | null): void;
  elegirTitular(portal: PortalExterno, titularId: string): void;
  limpiar(): void;
}

/**
 * Store persistido de la sesión: solo el id del usuario, la sucursal elegida
 * y los titulares elegidos de los portales.
 * Usa `skipHydration`: lo rehidrata `proveedores.tsx` al montar.
 */
export const storeSesion = create<EstadoSesion>()(
  persist(
    (set) => ({
      usuarioId: null,
      sucursalElegidaId: null,
      titularesElegidos: {},
      fijarSesion(usuarioId, sucursalElegidaId) {
        set({ usuarioId, sucursalElegidaId, titularesElegidos: {} });
      },
      fijarSucursalElegida(sucursalElegidaId) {
        set({ sucursalElegidaId });
      },
      elegirTitular(portal, titularId) {
        set((estado) => ({
          titularesElegidos: { ...estado.titularesElegidos, [portal]: titularId },
        }));
      },
      limpiar() {
        set({ usuarioId: null, sucursalElegidaId: null, titularesElegidos: {} });
      },
    }),
    {
      name: CLAVE_SESION,
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ usuarioId, sucursalElegidaId, titularesElegidos }) => ({
        usuarioId,
        sucursalElegidaId,
        titularesElegidos,
      }),
    },
  ),
);
