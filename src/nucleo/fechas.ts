import type { FechaISO, MomentoISO } from "./tipos";

/*
 * Las fechas de calendario se calculan sobre cadenas "AAAA-MM-DD" leídas como
 * UTC, así el resultado no depende de la zona horaria del equipo. Solo `hoy` y
 * `ahora` leen el reloj real.
 */

const MS_DIA = 86_400_000;

function dosDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

function aUtc(fecha: FechaISO): number {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return Date.UTC(anio, mes - 1, dia);
}

function deUtc(ms: number): FechaISO {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${dosDigitos(d.getUTCMonth() + 1)}-${dosDigitos(d.getUTCDate())}`;
}

/** Fecha del calendario local (año, mes y día de `new Date()` en hora local). */
export function hoy(): FechaISO {
  const d = new Date();
  return `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`;
}

/** Instante actual en ISO 8601 con el desfase local: "2026-12-06T15:56:00-06:00". */
export function ahora(): MomentoISO {
  const d = new Date();
  const desfase = -d.getTimezoneOffset();
  const signo = desfase >= 0 ? "+" : "-";
  const absoluto = Math.abs(desfase);
  return (
    `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}` +
    `T${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}:${dosDigitos(d.getSeconds())}` +
    `${signo}${dosDigitos(Math.floor(absoluto / 60))}:${dosDigitos(absoluto % 60)}`
  );
}

/** Suma `dias` días naturales (admite negativos). */
export function sumarDias(fecha: FechaISO, dias: number): FechaISO {
  return deUtc(aUtc(fecha) + dias * MS_DIA);
}

/** Suma `meses` conservando el día; se recorta al último día del mes destino. */
export function sumarMeses(fecha: FechaISO, meses: number): FechaISO {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const indice = anio * 12 + (mes - 1) + meses;
  const anioDestino = Math.floor(indice / 12);
  const mesDestino = indice - anioDestino * 12;
  const ultimoDia = new Date(Date.UTC(anioDestino, mesDestino + 1, 0)).getUTCDate();
  return deUtc(Date.UTC(anioDestino, mesDestino, Math.min(dia, ultimoDia)));
}

function esFinDeSemana(fecha: FechaISO): boolean {
  const dia = new Date(aUtc(fecha)).getUTCDay();
  return dia === 0 || dia === 6;
}

/** Suma `dias` días hábiles (lunes a viernes); admite negativos. */
export function sumarDiasHabiles(fecha: FechaISO, dias: number): FechaISO {
  const paso = dias >= 0 ? 1 : -1;
  let restantes = Math.abs(dias);
  let actual = fecha;
  while (restantes > 0) {
    actual = sumarDias(actual, paso);
    if (!esFinDeSemana(actual)) {
      restantes -= 1;
    }
  }
  return actual;
}

/** El lunes de la semana de esa fecha (la propia fecha si ya es lunes). */
export function lunesDeSemana(fecha: FechaISO): FechaISO {
  const dia = new Date(aUtc(fecha)).getUTCDay();
  return sumarDias(fecha, -((dia + 6) % 7));
}

/** Días naturales de `desde` a `hasta`: negativo si `hasta` es anterior. */
export function diasEntre(desde: FechaISO, hasta: FechaISO): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / MS_DIA);
}

/** La más temprana de dos fechas (las ISO se comparan como texto). */
export function menorFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

/** Mes de la fecha: "AAAA-MM". */
export function mesDe(fecha: FechaISO): string {
  return fecha.slice(0, 7);
}

/** Año de la fecha, como número. */
export function anioDe(fecha: FechaISO): number {
  return Number(fecha.slice(0, 4));
}

/** Primer día del mes de la fecha. */
export function inicioDeMes(fecha: FechaISO): FechaISO {
  return `${mesDe(fecha)}-01`;
}

/** Último día del mes de la fecha. */
export function finDeMes(fecha: FechaISO): FechaISO {
  const [anio, mes] = fecha.split("-").map(Number);
  return deUtc(Date.UTC(anio, mes, 0));
}

/** Los meses ("AAAA-MM") que toca el periodo de `desde` a `hasta`, en orden. */
export function mesesDelPeriodo(desde: FechaISO, hasta: FechaISO): string[] {
  const meses: string[] = [];
  for (let mes = inicioDeMes(desde); mes <= hasta; mes = sumarMeses(mes, 1)) {
    meses.push(mesDe(mes));
  }
  return meses;
}
