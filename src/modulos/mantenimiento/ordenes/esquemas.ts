import { z } from "zod";

import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaOrden } from "../datos/servicios";
import { CATEGORIAS, TIPOS_ORDEN } from "../dominio/ordenes";
import type { OrdenDeMantenimiento } from "../dominio/tipos";

/** Valor de un selector opcional sin elegir. */
export const SIN_ELEGIR = "";

/** Captura de una orden (alta y edición). */
export const esquemaOrden = z.object({
  centroId: z.string().min(1, "Elige el centro de mantenimiento."),
  activoId: z.string(),
  equipo: z.string().trim().min(1, "Indica el equipo.").max(120, "Hasta 120 caracteres."),
  titulo: z
    .string()
    .trim()
    .min(1, "Escribe el título.")
    .max(120, "Hasta 120 caracteres."),
  descripcion: z.string().trim().max(500, "Hasta 500 caracteres."),
  tipo: z.enum(TIPOS_ORDEN),
  horasObjetivo: z
    .number({ error: "Escribe las horas en número." })
    .positive("Las horas deben ser mayores que cero.")
    .optional(),
  categoria: z.enum(CATEGORIAS),
  proveedorId: z.string(),
  sedeId: z.string(),
  fechaProgramada: z.iso.date("Elige la fecha programada."),
  costoEstimado: z
    .number({ error: "Escribe el costo estimado." })
    .min(0, "El costo no puede ser negativo."),
  motivoSobregiro: z.string().trim().max(300, "Hasta 300 caracteres."),
});

export type OrdenFormulario = z.infer<typeof esquemaOrden>;

/** Lo que otra pantalla puede dejar elegido al abrir el diálogo (Talleres y Activos). */
export type InicialesOrden = Partial<
  Pick<
    OrdenFormulario,
    "centroId" | "activoId" | "equipo" | "horasObjetivo" | "tipo" | "sedeId"
  >
>;

export function formularioDeOrden(
  orden: OrdenDeMantenimiento | undefined,
  iniciales: InicialesOrden,
  hoy: FechaISO,
): OrdenFormulario {
  if (orden) {
    return {
      centroId: orden.centroId,
      activoId: orden.activoId ?? SIN_ELEGIR,
      equipo: orden.equipo,
      titulo: orden.titulo,
      descripcion: orden.descripcion,
      tipo: orden.tipo,
      horasObjetivo: orden.horasObjetivo,
      categoria: orden.categoria,
      proveedorId: orden.proveedorId ?? SIN_ELEGIR,
      sedeId: orden.sedeId ?? SIN_ELEGIR,
      fechaProgramada: orden.fechaProgramada,
      costoEstimado: orden.costoEstimado,
      motivoSobregiro: "",
    };
  }
  return {
    centroId: iniciales.centroId ?? SIN_ELEGIR,
    activoId: iniciales.activoId ?? SIN_ELEGIR,
    equipo: iniciales.equipo ?? "",
    titulo: "",
    descripcion: "",
    tipo: iniciales.tipo ?? "CORRECTIVO",
    horasObjetivo: iniciales.horasObjetivo,
    categoria: "MECANICA",
    proveedorId: SIN_ELEGIR,
    sedeId: iniciales.sedeId ?? SIN_ELEGIR,
    fechaProgramada: hoy,
    costoEstimado: Number.NaN,
    motivoSobregiro: "",
  };
}

export function entradaDeFormulario(valores: OrdenFormulario): EntradaOrden {
  return {
    centroId: valores.centroId,
    activoId: valores.activoId || undefined,
    equipo: valores.equipo,
    titulo: valores.titulo,
    descripcion: valores.descripcion,
    tipo: valores.tipo,
    horasObjetivo: valores.horasObjetivo,
    categoria: valores.categoria,
    proveedorId: valores.proveedorId || undefined,
    sedeId: valores.sedeId || undefined,
    fechaProgramada: valores.fechaProgramada,
    costoEstimado: valores.costoEstimado,
    motivoSobregiro: valores.motivoSobregiro || undefined,
  };
}
