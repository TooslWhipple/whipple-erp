import {
  AREAS,
  type AreaSolucion,
  type IdSolucion,
  type Solucion,
  type TipoSolucion,
} from "@/nucleo/modulos/soluciones";

/*
 * Vista-modelo pura del Catálogo de soluciones: columnas por área, filtros,
 * indicadores y «Mi paquete». No lee el registro: recibe las soluciones
 * disponibles y las activas como argumento.
 */

export type EstadoSolucion = "DISPONIBLE" | "EN_CONSTRUCCION";

export interface FiltrosCatalogo {
  industria?: string;
  tipo?: TipoSolucion;
  estado?: EstadoSolucion;
}

export interface TarjetaSolucion {
  id: IdSolucion;
  nombre: string;
  descripcion: string;
  area: AreaSolucion;
  tipo: TipoSolucion;
  industria: string;
  disponible: boolean;
  activa: boolean;
  /** Sistema del que sale la solución; solo con `verOrigen`. */
  origen?: string;
}

export interface ColumnaArea {
  area: AreaSolucion;
  tarjetas: TarjetaSolucion[];
}

export interface IndicadoresCatalogo {
  soluciones: number;
  industrias: number;
  disponibles: number;
  enConstruccion: number;
}

export interface VistaCatalogo {
  /** Solo las áreas con alguna tarjeta tras filtrar, en el orden de `AREAS`. */
  columnas: ColumnaArea[];
  /** Del catálogo completo, sin filtros. */
  indicadores: IndicadoresCatalogo;
  /** Las industrias del catálogo, en orden alfabético, para el filtro. */
  industrias: string[];
  /** Las soluciones prendidas, en el orden del catálogo. */
  miPaquete: TarjetaSolucion[];
}

/** Una solución del catálogo con su id literal (como las de `SOLUCIONES`). */
type SolucionConId = Solucion & { id: IdSolucion };

export const ETIQUETA_TIPO: Record<TipoSolucion, string> = {
  BASE: "Base",
  NUCLEO: "Núcleo",
  PLUGIN: "Complemento",
};

function aTarjeta(
  solucion: SolucionConId,
  disponibles: ReadonlySet<string>,
  activas: ReadonlySet<string>,
  verOrigen: boolean,
): TarjetaSolucion {
  const tarjeta: TarjetaSolucion = {
    id: solucion.id,
    nombre: solucion.nombre,
    descripcion: solucion.descripcion,
    area: solucion.area,
    tipo: solucion.tipo,
    industria: solucion.industria,
    disponible: disponibles.has(solucion.id),
    activa: activas.has(solucion.id),
  };
  if (verOrigen) {
    tarjeta.origen = solucion.origen;
  }
  return tarjeta;
}

function cumpleFiltros(tarjeta: TarjetaSolucion, filtros: FiltrosCatalogo): boolean {
  if (filtros.industria !== undefined && tarjeta.industria !== filtros.industria) {
    return false;
  }
  if (filtros.tipo !== undefined && tarjeta.tipo !== filtros.tipo) {
    return false;
  }
  if (filtros.estado !== undefined) {
    const estado: EstadoSolucion = tarjeta.disponible ? "DISPONIBLE" : "EN_CONSTRUCCION";
    if (estado !== filtros.estado) {
      return false;
    }
  }
  return true;
}

export function vistaCatalogo(entrada: {
  soluciones: readonly SolucionConId[];
  disponibles: readonly IdSolucion[];
  activas: readonly IdSolucion[];
  filtros: FiltrosCatalogo;
  verOrigen: boolean;
}): VistaCatalogo {
  const disponibles = new Set<string>(entrada.disponibles);
  const activas = new Set<string>(entrada.activas);
  const tarjetas = entrada.soluciones.map((s) =>
    aTarjeta(s, disponibles, activas, entrada.verOrigen),
  );
  const filtradas = tarjetas.filter((t) => cumpleFiltros(t, entrada.filtros));
  const columnas = AREAS.map((area) => ({
    area,
    tarjetas: filtradas.filter((t) => t.area === area),
  })).filter((columna) => columna.tarjetas.length > 0);
  const industrias = [...new Set(tarjetas.map((t) => t.industria))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
  const cuantasDisponibles = tarjetas.filter((t) => t.disponible).length;
  return {
    columnas,
    indicadores: {
      soluciones: tarjetas.length,
      industrias: industrias.length,
      disponibles: cuantasDisponibles,
      enConstruccion: tarjetas.length - cuantasDisponibles,
    },
    industrias,
    miPaquete: tarjetas.filter((t) => t.activa),
  };
}
