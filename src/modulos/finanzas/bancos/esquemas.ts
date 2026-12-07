import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import { campoFecha } from "../comun/esquemas";
import type { CuentaBancaria, TipoMovimiento } from "../dominio/tipos";
import type { EntradaMovimiento } from "../datos/servicios";

/** Alta o edición de una cuenta bancaria. */
export const esquemaCuentaBancaria = z.object({
  banco: z
    .string()
    .trim()
    .min(1, "Escribe el banco.")
    .max(40, "Usa un nombre de banco de hasta 40 caracteres."),
  alias: z
    .string()
    .trim()
    .min(1, "Escribe un nombre para reconocer la cuenta.")
    .max(40, "Usa un alias de hasta 40 caracteres."),
  terminacion: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Escribe los últimos 4 dígitos de la cuenta."),
  moneda: z.enum(["MXN", "USD"]),
  saldoInicial: z.number({ error: "Escribe el saldo inicial; puede ser 0." }),
  fechaSaldoInicial: campoFecha("Elige la fecha del saldo inicial."),
  activa: z.boolean(),
});

export type CuentaBancariaFormulario = z.input<typeof esquemaCuentaBancaria>;

export function cuentaBancariaVacia(hoy: FechaISO): CuentaBancariaFormulario {
  return {
    banco: "",
    alias: "",
    terminacion: "",
    moneda: "MXN",
    saldoInicial: 0,
    fechaSaldoInicial: hoy,
    activa: true,
  };
}

export function formularioDeCuentaBancaria(
  cuenta: CuentaBancaria,
): CuentaBancariaFormulario {
  return {
    banco: cuenta.banco,
    alias: cuenta.alias,
    terminacion: cuenta.terminacion,
    moneda: cuenta.moneda,
    saldoInicial: cuenta.saldoInicial,
    fechaSaldoInicial: cuenta.fechaSaldoInicial,
    activa: cuenta.activa,
  };
}

/** Lo validado ya es lo que recibe `guardarCuentaBancaria`. */
export type CuentaBancariaValidada = z.output<typeof esquemaCuentaBancaria>;

/** Movimiento manual: la fecha queda después del saldo inicial y no es futura. */
export function esquemaMovimiento(opciones: {
  hoy: FechaISO;
  fechaSaldoInicial: FechaISO;
}) {
  return z.object({
    tipo: z.enum(["INGRESO", "EGRESO"]),
    fecha: campoFecha("Elige la fecha.")
      .refine((fecha) => fecha <= opciones.hoy, "La fecha no puede ser futura.")
      .refine(
        (fecha) => fecha > opciones.fechaSaldoInicial,
        "La fecha debe ser posterior a la del saldo inicial de la cuenta.",
      ),
    concepto: z
      .string()
      .trim()
      .min(1, "Escribe el concepto (comisión, intereses, traspaso…).")
      .max(120, "Usa un concepto de hasta 120 caracteres."),
    monto: z
      .number({ error: "Escribe el monto." })
      .min(0.01, "El monto debe ser mayor que cero."),
  });
}

export type MovimientoFormulario = z.input<ReturnType<typeof esquemaMovimiento>>;

export function movimientoVacio(
  hoy: FechaISO,
  tipo: TipoMovimiento = "EGRESO",
): MovimientoFormulario {
  return { tipo, fecha: hoy, concepto: "", monto: Number.NaN };
}

export function entradaDeMovimiento(
  cuentaBancariaId: string,
  valores: MovimientoFormulario,
): EntradaMovimiento {
  return { cuentaBancariaId, ...valores };
}
