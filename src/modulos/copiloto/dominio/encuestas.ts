import type { TonoChip } from "@/components/shared";
import {
  diasEntre,
  inicioDeMes,
  mesDe,
  mesesDelPeriodo,
  sumarMeses,
} from "@/nucleo/fechas";
import { formatCantidad, formatMesAnio, formatNumero } from "@/nucleo/formato";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { Severidad } from "./severidad";

/*
 * Encuestas de satisfacción de clientes y socios (decisiones 5 a 8 del sub-plan
 * 18b): el NPS, su tendencia y los insights por reglas. Diseño propio, por
 * validar con Allan.
 */

/** Meses que abarca el centro de inteligencia, contando el actual. */
export const MESES_DE_ENCUESTA = 6;

/** Días que puede esperar un detractor antes de contar como desatendido. */
export const DIAS_SIN_SEGUIMIENTO = 7;

/** Con menos respuestas, el NPS de un tema no dice nada. */
export const MINIMO_DE_RESPUESTAS_POR_TEMA = 5;

/** Letras que pide como mínimo la nota de un seguimiento. */
export const LARGO_MINIMO_DE_NOTA = 5;

export const TEMAS_DE_ENCUESTA = [
  "ATENCION",
  "ENTREGA",
  "PRECIO",
  "CALIDAD",
  "FACTURACION",
  "INSTALACIONES",
] as const;

export type TemaDeEncuesta = (typeof TEMAS_DE_ENCUESTA)[number];

export const ETIQUETA_TEMA_DE_ENCUESTA: Readonly<Record<TemaDeEncuesta, string>> = {
  ATENCION: "Atención",
  ENTREGA: "Entrega",
  PRECIO: "Precio",
  CALIDAD: "Calidad",
  FACTURACION: "Facturación",
  INSTALACIONES: "Instalaciones",
};

export type CanalDeEncuesta = "WHATSAPP" | "CORREO" | "PRESENCIAL";

export const ETIQUETA_CANAL_DE_ENCUESTA: Readonly<Record<CanalDeEncuesta, string>> = {
  WHATSAPP: "WhatsApp",
  CORREO: "Correo",
  PRESENCIAL: "Presencial",
};

export interface SeguimientoDeEncuesta {
  nota: string;
  usuarioId: string;
  momento: MomentoISO;
}

export interface EncuestaDeSatisfaccion extends EntidadDeSucursal {
  clienteId: string;
  fecha: FechaISO;
  /** De 0 a 10. */
  calificacion: number;
  tema: TemaDeEncuesta;
  canal: CanalDeEncuesta;
  comentario?: string;
  /** Solo en un detractor ya atendido. */
  seguimiento?: SeguimientoDeEncuesta;
}

export type TipoDeRespuesta = "PROMOTOR" | "PASIVO" | "DETRACTOR";

export const ETIQUETA_TIPO_DE_RESPUESTA: Readonly<Record<TipoDeRespuesta, string>> = {
  PROMOTOR: "Promotor",
  PASIVO: "Pasivo",
  DETRACTOR: "Detractor",
};

export const TONO_TIPO_DE_RESPUESTA: Readonly<Record<TipoDeRespuesta, TonoChip>> = {
  PROMOTOR: "verde",
  PASIVO: "ambar",
  DETRACTOR: "rojo",
};

/** Promotor de 9 a 10, pasivo de 7 a 8 y detractor de 0 a 6. */
export function tipoDeRespuesta(calificacion: number): TipoDeRespuesta {
  if (calificacion >= 9) return "PROMOTOR";
  return calificacion >= 7 ? "PASIVO" : "DETRACTOR";
}

/** Cuántas respuestas hay de un tipo. */
function cuantasDeTipo(
  encuestas: readonly EncuestaDeSatisfaccion[],
  tipo: TipoDeRespuesta,
): number {
  return encuestas.filter((e) => tipoDeRespuesta(e.calificacion) === tipo).length;
}

/** La fracción de las respuestas que son de un tipo; 0 sin respuestas. */
export function fraccionDeTipo(
  encuestas: readonly EncuestaDeSatisfaccion[],
  tipo: TipoDeRespuesta,
): number {
  return encuestas.length === 0 ? 0 : cuantasDeTipo(encuestas, tipo) / encuestas.length;
}

/** Promotores menos detractores entre respuestas, de -100 a 100; `null` sin respuestas. */
export function nps(encuestas: readonly EncuestaDeSatisfaccion[]): number | null {
  if (encuestas.length === 0) return null;
  const diferencia =
    cuantasDeTipo(encuestas, "PROMOTOR") - cuantasDeTipo(encuestas, "DETRACTOR");
  // `|| 0` quita el cero negativo que deja redondear una fracción negativa pequeña.
  return Math.round((diferencia / encuestas.length) * 100) || 0;
}

