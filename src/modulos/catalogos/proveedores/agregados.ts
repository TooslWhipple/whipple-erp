import type { PartidaObra, Proveedor } from "../dominio/tipos";

export type FiltroTipo = "todos" | "proveedores" | "contratistas";
export type FiltroEstado = "todos" | "activos" | "inactivos";

export interface FiltrosProveedores {
  tipo: FiltroTipo;
  estado: FiltroEstado;
  /** `undefined`: cualquier partida. */
  partida?: PartidaObra;
}

/** Proveedores que pasan los filtros de tipo, estado y partida. */
export function filtrarProveedores(
  proveedores: readonly Proveedor[],
  filtros: FiltrosProveedores,
): Proveedor[] {
  return proveedores.filter(
    (proveedor) =>
      (filtros.tipo === "todos" ||
        (filtros.tipo === "contratistas") === proveedor.esContratista) &&
      (filtros.estado === "todos" ||
        (filtros.estado === "activos") === proveedor.activo) &&
      (filtros.partida === undefined || proveedor.partidasObra.includes(filtros.partida)),
  );
}

/** Conteo para las pestañas de tipo. */
export function conteoPorTipo(
  proveedores: readonly Proveedor[],
): Record<FiltroTipo, number> {
  const contratistas = proveedores.filter((proveedor) => proveedor.esContratista).length;
  return {
    todos: proveedores.length,
    proveedores: proveedores.length - contratistas,
    contratistas,
  };
}

export interface KpisProveedores {
  activos: number;
  /** Contratistas activos. */
  contratistas: number;
  /** Activos con cuenta bancaria capturada. */
  conDatosBancarios: number;
}

export function kpisProveedores(proveedores: readonly Proveedor[]): KpisProveedores {
  const activos = proveedores.filter((proveedor) => proveedor.activo);
  return {
    activos: activos.length,
    contratistas: activos.filter((proveedor) => proveedor.esContratista).length,
    conDatosBancarios: activos.filter(
      (proveedor) => proveedor.cuentaBancaria !== undefined,
    ).length,
  };
}

/** Partidas que caben en la celda de la tabla y cuántas quedan fuera ("+N"). */
export function partidasEnCelda(
  partidas: readonly PartidaObra[],
  maximo = 2,
): { visibles: PartidaObra[]; restantes: number } {
  return {
    visibles: partidas.slice(0, maximo),
    restantes: Math.max(0, partidas.length - maximo),
  };
}
