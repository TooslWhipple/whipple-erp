import { z } from "zod";

import { formatCantidad } from "@/nucleo/formato";

/*
 * Formulario del simulador de compra (paso 2 del sub-plan 19b). Un número
 * vacío se captura como `NaN` y se rechaza con su mensaje. La raza es solo un
 * registro opcional (p24-3): no entra al cálculo.
 */

/** Largo máximo del texto libre de la raza. */
export const LARGO_MAXIMO_DE_RAZA = 60;

/**
 * Un número que cumple `regla`; el vacío (`NaN`) se rechaza con el mismo
 * mensaje. Lo reutilizan también los esquemas del cierre.
 */
export function numero(regla: (valor: number) => boolean, mensaje: string) {
  return z
    .number({ error: mensaje })
    .refine((valor) => Number.isFinite(valor) && regla(valor), { message: mensaje });
}

export const esquemaSimulador = z.object({
  proveedorId: z.string().min(1, "Elige el proveedor de ganado."),
  cabezas: numero(
    (valor) => Number.isInteger(valor) && valor > 0,
    "Las cabezas deben ser un número entero mayor a cero.",
  ),
  pesoOrigen: numero((valor) => valor > 0, "El peso de origen debe ser mayor a cero."),
  precioOfrecido: numero(
    (valor) => valor > 0,
    "El precio ofrecido debe ser mayor a cero.",
  ),
  horasEnRuta: numero((valor) => valor >= 0, "Las horas en ruta deben ser cero o más."),
  raza: z
    .string()
    .trim()
    .max(LARGO_MAXIMO_DE_RAZA, {
      message: `La raza admite hasta ${formatCantidad(LARGO_MAXIMO_DE_RAZA, "letra", "letras")}.`,
    }),
});

export type SimuladorFormulario = z.input<typeof esquemaSimulador>;

/** Valores iniciales: sin proveedor, números vacíos y raza en blanco. */
export const SIMULADOR_VACIO: SimuladorFormulario = {
  proveedorId: "",
  cabezas: Number.NaN,
  pesoOrigen: Number.NaN,
  precioOfrecido: Number.NaN,
  horasEnRuta: Number.NaN,
  raza: "",
};