function inicioDelPeriodo(hoy: FechaISO): FechaISO {
  return inicioDeMes(sumarMeses(hoy, 1 - MESES_DE_ENCUESTA));
}

/** Las encuestas de los últimos seis meses: los cinco completos y el actual hasta hoy. */
export function encuestasDelPeriodo(
  encuestas: readonly EncuestaDeSatisfaccion[],
  hoy: FechaISO,
): EncuestaDeSatisfaccion[] {
  const desde = inicioDelPeriodo(hoy);
  return encuestas.filter((e) => e.fecha >= desde && e.fecha <= hoy);
}

export interface NpsDelMes {
  /** "AAAA-MM". */
  mes: string;
  nps: number | null;
  respuestas: number;
}

/** El NPS de cada mes del periodo, también de los que no tienen respuestas. */
export function npsPorMes(
  encuestas: readonly EncuestaDeSatisfaccion[],
  hoy: FechaISO,
): NpsDelMes[] {
  const delPeriodo = encuestasDelPeriodo(encuestas, hoy);
  return mesesDelPeriodo(inicioDelPeriodo(hoy), hoy).map((mes) => {
    const delMes = delPeriodo.filter((e) => mesDe(e.fecha) === mes);
    return { mes, nps: nps(delMes), respuestas: delMes.length };
  });
}

export interface NpsDelTema {
  tema: TemaDeEncuesta;
  nps: number;
  respuestas: number;
}

/** El NPS de cada tema con respuestas, en el orden de `TEMAS_DE_ENCUESTA`. */
export function npsPorTema(encuestas: readonly EncuestaDeSatisfaccion[]): NpsDelTema[] {
  return TEMAS_DE_ENCUESTA.flatMap((tema) => {
    const delTema = encuestas.filter((e) => e.tema === tema);
    const valor = nps(delTema);
    return valor === null ? [] : [{ tema, nps: valor, respuestas: delTema.length }];
  });
}

export interface NpsDeSucursal {
  sucursalId: string;
  nps: number;
  respuestas: number;
}

/** El NPS de cada sucursal con respuestas, de la peor a la mejor. */
export function npsPorSucursal(
  encuestas: readonly EncuestaDeSatisfaccion[],
): NpsDeSucursal[] {
  return [...new Set(encuestas.map((e) => e.sucursalId))]
    .sort()
    .flatMap((sucursalId) => {
      const suyas = encuestas.filter((e) => e.sucursalId === sucursalId);
      const valor = nps(suyas);
      return valor === null ? [] : [{ sucursalId, nps: valor, respuestas: suyas.length }];
    })
    .sort((a, b) => a.nps - b.nps);
}

/** Solo a un detractor sin seguimiento se le puede dar uno. */
export function admiteSeguimiento(encuesta: EncuestaDeSatisfaccion): boolean {
  return (
    tipoDeRespuesta(encuesta.calificacion) === "DETRACTOR" &&
    encuesta.seguimiento === undefined
  );
}

