import { z } from "zod";

import { DENOMINACIONES_MXN, LIMITE_DE_EFECTIVO_POR_OMISION } from "../dominio/caja";
import type { ConteoDeEfectivo } from "../dominio/tipos";

/*
 * Formularios de la caja. Las reglas que dependen del turno (no pasar del
 * efectivo disponible, una sesión por caja) son del dominio y las vuelve a
 * aplicar el servicio.
 */

const montoPositivo = z
  .number({ error: "Escribe el monto." })
  .positive("El monto debe ser mayor que cero.");

export const esquemaApertura = z.object({
  fondoInicial: z
    .number({ error: "Escribe el fondo inicial." })
    .min(0, "El fondo inicial no puede ser negativo."),
  tipoCambio: z
    .number({ error: "Escribe la paridad cambiaria." })
    .positive("La paridad cambiaria debe ser mayor que cero."),
});

export type AperturaFormulario = z.infer<typeof esquemaApertura>;

export const esquemaRetiro = z.object({
  monto: montoPositivo,
  motivo: z.string().trim().min(3, "Escribe el motivo (al menos tres caracteres)."),
});

export type RetiroFormulario = z.infer<typeof esquemaRetiro>;

export const esquemaCorteParcial = z.object({ monto: montoPositivo });

export type CorteParcialFormulario = z.infer<typeof esquemaCorteParcial>;

const piezasContadas = z
  .number({ error: "Escribe las piezas (cero si no hay)." })
  .int("Las piezas son enteras.")
  .min(0, "Las piezas no pueden ser negativas.");

/** Las piezas van en el orden de `DENOMINACIONES_MXN` (una llave con punto, como "0.5", no sirve de campo). */
export const esquemaConteo = z.object({
  piezas: z.array(piezasContadas).length(DENOMINACIONES_MXN.length),
  dolares: z
    .number({ error: "Escribe los dólares (cero si no hay)." })
    .min(0, "Los dólares no pueden ser negativos."),
  notas: z.string().trim().max(200, "Hasta 200 caracteres."),
});

export type ConteoFormulario = z.infer<typeof esquemaConteo>;

/** Conteo en ceros: una entrada por denominación. */
export function conteoVacio(): ConteoFormulario {
  return {
    piezas: DENOMINACIONES_MXN.map(() => 0),
    dolares: 0,
    notas: "",
  };
}

export function conteoDeFormulario(valores: ConteoFormulario): ConteoDeEfectivo {
  return {
    piezas: Object.fromEntries(
      DENOMINACIONES_MXN.map((denominacion, indice) => [
        denominacion.clave,
        valores.piezas[indice] ?? 0,
      ]),
    ),
    dolares: valores.dolares,
  };
}

export const esquemaCaja = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la caja.")
    .max(40, "Hasta 40 caracteres."),
  /** Vacío: sin persona asignada. */
  usuarioId: z.string(),
  limiteDeEfectivo: z
    .number({ error: "Escribe el límite de efectivo." })
    .positive("El límite de efectivo debe ser mayor que cero."),
});

export type CajaFormulario = z.infer<typeof esquemaCaja>;

export const CAJA_VACIA: CajaFormulario = {
  nombre: "",
  usuarioId: "",
  limiteDeEfectivo: LIMITE_DE_EFECTIVO_POR_OMISION,
};

export function datosDeCaja(valores: CajaFormulario): {
  nombre: string;
  usuarioId?: string;
  limiteDeEfectivo: number;
} {
  return {
    nombre: valores.nombre,
    ...(valores.usuarioId ? { usuarioId: valores.usuarioId } : {}),
    limiteDeEfectivo: valores.limiteDeEfectivo,
  };
}
