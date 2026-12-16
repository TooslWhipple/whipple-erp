import { z } from "zod";

import type { EntradaActivo } from "../datos/servicios-activos";
import type { FiltroRecall } from "../dominio/activos";
import type { Activo } from "../dominio/tipos";

/** Fecha opcional de un campo de tipo fecha: vacío o `AAAA-MM-DD`. */
const fechaOpcional = z.union([z.literal(""), z.iso.date("Fecha no válida.")]);

/** Alta y edición de un activo; el almacén solo se pide en el alta. */
export const esquemaActivo = z.object({
  serie: z
    .string()
    .trim()
    .min(1, "Escribe el número de serie.")
    .max(40, "Hasta 40 caracteres."),
  tipoClave: z.string().min(1, "Elige el tipo de equipo."),
  componenteClave: z.string(),
  descripcion: z
    .string()
    .trim()
    .min(1, "Escribe la descripción.")
    .max(120, "Hasta 120 caracteres."),
  fechaCompra: z.iso.date("Captura la fecha de compra."),
  fechaFabricacion: fechaOpcional,
  proveedorId: z.string(),
  garantiaHasta: fechaOpcional,
  certificacionHasta: fechaOpcional,
  horasDeUso: z
    .number({ error: "Escribe las horas en número." })
    .min(0, "Las horas no pueden ser negativas.")
    .optional(),
  almacenId: z.string(),
});

export type ActivoFormulario = z.infer<typeof esquemaActivo>;

export function formularioDeActivo(activo: Activo | undefined): ActivoFormulario {
  return {
    serie: activo?.serie ?? "",
    tipoClave: activo?.tipoClave ?? "",
    componenteClave: activo?.componenteClave ?? "",
    descripcion: activo?.descripcion ?? "",
    fechaCompra: activo?.fechaCompra ?? "",
    fechaFabricacion: activo?.fechaFabricacion ?? "",
    proveedorId: activo?.proveedorId ?? "",
    garantiaHasta: activo?.garantiaHasta ?? "",
    certificacionHasta: activo?.certificacionHasta ?? "",
    horasDeUso: activo?.horasDeUso,
    almacenId: "",
  };
}

export function entradaDeActivo(valores: ActivoFormulario): EntradaActivo {
  return {
    serie: valores.serie,
    tipoClave: valores.tipoClave,
    componenteClave: valores.componenteClave || undefined,
    descripcion: valores.descripcion,
    fechaCompra: valores.fechaCompra,
    fechaFabricacion: valores.fechaFabricacion || undefined,
    proveedorId: valores.proveedorId || undefined,
    garantiaHasta: valores.garantiaHasta || undefined,
    certificacionHasta: valores.certificacionHasta || undefined,
    horasDeUso: valores.horasDeUso,
  };
}

/** Filtros y título de un recall. */
export const esquemaRecall = z.object({
  titulo: z.string().trim().max(120, "Hasta 120 caracteres."),
  proveedorId: z.string(),
  compraDesde: fechaOpcional,
  compraHasta: fechaOpcional,
  prefijoSerie: z.string().trim().max(20, "Hasta 20 caracteres."),
});

export type RecallFormulario = z.infer<typeof esquemaRecall>;

export const RECALL_VACIO: RecallFormulario = {
  titulo: "",
  proveedorId: "",
  compraDesde: "",
  compraHasta: "",
  prefijoSerie: "",
};

export function filtroDeRecall(valores: RecallFormulario): FiltroRecall {
  return {
    proveedorId: valores.proveedorId || undefined,
    compraDesde: valores.compraDesde || undefined,
    compraHasta: valores.compraHasta || undefined,
    prefijoSerie: valores.prefijoSerie || undefined,
  };
}
