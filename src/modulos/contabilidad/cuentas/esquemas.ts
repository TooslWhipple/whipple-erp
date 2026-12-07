import { z } from "zod";

import {
  MARCAS_INDICADOR,
  NATURALEZAS,
  NATURALEZA_DE_TIPO,
  RUBROS,
  RUBROS_DE_TIPO,
  TIPOS_CUENTA,
  erroresDeCuentaPorCampo,
  type CuentaPropuesta,
} from "../dominio/cuentas";
import type { CuentaContable, Poliza } from "../dominio/tipos";

/**
 * Alta o edición de una cuenta del catálogo. Las reglas son las del dominio
 * (`erroresDeCuentaPorCampo`), cada una pintada bajo su campo. `polizas` son
 * las de todas las sucursales.
 */
export function esquemaCuenta(
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
  cuenta?: CuentaContable,
) {
  return z
    .object({
      codigo: z.string().trim(),
      nombre: z.string().trim().max(120, "Usa un nombre de hasta 120 caracteres."),
      tipo: z.enum(TIPOS_CUENTA),
      naturaleza: z.enum(NATURALEZAS),
      rubro: z.enum(RUBROS),
      padreId: z.string().nullable(),
      marca: z.enum(MARCAS_INDICADOR).nullable(),
    })
    .transform((valores): CuentaPropuesta => ({
      id: cuenta?.id,
      codigo: valores.codigo,
      nombre: valores.nombre,
      tipo: valores.tipo,
      naturaleza: valores.naturaleza,
      rubro: valores.rubro,
      padreId: valores.padreId ?? undefined,
      marca: valores.marca ?? undefined,
      activa: cuenta?.activa ?? true,
    }))
    .superRefine((propuesta, contexto) => {
      for (const error of erroresDeCuentaPorCampo(propuesta, cuentas, polizas)) {
        contexto.addIssue({
          code: "custom",
          path: [error.campo],
          message: error.mensaje,
        });
      }
    });
}

type EsquemaCuenta = ReturnType<typeof esquemaCuenta>;
export type CuentaFormulario = z.input<EsquemaCuenta>;
export type CuentaValidada = z.output<EsquemaCuenta>;

export const CUENTA_VACIA: CuentaFormulario = {
  codigo: "",
  nombre: "",
  tipo: "ACTIVO",
  naturaleza: NATURALEZA_DE_TIPO.ACTIVO,
  rubro: RUBROS_DE_TIPO.ACTIVO[0],
  padreId: null,
  marca: null,
};

/** Valores del formulario para editar una cuenta existente. */
export function formularioDeCuenta(cuenta: CuentaContable): CuentaFormulario {
  return {
    codigo: cuenta.codigo,
    nombre: cuenta.nombre,
    tipo: cuenta.tipo,
    naturaleza: cuenta.naturaleza,
    rubro: cuenta.rubro,
    padreId: cuenta.padreId ?? null,
    marca: cuenta.marca ?? null,
  };
}