/** Los detractores que llevan más de `DIAS_SIN_SEGUIMIENTO` días esperando, primero el más antiguo. */
export function detractoresSinSeguimiento(
  encuestas: readonly EncuestaDeSatisfaccion[],
  hoy: FechaISO,
): EncuestaDeSatisfaccion[] {
  return encuestas
    .filter((e) => admiteSeguimiento(e) && diasEntre(e.fecha, hoy) > DIAS_SIN_SEGUIMIENTO)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export interface CaidaDeTema {
  tema: TemaDeEncuesta;
  /** El mes previo al último completo, "AAAA-MM". */
  mesPrevio: string;
  npsPrevio: number;
  /** El último mes completo, "AAAA-MM". */
  mesUltimo: string;
  npsUltimo: number;
  /** Puntos de NPS que perdió; siempre mayor que cero. */
  caida: number;
}

/**
 * El tema cuyo NPS más bajó en el último mes completo contra el mes previo, con
 * `MINIMO_DE_RESPUESTAS_POR_TEMA` respuestas o más en cada uno; `undefined` si
 * ninguno bajó.
 */
export function temaQueMasCae(
  encuestas: readonly EncuestaDeSatisfaccion[],
  hoy: FechaISO,
): CaidaDeTema | undefined {
  const mesUltimo = mesDe(sumarMeses(inicioDeMes(hoy), -1));
  const mesPrevio = mesDe(sumarMeses(inicioDeMes(hoy), -2));
  const suficientes = (mes: string) =>
    npsPorTema(encuestas.filter((e) => mesDe(e.fecha) === mes)).filter(
      ({ respuestas }) => respuestas >= MINIMO_DE_RESPUESTAS_POR_TEMA,
    );
  const previos = new Map(suficientes(mesPrevio).map((t) => [t.tema, t.nps]));
  const [mayor] = suficientes(mesUltimo)
    .flatMap(({ tema, nps: npsUltimo }): CaidaDeTema[] => {
      const npsPrevio = previos.get(tema);
      if (npsPrevio === undefined || npsPrevio <= npsUltimo) return [];
      const caida = npsPrevio - npsUltimo;
      return [{ tema, mesPrevio, npsPrevio, mesUltimo, npsUltimo, caida }];
    })
    .sort((a, b) => b.caida - a.caida);
  return mayor;
}

/** El tema con mejor NPS entre los que tienen respuestas suficientes. */
function mejorTema(encuestas: readonly EncuestaDeSatisfaccion[]): NpsDelTema | undefined {
  const [mejor] = npsPorTema(encuestas)
    .filter(({ respuestas }) => respuestas >= MINIMO_DE_RESPUESTAS_POR_TEMA)
    .sort((a, b) => b.nps - a.nps);
  return mejor;
}

/** «210 respuestas», concordado. */
export function textoDeRespuestas(cantidad: number): string {
  return formatCantidad(cantidad, "respuesta", "respuestas");
}

export type ClaveDeInsight =
  "TEMA_QUE_MAS_CAE" | "SIN_SEGUIMIENTO" | "SUCURSAL_CON_MENOR_NPS" | "MEJOR_TEMA";

export interface Insight {
  clave: ClaveDeInsight;
  titulo: string;
  detalle: string;
  severidad: Severidad;
  /** Qué hacer con él. */
  accion: string;
}

/**
 * Los insights del periodo, por reglas y en su orden (decisión 7): cada uno sale
 * solo si hay datos que lo sostengan.
 */
export function insights(
  encuestas: readonly EncuestaDeSatisfaccion[],
  hoy: FechaISO,
  nombreDeSucursal: (id: string) => string,
): Insight[] {
  const delPeriodo = encuestasDelPeriodo(encuestas, hoy);
  const lista: Insight[] = [];

  const caida = temaQueMasCae(delPeriodo, hoy);
  if (caida) {
    lista.push({
      clave: "TEMA_QUE_MAS_CAE",
      titulo: `${ETIQUETA_TEMA_DE_ENCUESTA[caida.tema]} es el tema que más cae`,
      detalle: `Su NPS pasó de ${formatNumero(caida.npsPrevio)} en ${formatMesAnio(caida.mesPrevio)} a ${formatNumero(caida.npsUltimo)} en ${formatMesAnio(caida.mesUltimo)}: ${formatCantidad(caida.caida, "punto", "puntos")} menos.`,
      severidad: "ALTA",
      accion:
        "Lee los comentarios de este tema y acuerda con su responsable qué cambiar.",
    });
  }

  const desatendidos = detractoresSinSeguimiento(delPeriodo, hoy);
  if (desatendidos.length > 0) {
    lista.push({
      clave: "SIN_SEGUIMIENTO",
      titulo: formatCantidad(
        desatendidos.length,
        "detractor sin seguimiento",
        "detractores sin seguimiento",
      ),
      detalle: `Calificación de detractor y más de ${formatCantidad(DIAS_SIN_SEGUIMIENTO, "día", "días")} sin respuesta nuestra.`,
      severidad: "ALTA",
      accion:
        "Empieza por el más antiguo y anota el seguimiento en la tabla de encuestas.",
    });
  }

  const sucursales = npsPorSucursal(delPeriodo);
  if (sucursales.length > 1) {
    const [peor] = sucursales;
    lista.push({
      clave: "SUCURSAL_CON_MENOR_NPS",
      titulo: `${nombreDeSucursal(peor.sucursalId)} tiene el NPS más bajo`,
      detalle: `NPS de ${formatNumero(peor.nps)} con ${textoDeRespuestas(peor.respuestas)} en el periodo.`,
      severidad: "MEDIA",
      accion:
        "Compara sus temas con los de las demás sucursales y copia lo que allá funciona.",
    });
  }

  const mejor = mejorTema(delPeriodo);
  if (mejor) {
    lista.push({
      clave: "MEJOR_TEMA",
      titulo: `${ETIQUETA_TEMA_DE_ENCUESTA[mejor.tema]} es lo mejor calificado`,
      detalle: `NPS de ${formatNumero(mejor.nps)} con ${textoDeRespuestas(mejor.respuestas)} en el periodo.`,
      severidad: "BAJA",
      accion: "Aprovéchalo: pide recomendaciones a quienes lo calificaron alto.",
    });
  }
  return lista;
}
