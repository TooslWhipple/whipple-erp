import type { TonoChip } from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { ETIQUETA_ETAPA, seVendenLotes } from "./desarrollos";
import type {
  Desarrollo,
  DocumentoLote,
  EstadoLote,
  Lote,
  MovimientoLote,
  TipoDocumentoLote,
  UsoLote,
} from "./tipos";

export const ESTADOS_LOTE: readonly EstadoLote[] = [
  "DISPONIBLE",
  "APARTADO",
  "VENDIDO",
  "ESCRITURADO",
];

export const ETIQUETA_ESTADO_LOTE: Record<EstadoLote, string> = {
  DISPONIBLE: "Disponible",
  APARTADO: "Apartado",
  VENDIDO: "Vendido",
  ESCRITURADO: "Escriturado",
};

/** Los colores de la captura `p28-1`: verde, amarillo, azul y gris. */
export const TONO_ESTADO_LOTE: Record<EstadoLote, TonoChip> = {
  DISPONIBLE: "verde",
  APARTADO: "ambar",
  VENDIDO: "azul",
  ESCRITURADO: "neutro",
};

export const USOS_LOTE: readonly UsoLote[] = ["HABITACIONAL", "COMERCIAL", "MIXTO"];

export const ETIQUETA_USO: Record<UsoLote, string> = {
  HABITACIONAL: "Habitacional",
  COMERCIAL: "Comercial",
  MIXTO: "Mixto",
};

export const DOCUMENTOS_LOTE: readonly TipoDocumentoLote[] = [
  "ESCRITURA",
  "PREDIAL",
  "PLANO",
];

export const ETIQUETA_DOCUMENTO_LOTE: Record<TipoDocumentoLote, string> = {
  ESCRITURA: "Escritura",
  PREDIAL: "Predial",
  PLANO: "Plano",
};

/** Responsable de los lotes recién lotificados. */
export const RESPONSABLE_POR_OMISION = "Área comercial";

/** Topes de la lotificación (decisión 16) y de la colección (C1.6). */
export const MAXIMO_MANZANAS = 20;
export const MAXIMO_LOTES_POR_MANZANA = 20;
export const MAXIMO_LOTES = 300;

export function claveDeLote(manzana: number, numero: number): string {
  return `M${manzana}-L${numero}`;
}

export function documentosLoteFaltantes(
  expediente: readonly DocumentoLote[],
): TipoDocumentoLote[] {
  return DOCUMENTOS_LOTE.filter((tipo) => !expediente.some((d) => d.tipo === tipo));
}

export function expedienteLoteCompleto(expediente: readonly DocumentoLote[]): boolean {
  return documentosLoteFaltantes(expediente).length === 0;
}

/** Un lote apartado cuya vigencia ya pasó: se señala y se puede liberar, no se libera solo. */
export function apartadoLoteVencido<T extends Pick<Lote, "estado" | "apartadoHasta">>(
  lote: T,
  hoy: FechaISO,
): lote is T & { apartadoHasta: FechaISO } {
  return (
    lote.estado === "APARTADO" &&
    lote.apartadoHasta !== undefined &&
    lote.apartadoHasta < hoy
  );
}

/** El siguiente paso del lote según su estado (captura `p28-1`). */
export function siguientePaso(lote: Pick<Lote, "estado">): string {
  switch (lote.estado) {
    case "DISPONIBLE":
      return "Apartado";
    case "APARTADO":
      return "Firma de promesa";
    case "VENDIDO":
      return "Escrituración";
    case "ESCRITURADO":
      return "Sin pasos pendientes";
  }
}

/* ------------------------------------------------------------------- Ciclo */

export type AccionLote = "APARTAR" | "VENDER" | "ESCRITURAR" | "LIBERAR";

/**
 * Motivo por el que no se puede aplicar la acción, o `null` (decisión 16).
 * Apartar y vender exigen el desarrollo en preventa o abierto; vender, un
 * apartado vigente; escriturar, el lote vendido y su expediente completo.
 */
