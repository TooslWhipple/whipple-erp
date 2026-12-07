import { z } from "zod";

import { TASA_IVA } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import {
  camposCuenta,
  campoFechaOpcional,
  cambiosDeValores,
  edicionPermitida,
  entradaDeValores,
  opcional,
  validarFechasCuenta,
  valoresCuentaVacia,
  valoresDeCuenta,
} from "../comun/esquemas";
import {
  RESULTADOS_SEGUIMIENTO,
  TIPOS_SEGUIMIENTO,
  folioDisponible,
} from "../dominio/cuentas";
import type { CuentaPorCobrar, EntradaCuenta } from "../dominio/tipos";
import type { CambiosCuentaPorCobrar, EntradaSeguimiento } from "../datos/servicios";

/**
 * Alta o edición de una cuenta por cobrar. El folio no se repite entre las
 * cuentas vigentes de la sucursal (`existentes` ya viene acotado), sin contar
 * la propia al editar.
 */
export function esquemaCuentaPorCobrar(
  existentes: readonly { id: string; folio: string; cancelada?: boolean }[],
  idPropio?: string,
) {
  return z
    .object({ ...camposCuenta, clienteId: z.string().min(1, "Elige el cliente.") })
    .superRefine((valores, contexto) => {
      validarFechasCuenta(valores, contexto);
      if (!folioDisponible(valores.folio, existentes, { excluirId: idPropio })) {
        contexto.addIssue({
          code: "custom",
          path: ["folio"],
          message: "Ya hay una cuenta por cobrar con ese folio en esta sucursal.",
        });
      }
    });
}

type EsquemaCuenta = ReturnType<typeof esquemaCuentaPorCobrar>;
export type CuentaPorCobrarFormulario = z.input<EsquemaCuenta>;
export type CuentaPorCobrarValidada = z.output<EsquemaCuenta>;

export function cuentaPorCobrarVacia(hoy: FechaISO): CuentaPorCobrarFormulario {
  return { ...valoresCuentaVacia(hoy, String(TASA_IVA)), clienteId: "" };
}

export function formularioDeCuentaPorCobrar(
  cuenta: CuentaPorCobrar,
): CuentaPorCobrarFormulario {
  return { ...valoresDeCuenta(cuenta), clienteId: cuenta.clienteId };
}

export function entradaDeCuentaPorCobrar(
  valores: CuentaPorCobrarValidada,
): EntradaCuenta & { clienteId: string } {
  return { ...entradaDeValores(valores), clienteId: valores.clienteId };
}

export function cambiosDeCuentaPorCobrar(
  valores: CuentaPorCobrarValidada,
  cuenta: CuentaPorCobrar,
): CambiosCuentaPorCobrar {
  const cambios = cambiosDeValores(valores, cuenta);
  return edicionPermitida(cuenta).datosFiscales
    ? { ...cambios, clienteId: valores.clienteId }
    : cambios;
}

/* ------------------------------------------------------------------ seguimiento */

/** Seguimiento de cobranza: la próxima fecha, si se pone, no es anterior a hoy. */
export function esquemaSeguimiento(hoy: FechaISO) {
  return z.object({
    tipo: z.enum(TIPOS_SEGUIMIENTO),
    resultado: z.enum(RESULTADOS_SEGUIMIENTO),
    descripcion: z
      .string()
      .trim()
      .min(1, "Escribe qué se habló o qué se acordó.")
      .max(500, "Usa hasta 500 caracteres."),
    proximaFecha: campoFechaOpcional.refine(
      (fecha) => fecha === "" || fecha >= hoy,
      "La próxima fecha no puede ser anterior a hoy.",
    ),
  });
}

export type SeguimientoFormulario = z.input<ReturnType<typeof esquemaSeguimiento>>;

export const SEGUIMIENTO_VACIO: SeguimientoFormulario = {
  tipo: "LLAMADA",
  resultado: "CONTACTADO",
  descripcion: "",
  proximaFecha: "",
};

export function entradaDeSeguimiento(
  cuentaId: string,
  valores: SeguimientoFormulario,
): EntradaSeguimiento {
  return {
    cuentaId,
    tipo: valores.tipo,
    resultado: valores.resultado,
    descripcion: valores.descripcion,
    proximaFecha: opcional(valores.proximaFecha),
  };
}
