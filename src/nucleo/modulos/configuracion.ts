import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { MODULOS } from "@/modulos/registro";

import { CLAVE_CONFIGURACION } from "../claves";
import { tonosDeMarca, type TonosMarca } from "../tema/color";
import { alEncender, modulosDePerfil, puedeApagarse, type IdPerfil } from "./perfiles";
import type { IdModulo } from "./tipos";

export type { IdPerfil } from "./perfiles";

export interface Marca {
  nombre: string;
  lema: string;
  colorPrimario: string;
  logo?: string;
}

export type Tema = "claro" | "oscuro" | "sistema";
export type Densidad = "comoda" | "compacta";

/** Tonos de marca ya calculados para cada tema; los lee el script en línea del layout. */
export interface TonosMarcaPorTema {
  claro: TonosMarca;
  oscuro: TonosMarca;
}

export const MARCA_INICIAL: Marca = {
  nombre: "Whipple ERP",
  lema: "Tu operación, en un solo lugar",
  colorPrimario: "#2f5bea",
};

/** Calcula con `tonosDeMarca` los tonos de un color para claro y para oscuro. */
export function tonosParaMarca(color: string): TonosMarcaPorTema {
  return { claro: tonosDeMarca(color, "claro"), oscuro: tonosDeMarca(color, "oscuro") };
}

interface DatosConfiguracion {
  marca: Marca;
  tonosMarca: TonosMarcaPorTema;
  modulosActivos: readonly IdModulo[];
  perfil: IdPerfil | "personalizado";
  tema: Tema;
  densidad: Densidad;
  panelPlegado: boolean;
}

interface AccionesConfiguracion {
  fijarMarca(marca: Marca): void;
  alternarModulo(id: IdModulo): void;
  aplicarPerfil(id: IdPerfil): void;
  fijarTema(tema: Tema): void;
  fijarDensidad(densidad: Densidad): void;
  /** Pliega o despliega el panel de navegación (⌘B). */
  alternarPanel(): void;
}

export type EstadoConfiguracion = DatosConfiguracion & AccionesConfiguracion;

const CONFIGURACION_INICIAL: DatosConfiguracion = {
  marca: MARCA_INICIAL,
  tonosMarca: tonosParaMarca(MARCA_INICIAL.colorPrimario),
  modulosActivos: modulosDePerfil("constructora"),
  perfil: "constructora",
  tema: "claro",
  densidad: "comoda",
  panelPlegado: false,
};

/**
 * Store persistido de la configuración. Usa `skipHydration`: lo rehidrata
 * `proveedores.tsx` al montar, y la interfaz espera con `useStoreHidratado`.
 */
export const storeConfiguracion = create<EstadoConfiguracion>()(
  persist(
    (set, get) => ({
      ...CONFIGURACION_INICIAL,
      fijarMarca(marca) {
        set({ marca, tonosMarca: tonosParaMarca(marca.colorPrimario) });
      },
      alternarModulo(id) {
        const { modulosActivos } = get();
        if (modulosActivos.includes(id)) {
          if (puedeApagarse(id, modulosActivos, MODULOS).puede) {
            set({
              modulosActivos: modulosActivos.filter((m) => m !== id),
              perfil: "personalizado",
            });
          }
          return;
        }
        set({
          modulosActivos: alEncender(id, modulosActivos, MODULOS),
          perfil: "personalizado",
        });
      },
      aplicarPerfil(id) {
        set({ modulosActivos: modulosDePerfil(id), perfil: id });
      },
      fijarTema(tema) {
        set({ tema });
      },
      fijarDensidad(densidad) {
        set({ densidad });
      },
      alternarPanel() {
        set({ panelPlegado: !get().panelPlegado });
      },
    }),
    {
      name: CLAVE_CONFIGURACION,
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: ({
        marca,
        tonosMarca,
        modulosActivos,
        perfil,
        tema,
        densidad,
        panelPlegado,
      }): DatosConfiguracion => ({
        marca,
        tonosMarca,
        modulosActivos,
        perfil,
        tema,
        densidad,
        panelPlegado,
      }),
    },
  ),
);

/** La configuración de la demo: marca, módulos, perfil, tema y densidad, con sus acciones. */
export function useConfiguracion(): EstadoConfiguracion {
  return storeConfiguracion();
}

/** `true` si el módulo está encendido. */
export function useModuloActivo(id: IdModulo): boolean {
  return storeConfiguracion((estado) => estado.modulosActivos.includes(id));
}
