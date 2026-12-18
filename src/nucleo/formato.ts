import { ahora as ahoraReal } from "./fechas";
import type { FechaISO, Moneda, MomentoISO } from "./tipos";

/*
 * Formato de números y fechas en español de México. Las fechas se arman a mano
 * (sin `toLocaleDateString`) para que el servidor y el navegador pinten lo mismo.
 */

const LOCALE = "es-MX";

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

const MESES_LARGOS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const DIAS_SEMANA = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;

const formatosMoneda: Record<Moneda, Intl.NumberFormat> = {
  MXN: new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
  USD: new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "USD",
    currencyDisplay: "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
};

const numero = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

const unDecimal = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Importe con dos decimales: "$1,234.50" (USD: "USD 1,234.50"). */
export function formatMoneda(valor: number, moneda: Moneda = "MXN"): string {
  return formatosMoneda[moneda].format(valor).replace(/ /g, " ");
}

const importe = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Importe sin símbolo, con dos decimales: "1,234.50" (para campos de captura). */
export function formatImporte(valor: number): string {
  return importe.format(valor);
}

/** Importe abreviado: "$1.2 M", "$350.0 mil"; menos de mil va completo sin centavos. */
export function formatMonedaCompacta(valor: number): string {
  const signo = valor < 0 ? "-" : "";
  const absoluto = Math.abs(valor);
  if (absoluto >= 1_000_000) {
    return `${signo}$${unDecimal.format(absoluto / 1_000_000)} M`;
  }
  if (absoluto >= 1_000) {
    return `${signo}$${unDecimal.format(absoluto / 1_000)} mil`;
  }
  return `${signo}$${Math.round(absoluto)}`;
}

/** Número con separador de miles y hasta dos decimales: "1,234.5". */
export function formatNumero(valor: number): string {
  return numero.format(valor);
}

/** Kilos con separador de miles, hasta dos decimales y su unidad: "1,250 kg", "593.5 kg". */
export function formatKilos(valor: number): string {
  return `${formatNumero(valor)} kg`;
}

/**
 * Cantidad con su sustantivo concordado: "1 día", "3 días", "1,250 piezas".
 * El singular solo aplica a exactamente uno; el cero va en plural.
 */
export function formatCantidad(
  cantidad: number,
  singular: string,
  varias: string,
): string {
  return `${formatNumero(cantidad)} ${cantidad === 1 ? singular : varias}`;
}

/** Recibe una fracción: 0.125 -> "12.5%". */
export function formatPorcentaje(fraccion: number, decimales = 1): string {
  const formato = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
  return `${formato.format(fraccion * 100)}%`;
}

function partes(fecha: FechaISO): { anio: number; mes: number; dia: number } {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return { anio, mes, dia };
}

/** Fecha corta: "06 dic 2026". */
export function formatFecha(fecha: FechaISO): string {
  const { anio, mes, dia } = partes(fecha);
  return `${String(dia).padStart(2, "0")} ${MESES_CORTOS[mes - 1]} ${anio}`;
}

/** Fecha larga: "domingo, 6 de diciembre de 2026". */
export function formatFechaLarga(fecha: FechaISO): string {
  const { anio, mes, dia } = partes(fecha);
  const diaSemana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
  return `${DIAS_SEMANA[diaSemana]}, ${dia} de ${MESES_LARGOS[mes - 1]} de ${anio}`;
}

/** Mes y año: "2026-12" -> "dic 2026". */
export function formatMesAnio(mes: string): string {
  const [anio, numeroMes] = mes.split("-").map(Number);
  return `${MESES_CORTOS[numeroMes - 1]} ${anio}`;
}

/** Fecha y hora tal como se registraron: "06 dic 2026 · 15:56". */
export function formatMomento(momento: MomentoISO): string {
  return `${formatFecha(momento.slice(0, 10))} · ${momento.slice(11, 16)}`;
}

/** Tiempo transcurrido: "hace un momento", "hace 14 min", "hace 2 h", "hace 3 d". */
export function haceCuanto(momento: MomentoISO, ahora: MomentoISO = ahoraReal()): string {
  const minutos = Math.floor((Date.parse(ahora) - Date.parse(momento)) / 60_000);
  if (minutos < 1) return "hace un momento";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias < 31) return `hace ${dias} d`;
  return formatFecha(momento.slice(0, 10));
}

/**
 * Texto para comparar en búsquedas: sin acentos, en minúsculas y sin espacios
 * en los extremos ("  Treviño " -> "trevino").
 */
export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
