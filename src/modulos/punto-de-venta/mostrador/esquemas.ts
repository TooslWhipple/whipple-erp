import { z } from "zod";

import {
  datosDeFormulario,
  FORMA_DE_COBRO_VACIA,
  type CamposDeFormaDeCobro,
} from "@/modulos/finanzas";
import { formatCantidad } from "@/nucleo/formato";

import type { CobroDeMostrador } from "../dominio/venta";

/*
 * Formularios del mostrador. El cobro se valida con las reglas de cobranza
 * (`validarCobroDeVenta`, que usa `validarCobro`): aquí solo se lleva el
 * formulario al cobro de la venta.
 */

export interface CobroDeMostradorFormulario extends CamposDeFormaDeCobro {
  /** «Dejar por cobrar»: sin cobro, la venta queda en cuentas por cobrar. */
  porCobrar: boolean;
}

/** La forma de pago vacía de cobranza, sin cliente, cuenta ni monto: el monto es el total de la venta. */
export const COBRO_DE_MOSTRADOR_VACIO: CobroDeMostradorFormulario = {
  ...FORMA_DE_COBRO_VACIA,
  porCobrar: false,
};

/** El cobro de la venta por su total, con los datos de la forma elegida; `undefined` si queda por cobrar. */
export function datosDeCobroDeMostrador(
  valores: CobroDeMostradorFormulario,
  total: number,
): CobroDeMostrador | undefined {
  if (valores.porCobrar) return undefined;
  return { forma: valores.forma, monto: total, datos: datosDeFormulario(valores) };
}

export const esquemaCantidadDeLinea = z
  .number({ error: "Escribe la cantidad." })
  .positive("La cantidad debe ser mayor que cero.");

/** Puntos a canjear: enteros, al menos uno y hasta el saldo del cliente. */
export function esquemaPuntosACanjear(saldo: number) {
  return z
    .number({ error: "Escribe los puntos." })
    .int("Los puntos son enteros.")
    .positive("Canjea al menos un punto.")
    .max(saldo, `El cliente tiene ${formatCantidad(saldo, "punto", "puntos")}.`);
}