export function errorDeAccion(
  lote: Lote,
  accion: AccionLote,
  desarrollo: Pick<Desarrollo, "etapa">,
  hoy: FechaISO,
): string | null {
  const enVenta = seVendenLotes(desarrollo)
    ? null
    : `El desarrollo está en ${ETIQUETA_ETAPA[desarrollo.etapa].toLowerCase()}: aún no vende lotes.`;
  switch (accion) {
    case "APARTAR":
      return lote.estado === "DISPONIBLE"
        ? enVenta
        : `El lote ${lote.clave} no está disponible.`;
    case "VENDER":
      if (lote.estado !== "APARTADO") return `El lote ${lote.clave} no está apartado.`;
      return apartadoLoteVencido(lote, hoy)
        ? `El apartado del lote ${lote.clave} venció: libéralo o apártalo de nuevo.`
        : enVenta;
    case "ESCRITURAR":
      if (lote.estado !== "VENDIDO") return `El lote ${lote.clave} no está vendido.`;
      return expedienteLoteCompleto(lote.expediente)
        ? null
        : `Falta en el expediente: ${documentosLoteFaltantes(lote.expediente)
            .map((t) => ETIQUETA_DOCUMENTO_LOTE[t].toLowerCase())
            .join(", ")}.`;
    case "LIBERAR":
      return lote.estado === "APARTADO"
        ? null
        : `El lote ${lote.clave} no está apartado.`;
  }
}

export interface DatosApartado {
  clienteId: string;
  vendedorId: string;
  apartadoHasta: FechaISO;
}

/** Una acción con lo que necesita: apartar lleva cliente, vendedor y vigencia. */
export type AccionConDatos =
  { tipo: "APARTAR"; apartado: DatosApartado } | { tipo: Exclude<AccionLote, "APARTAR"> };

/** Los cambios de una acción ya validada, con su movimiento en el historial. */
export function cambiosDeAccion(
  lote: Lote,
  accion: AccionConDatos,
  quien: { usuarioId: string; momento: MomentoISO },
): Partial<Lote> {
  const movimiento = (estado: EstadoLote, nota: string): MovimientoLote[] => [
    ...lote.historial,
    { momento: quien.momento, estado, usuarioId: quien.usuarioId, nota },
  ];
  switch (accion.tipo) {
    case "APARTAR":
      return {
        estado: "APARTADO",
        ...accion.apartado,
        historial: movimiento(
          "APARTADO",
          `Apartado hasta el ${formatFecha(accion.apartado.apartadoHasta)}`,
        ),
      };
    case "VENDER":
      return {
        estado: "VENDIDO",
        apartadoHasta: undefined,
        historial: movimiento("VENDIDO", "Venta con firma de promesa"),
      };
    case "ESCRITURAR":
      return {
        estado: "ESCRITURADO",
        historial: movimiento("ESCRITURADO", "Escriturado"),
      };
    case "LIBERAR":
      return {
        estado: "DISPONIBLE",
        clienteId: undefined,
        vendedorId: undefined,
        apartadoHasta: undefined,
        historial: movimiento("DISPONIBLE", "Apartado liberado"),
      };
  }
}

/* ------------------------------------------------------------- Lotificación */

export interface ParametrosLotificacion {
  manzanaInicial: number;
  manzanas: number;
  lotesPorManzana: number;
  superficieM2: number;
  uso: UsoLote;
  /** Precio base de cada lote. */
  precio: number;
}

function manzanasDe(parametros: ParametrosLotificacion): number[] {
  return Array.from(
    { length: parametros.manzanas },
    (_, i) => parametros.manzanaInicial + i,
  );
}

/** Los lotes que la lotificación reemplaza: los de sus manzanas. */
export function lotesReemplazados(
  parametros: ParametrosLotificacion,
  lotesDelDesarrollo: readonly Lote[],
): Lote[] {
  const manzanas = new Set(manzanasDe(parametros));
  return lotesDelDesarrollo.filter((lote) => manzanas.has(lote.manzana));
}

/**
 * Motivo por el que no se puede lotificar, o `null` (decisión 16): hasta 20
 * manzanas por 20 lotes; solo reemplaza manzanas sin lotes apartados, vendidos
 * ni escriturados, y la colección no pasa de 300 lotes.
 */
