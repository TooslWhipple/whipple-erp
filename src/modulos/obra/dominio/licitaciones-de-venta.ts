import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre, mesDe } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { Entidad, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Licitaciones de venta (sub-plan 13b del catálogo 88): oportunidades que
 * otro convoca en un portal y a las que Comercial decide si participa. No se
 * cruzan con `Licitacion`, que es la que la empresa convoca a sus
 * contratistas. La ponderación y los cortes del encaje son diseño propio,
 * por validar con Allan (decisión 4).
 */

export type CriterioDeEncaje = "SERVICIOS" | "REQUISITOS" | "FECHAS" | "DOCUMENTOS";

/** Los cuatro criterios de la captura, con su peso: suman 1. */
export const CRITERIOS_DE_ENCAJE: readonly {
  id: CriterioDeEncaje;
  etiqueta: string;
  descripcion: string;
  peso: number;
}[] = [
  {
    id: "SERVICIOS",
    etiqueta: "Encaje con servicios",
    descripcion: "Qué tanto de lo que piden ya lo vende o lo presta la empresa.",
    peso: 0.4,
  },
  {
    id: "REQUISITOS",
    etiqueta: "Requisitos técnicos",
    descripcion: "Especificaciones, normas y certificaciones que exige la convocatoria.",
    peso: 0.25,
  },
  {
    id: "FECHAS",
    etiqueta: "Fechas y capacidad",
    descripcion: "Si los plazos de entrega caben en la carga de trabajo actual.",
    peso: 0.2,
  },
  {
    id: "DOCUMENTOS",
    etiqueta: "Documentos",
    descripcion: "Constancias, fianzas y registros que hay que presentar.",
    peso: 0.15,
  },
];

/** Puntos con los que un criterio cumple (chip «✓»); debajo es un punto a resolver («!»). */
export const UMBRAL_DE_CRITERIO = 70;
/** Desde este encaje el nivel es alto (verde). */
export const ENCAJE_ALTO = 80;
/** Desde este encaje el nivel es medio (ámbar); debajo, bajo (rojo). */
export const ENCAJE_MEDIO = 50;
/** Una licitación sin decidir avisa desde estos días antes de su cierre. */
export const DIAS_DE_ALERTA_DE_CIERRE = 7;
/** Con estos días o menos para el cierre, el aviso es urgente. */
export const DIAS_URGENTE_DE_CIERRE = 2;

export type NivelDeEncaje = "ALTO" | "MEDIO" | "BAJO";
export type EstadoDeLicitacionDeVenta = "POR_VALIDAR" | "VALIDADA" | "DESCARTADA";
export type AccionDeLicitacion = "VALIDAR" | "AJUSTAR" | "DESCARTAR";

export interface ValoracionDeCriterio {
  criterio: CriterioDeEncaje;
  /** De 0 a 100. */
  puntos: number;
  /** Lo que falta o explica la valoración. */
  nota?: string;
}

export interface PartidaDePrepropuesta {
  productoId: string;
  cantidad: number;
}

export interface PrePropuesta {
  alcance: string;
  partidas: PartidaDePrepropuesta[];
  notaDeAjuste?: string;
}

export interface Portal {
  id: string;
  nombre: string;
}

export interface LicitacionDeVenta extends Entidad {
  /** LV-AAAA-NNNN. */
  folio: string;
  portalId: string;
  convocante: string;
  titulo: string;
  /** La oportunidad simulada de la que salió (`OPORTUNIDADES_SIMULADAS`). */
  origenId: string;
  detectadaEn: FechaISO;
  cierre: FechaISO;
  valoraciones: ValoracionDeCriterio[];
  estado: EstadoDeLicitacionDeVenta;
  prePropuesta: PrePropuesta;
  motivoDeDescarte?: string;
}

/** Bitácora de lo que una persona decidió sobre una licitación (decisión 5). */
export interface DecisionDeLicitacion extends Entidad {
  licitacionId: string;
  accion: AccionDeLicitacion;
  usuarioId: string;
  fecha: MomentoISO;
  nota?: string;
}

export interface EscaneoDeLicitaciones extends Entidad {
  fecha: FechaISO;
  porPortal: { portalId: string; nuevas: number }[];
  nuevas: number;
}

export type EstadoVisibleDeLicitacion = EstadoDeLicitacionDeVenta | "CERRO_SIN_DECIDIR";

export const ETIQUETA_ESTADO_LICITACION: Record<
  EstadoVisibleDeLicitacion,
  { etiqueta: string; tono: "verde" | "ambar" | "rojo" | "neutro" }
> = {
  POR_VALIDAR: { etiqueta: "Por validar", tono: "ambar" },
  VALIDADA: { etiqueta: "Validada", tono: "verde" },
  DESCARTADA: { etiqueta: "Descartada", tono: "neutro" },
  CERRO_SIN_DECIDIR: { etiqueta: "Cerró sin decidir", tono: "rojo" },
};

export const ETIQUETA_ACCION_LICITACION: Record<AccionDeLicitacion, string> = {
  VALIDAR: "Validó",
  AJUSTAR: "Ajustó",
  DESCARTAR: "Descartó",
};

/** Puntos de un criterio en las valoraciones; el que falta vale 0. */
function puntosDe(
  valoraciones: readonly ValoracionDeCriterio[],
  criterio: CriterioDeEncaje,
): number {
  const puntos = valoraciones.find((v) => v.criterio === criterio)?.puntos ?? 0;
  return Math.min(100, Math.max(0, puntos));
}

/**
 * Suma ponderada de las valoraciones, redondeada, de 0 a 100. `sumar` la
 * deja antes en centésimas, para que un producto como 0.15 × 70 no caiga del
 * otro lado del medio punto por el error de punto flotante.
 */
export function puntuacionDeEncaje(
  valoraciones: readonly ValoracionDeCriterio[],
): number {
  return Math.round(
    sumar(CRITERIOS_DE_ENCAJE.map((c) => c.peso * puntosDe(valoraciones, c.id))),
  );
}

export function nivelDeEncaje(encaje: number): NivelDeEncaje {
  if (encaje >= ENCAJE_ALTO) return "ALTO";
  return encaje >= ENCAJE_MEDIO ? "MEDIO" : "BAJO";
}

/** Cada criterio, en el orden de `CRITERIOS_DE_ENCAJE`, y si cumple. */
export function criteriosCumplidos(
  valoraciones: readonly ValoracionDeCriterio[],
): { criterio: CriterioDeEncaje; cumple: boolean }[] {
  return CRITERIOS_DE_ENCAJE.map((c) => ({
    criterio: c.id,
    cumple: puntosDe(valoraciones, c.id) >= UMBRAL_DE_CRITERIO,
  }));
}

/** Las notas de los criterios que no cumplen: lo que hay que resolver antes de ofertar. */
export function puntosAResolver(valoraciones: readonly ValoracionDeCriterio[]): string[] {
  const noCumplen = new Set(
    criteriosCumplidos(valoraciones)
      .filter((c) => !c.cumple)
      .map((c) => c.criterio),
  );
  return valoraciones.flatMap((v) =>
    noCumplen.has(v.criterio) && v.nota ? [v.nota] : [],
  );
}

/** La recomendación de la pre-propuesta: sale solo del encaje (decisión 5). */
export function recomendacionDe(encaje: number): string {
  const sufijo = `(encaje ${encaje} de 100)`;
  switch (nivelDeEncaje(encaje)) {
    case "ALTO":
      return `Participar ${sufijo}`;
    case "MEDIO":
      return `Participar con reservas ${sufijo}`;
    case "BAJO":
      return `No participar ${sufijo}`;
  }
}

/** Días de `hoy` al cierre: 0 el día del cierre y negativo si ya pasó. */
export function diasParaCerrar(
  licitacion: Pick<LicitacionDeVenta, "cierre">,
  hoy: FechaISO,
): number {
  return diasEntre(hoy, licitacion.cierre);
}

/** «cierra en 3 días», «cierra hoy» o «cerró hace 2 días», según los días para cerrar. */
export function textoDeCierre(dias: number): string {
  if (dias === 0) return "cierra hoy";
  return dias > 0
    ? `cierra en ${formatCantidad(dias, "día", "días")}`
    : `cerró hace ${formatCantidad(-dias, "día", "días")}`;
}

/** Una por validar cuyo cierre ya pasó se muestra «Cerró sin decidir»; el día del cierre aún se decide. */
export function estadoVisible(
  licitacion: Pick<LicitacionDeVenta, "estado" | "cierre">,
  hoy: FechaISO,
): EstadoVisibleDeLicitacion {
  return licitacion.estado === "POR_VALIDAR" && licitacion.cierre < hoy
    ? "CERRO_SIN_DECIDIR"
    : licitacion.estado;
}

/** Por qué no se puede tomar la decisión, o `null`. */
export function errorDeDecision(
  licitacion: Pick<LicitacionDeVenta, "estado" | "cierre">,
  accion: AccionDeLicitacion,
  nota: string | undefined,
  hoy: FechaISO,
): string | null {
  const estado = estadoVisible(licitacion, hoy);
  if (estado === "CERRO_SIN_DECIDIR") {
    return "La licitación cerró sin decidir: ya no admite decisiones.";
  }
  if (estado !== "POR_VALIDAR") {
    return `La licitación ya está ${ETIQUETA_ESTADO_LICITACION[estado].etiqueta.toLowerCase()}: no admite otra decisión.`;
  }
  if (accion === "DESCARTAR" && !nota?.trim()) {
    return "Escribe el motivo del descarte.";
  }
  return null;
}

/** Lo que cambia un ajuste: el alcance, la cantidad de cada partida (en su orden) y una nota. */
export interface CambiosDePrePropuesta {
  alcance: string;
  cantidades: readonly number[];
  notaDeAjuste?: string;
}

export type ResultadoDeAjuste =
  | { ok: true; prePropuesta: PrePropuesta }
  | { ok: false; error: string; campo: "alcance" | "cantidad"; indice?: number };

/** La pre-propuesta con el ajuste: alcance no vacío y cantidades enteras positivas. */
export function prePropuestaAjustada(
  prePropuesta: PrePropuesta,
  cambios: CambiosDePrePropuesta,
): ResultadoDeAjuste {
  const alcance = cambios.alcance.trim();
  if (alcance === "") {
    return { ok: false, error: "Escribe el alcance sugerido.", campo: "alcance" };
  }
  if (cambios.cantidades.length !== prePropuesta.partidas.length) {
    return {
      ok: false,
      error: "Indica la cantidad de cada partida.",
      campo: "cantidad",
    };
  }
  const indice = cambios.cantidades.findIndex((c) => !Number.isInteger(c) || c <= 0);
  if (indice >= 0) {
    return {
      ok: false,
      error: "La cantidad debe ser un número entero mayor que cero.",
      campo: "cantidad",
      indice,
    };
  }
  const nota = cambios.notaDeAjuste?.trim();
  return {
    ok: true,
    prePropuesta: {
      alcance,
      partidas: prePropuesta.partidas.map((p, i) => ({
        ...p,
        cantidad: cambios.cantidades[i],
      })),
      ...(nota ? { notaDeAjuste: nota } : {}),
    },
  };
}

/** Importe de una partida sugerida con su precio de referencia; sin precio, `undefined`. */
export function importeDePartidaSugerida(
  partida: PartidaDePrepropuesta,
  precio: number | undefined,
): number | undefined {
  return precio === undefined ? undefined : redondearCentavos(precio * partida.cantidad);
}

/** Total de la pre-propuesta: precio por cantidad; una partida sin precio no suma. */
export function totalDePrePropuesta(
  partidas: readonly PartidaDePrepropuesta[],
  preciosPorProducto: ReadonlyMap<string, number>,
): number {
  return sumar(
    partidas.map(
      (p) => importeDePartidaSugerida(p, preciosPorProducto.get(p.productoId)) ?? 0,
    ),
  );
}

/** Decisiones tomadas en el mes de `hoy`. */
export function decisionesDelMes(
  decisiones: readonly Pick<DecisionDeLicitacion, "fecha">[],
  hoy: FechaISO,
): number {
  const mes = mesDe(hoy);
  return decisiones.filter((d) => mesDe(d.fecha.slice(0, 10)) === mes).length;
}
