import type { LucideIcon } from "lucide-react";

import type { Alerta } from "../alertas/tipos";
import type { SemillaAutorizacion } from "../autorizaciones/tipos";
import type { TareaProgramada } from "../programador/tipos";
import type { FechaISO } from "../tipos";
import type { AreaSolucion, IdSolucion } from "./soluciones";

/**
 * Los módulos del ERP. Los diez primeros son los originales; los demás ya
 * tienen id aunque su manifiesto llegue con el sub-plan que lo construye.
 */
export type IdModulo =
  | "tablero"
  | "proyectos"
  | "obra"
  | "finanzas"
  | "ventas"
  | "compras"
  | "inventario"
  | "contabilidad"
  | "catalogos"
  | "administracion"
  | "bandeja"
  | "mapas"
  | "inmuebles"
  | "mantenimiento"
  | "logistica"
  | "punto-de-venta"
  | "comercio-exterior"
  | "personal"
  | "copiloto"
  | "portales"
  | "ganaderia"
  | "espacios";

/** Recurso con permisos: el código de cada acción es `<modulo>.<recurso>.<accion>`. */
export interface RecursoModulo {
  id: string;
  etiqueta: string;
  acciones: readonly string[];
}

/** Pantalla del menú: su ruta exige `permiso` (el `ver` de su recurso). */
export interface ItemNavegacion {
  ruta: string;
  etiqueta: string;
  icono: LucideIcon;
  permiso: string;
  /** Sin ella la pantalla sale siempre que su módulo esté activo (solo en módulos esenciales). */
  solucion?: IdSolucion;
  /** Encabezado del panel, en módulos que reúnen pantallas de públicos distintos. */
  grupo?: string;
}

export interface ManifiestoModulo {
  id: IdModulo;
  nombre: string;
  descripcion: string;
  icono: LucideIcon;
  area: AreaSolucion;
  esencial: boolean;
  requiere: readonly IdModulo[];
  navegacion: readonly ItemNavegacion[];
  recursos: readonly RecursoModulo[];
  /** Las soluciones del catálogo que este módulo ya construyó. */
  soluciones: readonly IdSolucion[];
  /** Carga perezosa de las alertas del módulo (con `import()` dinámico). */
  alertas?: () => Promise<readonly Alerta[]>;
  /** Carga perezosa de las tareas programadas del módulo (con `import()` dinámico). */
  tareas?: () => Promise<readonly TareaProgramada[]>;
  /** Autorizaciones de demostración: datos planos, sin importar semillas pesadas. */
  autorizacionesDemo?: (hoy: FechaISO) => readonly SemillaAutorizacion[];
  /** Nombre legible de cada tipo de autorización que el módulo solicita: tipo → nombre. */
  tiposAutorizacion?: Readonly<Record<string, string>>;
}

/**
 * Lo que un sub-plan agrega a un módulo ajeno sin editar su manifiesto. Se
 * registra en `APORTES` y `combinarManifiestos` lo suma al módulo.
 */
export interface AporteDeModulo {
  modulo: IdModulo;
  navegacion?: readonly ItemNavegacion[];
  recursos?: readonly RecursoModulo[];
  soluciones?: readonly IdSolucion[];
  alertas?: () => Promise<readonly Alerta[]>;
  tareas?: () => Promise<readonly TareaProgramada[]>;
  autorizacionesDemo?: (hoy: FechaISO) => readonly SemillaAutorizacion[];
  /** Nombre legible de cada tipo de autorización que el módulo solicita: tipo → nombre. */
  tiposAutorizacion?: Readonly<Record<string, string>>;
}