export function errorDeLotificacion(
  parametros: ParametrosLotificacion,
  lotesDelDesarrollo: readonly Lote[],
  totalDeLotes: number,
): string | null {
  const { manzanaInicial, manzanas, lotesPorManzana } = parametros;
  if (!Number.isInteger(manzanaInicial) || manzanaInicial < 1) {
    return "La manzana inicial debe ser un entero desde 1.";
  }
  if (!Number.isInteger(manzanas) || manzanas < 1 || manzanas > MAXIMO_MANZANAS) {
    return `Las manzanas van de 1 a ${MAXIMO_MANZANAS}.`;
  }
  if (
    !Number.isInteger(lotesPorManzana) ||
    lotesPorManzana < 1 ||
    lotesPorManzana > MAXIMO_LOTES_POR_MANZANA
  ) {
    return `Los lotes por manzana van de 1 a ${MAXIMO_LOTES_POR_MANZANA}.`;
  }
  if (!(parametros.superficieM2 > 0)) return "La superficie debe ser mayor que cero.";
  if (!(parametros.precio > 0)) return "El precio base debe ser mayor que cero.";
  const reemplazados = lotesReemplazados(parametros, lotesDelDesarrollo);
  const ocupado = reemplazados.find((lote) => lote.estado !== "DISPONIBLE");
  if (ocupado) {
    return `La manzana M${ocupado.manzana} tiene lotes apartados, vendidos o escriturados: no se puede relotificar.`;
  }
  const despues = totalDeLotes - reemplazados.length + manzanas * lotesPorManzana;
  if (despues > MAXIMO_LOTES) {
    return `Quedarían ${despues} lotes en total y el tope de la demo es de ${MAXIMO_LOTES}.`;
  }
  return null;
}

export type LoteNuevo = Omit<Lote, "id" | "creadoEn" | "actualizadoEn">;

/** Los lotes de la lotificación, todos disponibles, con su alta en el historial. */
export function lotesDeLotificacion(
  desarrollo: Pick<Desarrollo, "id" | "sucursalId">,
  parametros: ParametrosLotificacion,
  quien: { usuarioId: string; momento: MomentoISO },
): LoteNuevo[] {
  return manzanasDe(parametros).flatMap((manzana) =>
    Array.from({ length: parametros.lotesPorManzana }, (_, i): LoteNuevo => ({
      sucursalId: desarrollo.sucursalId,
      desarrolloId: desarrollo.id,
      manzana,
      numero: i + 1,
      clave: claveDeLote(manzana, i + 1),
      superficieM2: parametros.superficieM2,
      uso: parametros.uso,
      precio: parametros.precio,
      estado: "DISPONIBLE",
      responsable: RESPONSABLE_POR_OMISION,
      expediente: [],
      historial: [
        {
          momento: quien.momento,
          estado: "DISPONIBLE",
          usuarioId: quien.usuarioId,
          nota: "Lotificación",
        },
      ],
    })),
  );
}

/* ---------------------------------------------------------------- Agregados */

export interface Manzana {
  manzana: number;
  lotes: Lote[];
}

/** Lotes agrupados por manzana, en orden de manzana y de número. */
export function agruparPorManzana(lotes: readonly Lote[]): Manzana[] {
  const porManzana = new Map<number, Lote[]>();
  for (const lote of lotes) {
    porManzana.set(lote.manzana, [...(porManzana.get(lote.manzana) ?? []), lote]);
  }
  return [...porManzana]
    .sort(([a], [b]) => a - b)
    .map(([manzana, suyos]) => ({
      manzana,
      lotes: suyos.toSorted((a, b) => a.numero - b.numero),
    }));
}

export function conteoPorEstado(
  lotes: readonly Pick<Lote, "estado">[],
): Record<EstadoLote, number> {
  const conteo: Record<EstadoLote, number> = {
    DISPONIBLE: 0,
    APARTADO: 0,
    VENDIDO: 0,
    ESCRITURADO: 0,
  };
  for (const lote of lotes) conteo[lote.estado] += 1;
  return conteo;
}

export interface ValorDeLotes {
  /** Lotes vendidos o escriturados. */
  vendido: number;
  /** Lotes disponibles o apartados. */
  porVender: number;
}

export function valorDeLotes(
  lotes: readonly Pick<Lote, "estado" | "precio">[],
): ValorDeLotes {
  return lotes.reduce<ValorDeLotes>(
    (valor, lote) =>
      lote.estado === "VENDIDO" || lote.estado === "ESCRITURADO"
        ? { ...valor, vendido: valor.vendido + lote.precio }
        : { ...valor, porVender: valor.porVender + lote.precio },
    { vendido: 0, porVender: 0 },
  );
}
