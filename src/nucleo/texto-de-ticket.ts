/*
 * Texto de ticket para impresora térmica: lo comparten el ticket de cobro de
 * finanzas y el ticket de venta del punto de venta (decisión 17 del sub-plan
 * 14). Puro y sin dependencias.
 */

/** Columnas de una impresora térmica de 58 mm. */
export const ANCHO_TICKET = 32;

/** Centra el texto en el ancho (lo que no cabe se recorta); el margen va a la izquierda. */
export function centrarTexto(texto: string, ancho: number): string {
  const recortado = texto.slice(0, ancho);
  const margen = Math.floor((ancho - recortado.length) / 2);
  return `${" ".repeat(margen)}${recortado}`;
}

/** Etiqueta a la izquierda e importe completo a la derecha; si no cabe, el importe baja. */
export function renglonDeTicket(
  etiqueta: string,
  valor: string,
  ancho: number,
): string[] {
  const espacio = ancho - valor.length - 1;
  if (espacio < 1 || etiqueta.length > espacio) {
    return [...partirTexto(etiqueta, ancho), valor.padStart(ancho)];
  }
  return [`${etiqueta}${" ".repeat(ancho - etiqueta.length - valor.length)}${valor}`];
}

/** Parte un texto en líneas del ancho, por palabras; una palabra más larga se corta. */
export function partirTexto(texto: string, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    let resto = palabra;
    while (resto.length > ancho) {
      if (actual) {
        lineas.push(actual);
        actual = "";
      }
      lineas.push(resto.slice(0, ancho));
      resto = resto.slice(ancho);
    }
    if (!actual) {
      actual = resto;
    } else if (actual.length + 1 + resto.length <= ancho) {
      actual = `${actual} ${resto}`;
    } else {
      lineas.push(actual);
      actual = resto;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}
