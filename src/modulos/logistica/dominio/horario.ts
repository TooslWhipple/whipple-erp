import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { HoraDelDia } from "./tipos";

/* Horas del día como texto "HH:MM" (decisión 4): sin fecha ni zona horaria. */

const PATRON_HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Último minuto representable del día: 23:59. */
const ULTIMO_MINUTO = 23 * 60 + 59;

const dosDigitos = (n: number) => String(n).padStart(2, "0");

/** Si el texto es una hora "HH:MM" válida (00:00–23:59). */
export function esHoraValida(hora: string): boolean {
  return PATRON_HORA.test(hora);
}

/** Minutos desde la medianoche; lanza `ErrorDeNegocio` si no es "HH:MM" válida. */
export function minutosDe(hora: HoraDelDia): number {
  const coincidencia = PATRON_HORA.exec(hora);
  if (!coincidencia) {
    throw new ErrorDeNegocio(`La hora «${hora}» no es válida: usa el formato HH:MM.`);
  }
  return Number(coincidencia[1]) * 60 + Number(coincidencia[2]);
}

/** Hora del día de unos minutos desde la medianoche, limitada a 00:00–23:59. */
export function horaDe(minutos: number): HoraDelDia {
  const acotados = Math.min(ULTIMO_MINUTO, Math.max(0, Math.round(minutos)));
  return `${dosDigitos(Math.floor(acotados / 60))}:${dosDigitos(acotados % 60)}`;
}

/** La hora más unos minutos (limitada a 23:59). */
export function sumarMinutos(hora: HoraDelDia, minutos: number): HoraDelDia {
  return horaDe(minutosDe(hora) + minutos);
}

/** `hasta` − `desde`, en minutos: negativo si `hasta` es anterior. */
export function diferenciaEnMinutos(desde: HoraDelDia, hasta: HoraDelDia): number {
  return minutosDe(hasta) - minutosDe(desde);
}
