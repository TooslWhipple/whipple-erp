import { z } from "zod";

import { erroresDeMovimientos, TIPOS_POLIZA } from "../dominio/polizas";
import type { CuentaContable, MovimientoPoliza, Poliza } from "../dominio/tipos";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Renglón tal como se captura: los importes pueden estar vacíos. */
const esquemaRenglon = z.object({
  cuentaId: z.string(),
  cargo: z.number().optional(),
  abono: z.number().optional(),
});

/** Movimientos con los importes vacíos como cero. */
export function movimientosCapturados(
  renglones: readonly { cuentaId: string; cargo?: number; abono?: number }[],
): MovimientoPoliza[] {
  return renglones.map((renglon) => ({
    cuentaId: renglon.cuentaId,
    cargo: renglon.cargo ?? 0,
    abono: renglon.abono ?? 0,
  }));
}

/**
 * Captura de una póliza manual. Lo que exige el borrador (cuentas válidas,
 * cargo o abono en cada renglón) sale de `erroresDeMovimientos`; que cuadre lo
 * decide quien aplica.
 */
export function esquemaPoliza(cuentas: readonly CuentaContable[]) {
  return z
    .object({
      tipo: z.enum(TIPOS_POLIZA),
      fecha: z.string().regex(PATRON_FECHA, "Elige la fecha de la póliza."),
      concepto: z
        .string()
        .trim()
        .min(1, "Escribe el concepto de la póliza.")
        .max(160, "Usa un concepto de hasta 160 caracteres."),
      movimientos: z.array(esquemaRenglon),
    })
    .transform((valores) => ({
      tipo: valores.tipo,
      fecha: valores.fecha,
      concepto: valores.concepto,
      movimientos: movimientosCapturados(valores.movimientos),
    }))
    .superRefine((poliza, contexto) => {
      const errores = erroresDeMovimientos(poliza, cuentas);
      if (errores.length > 0) {
        contexto.addIssue({ code: "custom", path: ["movimientos"], message: errores[0] });
      }
    });
}

type EsquemaPoliza = ReturnType<typeof esquemaPoliza>;
export type PolizaFormulario = z.input<EsquemaPoliza>;
export type PolizaValidada = z.output<EsquemaPoliza>;

export const RENGLON_VACIO: PolizaFormulario["movimientos"][number] = {
  cuentaId: "",
  cargo: undefined,
  abono: undefined,
};

export function polizaVacia(fecha: string): PolizaFormulario {
  return {
    tipo: "DIARIO",
    fecha,
    concepto: "",
    movimientos: [RENGLON_VACIO, RENGLON_VACIO],
  };
}

/** Valores del formulario para editar un borrador. */
export function formularioDePoliza(poliza: Poliza): PolizaFormulario {
  return {
    tipo: poliza.tipo,
    fecha: poliza.fecha,
    concepto: poliza.concepto,
    movimientos: poliza.movimientos.map((movimiento) => ({
      cuentaId: movimiento.cuentaId,
      cargo: movimiento.cargo > 0 ? movimiento.cargo : undefined,
      abono: movimiento.abono > 0 ? movimiento.abono : undefined,
    })),
  };
}
