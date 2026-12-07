/**
 * Lógica pura del campo de importe: qué texto se muestra y se edita, y cómo se
 * interpreta lo capturado.
 */

import { formatImporte } from "@/nucleo/formato";

/** Interpreta lo capturado: acepta separador de miles y hasta dos decimales. */
export function interpretarImporte(texto: string): number | undefined {
  const limpio = texto.replace(/[,\s$]/g, "");
  if (limpio === "" || !/^-?\d*(\.\d{0,2})?$/.test(limpio)) {
    return undefined;
  }
  const valor = Number(limpio);
  return Number.isFinite(valor) ? valor : undefined;
}

/**
 * Texto del campo para un valor: con separador de miles y dos decimales, o
 * vacío si no hay valor.
 *
 * Es el mismo texto fuera y dentro del foco. Si al enfocar el campo cambiara
 * («1,000.00» → «1000»), React reescribiría el valor del DOM y el navegador
 * descartaría la selección que ya hubiera (tabulador, pegar sobre todo el
 * contenido, autocompletar): lo insertado iría al final y se concatenaría.
 * `interpretarImporte` acepta las comas, así que se edita sobre esta cadena.
 */
export function textoImporte(valor: number | undefined): string {
  return valor === undefined ? "" : formatImporte(valor);
}

/**
 * Texto con el que arranca la edición al enfocar. Es, por construcción, el
 * mismo que se muestra sin foco: el componente lo usa en `onFocus` y el valor
 * en foco no cambia al entrar.
 */
export function textoAlEnfocar(valor: number | undefined): string {
  return textoImporte(valor);
}
