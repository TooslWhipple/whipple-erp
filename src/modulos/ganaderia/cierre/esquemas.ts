import { z } from "zod";

import { formatCantidad } from "@/nucleo/formato";

import { numero } from "../simulador/esquemas";

/*
 * Esquemas del cierre de ciclo (paso 4 del sub-plan 19b). Los usan el
 * servicio, que no confía en la pantalla, y los diálogos. Un número vacío se
 * captura como `NaN` y se rechaza con el mismo mensaje.
 */

/** Largo máximo de la nota que resuelve un ID duplicado. */
export const LARGO_MAXIMO_DE_NOTA = 200;

/** Largo máximo del comentario del cierre. */
export const LARGO_MAXIMO_DE_COMENTARIO = 300;

/** Nota obligatoria de hasta 200 caracteres, sin contar los espacios a los lados. */
export const esquemaDeNota = z
  .string()
  .trim()
  .min(1, "Escribe la nota que explica cómo se resolvió el ID duplicado.")
  .max(LARGO_MAXIMO_DE_NOTA, {
    message: `La nota admite hasta ${formatCantidad(LARGO_MAXIMO_DE_NOTA, "carácter", "caracteres")}.`,
  });

export const esquemaDeIdDuplicado = z.object({ nota: esquemaDeNota });

export type IdDuplicadoFormulario = z.input<typeof esquemaDeIdDuplicado>;

/**
 * El cierre de un ciclo de `cabezas` cabezas: las de rastro enteras de 0 a
 * las del ciclo, peso final y precio de venta mayores a cero y un comentario
 * opcional (el servicio lo exige si hay un punto ámbar).
 */
export function esquemaDeCierre(cabezas: number) {
  return z.object({
    cabezasEnRastro: numero(
      (valor) => Number.isInteger(valor) && valor >= 0 && valor <= cabezas,
      `Las cabezas en rastro van de 0 a ${formatCantidad(cabezas, "cabeza", "cabezas")}, en enteros.`,
    ),
    pesoFinal: numero((valor) => valor > 0, "El peso final debe ser mayor a cero."),
    precioVenta: numero(
      (valor) => valor > 0,
      "El precio de venta debe ser mayor a cero.",
    ),
    comentario: z
      .string()
      .trim()
      .max(LARGO_MAXIMO_DE_COMENTARIO, {
        message: `El comentario admite hasta ${formatCantidad(LARGO_MAXIMO_DE_COMENTARIO, "carácter", "caracteres")}.`,
      }),
  });
}

export type CierreFormulario = z.input<ReturnType<typeof esquemaDeCierre>>;
export type CierreValidado = z.output<ReturnType<typeof esquemaDeCierre>>;
