import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { MODULOS } from "@/modulos/registro";

import { CLAVE_CONFIGURACION } from "../claves";
import { tonosDeMarca, type TonosMarca } from "../tema/color";
import { migrarConfiguracion, normalizarConfiguracion } from "./migracion";
import {
  alEncenderSolucion,
  modulosActivosDe,
  paqueteDeSoluciones,
  puedeApagarseSolucion,
  solucionesDePaquete,
  type IdPaquete,
} from "./paquetes";
import type { IdSolucion } from "./soluciones";
import type { IdModulo } from "./tipos";

export type { IdPaquete } from "./paquetes";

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
  solucionesActivas: readonly IdSolucion[];
  paquete: IdPaquete | "personalizado";
  /** Derivado de `solucionesActivas`; no se guarda, se recalcula al rehidratar. */
  modulosActivos: readonly IdModulo[];
  tema: Tema;
  densidad: Densidad;
  panelPlegado: boolean;
}

interface AccionesConfiguracion {
  fijarMarca(marca: Marca): void;
  /**
   * Prende o apaga una solución; el paquete se deriva del conjunto que queda
   * (`paqueteDeSoluciones`): el que coincide exactamente o «personalizado».
   */
  alternarSolucion(id: IdSolucion): void;
  aplicarPaquete(id: IdPaquete): void;
  fijarTema(tema: Tema): void;
  fijarDensidad(densidad: Densidad): void;
  /** Pliega o despliega el panel de navegación (⌘B). */
  alternarPanel(): void;
}

export type EstadoConfiguracion = DatosConfiguracion & AccionesConfiguracion;

/** Lo que se guarda en el navegador: todo menos los módulos activos, que se derivan. */
type ConfiguracionGuardada = Omit<DatosConfiguracion, "modulosActivos">;

const SOLUCIONES_INICIALES = solucionesDePaquete("completo", MODULOS);

/** Un navegador nuevo arranca con el paquete completo: todas las soluciones disponibles. */
const CONFIGURACION_INICIAL: DatosConfiguracion = {
  marca: MARCA_INICIAL,
  tonosMarca: tonosParaMarca(MARCA_INICIAL.colorPrimario),
  solucionesActivas: SOLUCIONES_INICIALES,
  paquete: "completo",
  modulosActivos: modulosActivosDe(SOLUCIONES_INICIALES, MODULOS),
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
      alternarSolucion(id) {
        const { solucionesActivas } = get();
        if (solucionesActivas.includes(id)) {
          if (puedeApagarseSolucion(id, solucionesActivas, MODULOS).puede) {
            const restantes = solucionesActivas.filter((s) => s !== id);
            set({
              solucionesActivas: restantes,
              paquete: paqueteDeSoluciones(restantes, MODULOS),
              modulosActivos: modulosActivosDe(restantes, MODULOS),
            });
          }
          return;
        }
        const encendidas = alEncenderSolucion(id, solucionesActivas, MODULOS);
        set({
          solucionesActivas: encendidas,
          paquete: paqueteDeSoluciones(encendidas, MODULOS),
          modulosActivos: modulosActivosDe(encendidas, MODULOS),
        });
      },
      aplicarPaquete(id) {
        const soluciones = solucionesDePaquete(id, MODULOS);
        set({
          solucionesActivas: soluciones,
          paquete: id,
          modulosActivos: modulosActivosDe(soluciones, MODULOS),
        });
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
      version: 2,
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: ({
        marca,
        tonosMarca,
        solucionesActivas,
        paquete,
        tema,
        densidad,
        panelPlegado,
      }): ConfiguracionGuardada => ({
        marca,
        tonosMarca,
        solucionesActivas,
        paquete,
        tema,
        densidad,
        panelPlegado,
      }),
      // La forma la valida `normalizarConfiguracion` en `merge`, que corre justo después.
      migrate: (persistido, version) =>
        migrarConfiguracion(persistido, version, MODULOS) as ConfiguracionGuardada,
      merge: (persistido, actual) => ({
        ...actual,
        ...(persistido as Partial<ConfiguracionGuardada>),
        ...normalizarConfiguracion(persistido, MODULOS),
      }),
    },
  ),
);

/** La configuración de la demo: marca, soluciones, paquete, tema y densidad, con sus acciones. */
export function useConfiguracion(): EstadoConfiguracion {
  return storeConfiguracion();
}

/** `true` si el módulo está encendido. */
export function useModuloActivo(id: IdModulo): boolean {
  return storeConfiguracion((estado) => estado.modulosActivos.includes(id));
}

/** `true` si la solución está prendida. */
export function useSolucionActiva(id: IdSolucion): boolean {
  return storeConfiguracion((estado) => estado.solucionesActivas.includes(id));
}
