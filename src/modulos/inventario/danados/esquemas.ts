import { z } from "zod";

import { formatNumero } from "@/nucleo/formato";

import type { EdicionDano, EntradaDano } from "../datos/servicios-danos";
import { DISPOSICIONES_DANO, TIPOS_DANO, exigeProveedor } from "../dominio/danos";
import type { DanoDeMercancia } from "../dominio/tipos";

/*
 * Formularios de Mercancía dañada: el registro de un daño y su evaluación o
 * edición. Los selectores vacíos son `""` y salen como `undefined`.
 */

const campoPiezas = z
  .number({ error: "Escribe las piezas." })
  .refine((piezas) => Number.isInteger(piezas) && piezas > 0, {
    message: "Las piezas deben ser un número entero mayor que cero.",
  });

const campoDescripcion = z
  .string()
  .trim()
  .min(1, "Describe el daño.")
  .max(300, "Hasta 300 caracteres.");

/**
 * Registro de un daño: producto, almacén, piezas, tipo, descripción y
 * proveedor opcional. Las piezas no pasan de lo `disponible` (si se conoce:
 * lo calcula la pantalla con el producto y el almacén elegidos).
 */
export function esquemaRegistroDano(disponible?: number) {
  return z
    .object({
      productoId: z.string().min(1, "Elige el producto."),
      almacenId: z.string().min(1, "Elige el almacén."),
      cantidad: campoPiezas,
      tipoDano: z.enum(TIPOS_DANO),
      descripcion: campoDescripcion,
      proveedorId: z.string(),
    })
    .superRefine((valores, contexto) => {
      if (disponible !== undefined && valores.cantidad > disponible) {
        contexto.addIssue({
          code: "custom",
          path: ["cantidad"],
          message:
            disponible > 0
              ? `Solo hay ${formatNumero(disponible)} en el almacén.`
              : "No hay existencia de este producto en el almacén.",
        });
      }
    });
}

export type RegistroDanoFormulario = z.infer<ReturnType<typeof esquemaRegistroDano>>;

export const REGISTRO_INICIAL: RegistroDanoFormulario = {
  productoId: "",
  almacenId: "",
  cantidad: Number.NaN,
  tipoDano: "ROTO",
  descripcion: "",
  proveedorId: "",
};

export function entradaDeRegistro(valores: RegistroDanoFormulario): EntradaDano {
  return {
    productoId: valores.productoId,
    almacenId: valores.almacenId,
    cantidad: valores.cantidad,
    tipoDano: valores.tipoDano,
    descripcion: valores.descripcion,
    proveedorId: valores.proveedorId || undefined,
  };
}

/** Evaluación o edición de un daño abierto: la disposición con proveedor lo exige. */
export const esquemaEvaluacionDano = z
  .object({
    disposicion: z.enum(DISPOSICIONES_DANO),
    proveedorId: z.string(),
    costoReparacion: z.number().optional(),
    cantidad: campoPiezas,
    descripcion: campoDescripcion,
  })
  .superRefine((valores, contexto) => {
    if (exigeProveedor(valores.disposicion) && !valores.proveedorId) {
      contexto.addIssue({
        code: "custom",
        path: ["proveedorId"],
        message: "Esta disposición necesita el proveedor.",
      });
    }
    if (
      valores.costoReparacion !== undefined &&
      (!Number.isFinite(valores.costoReparacion) || valores.costoReparacion < 0)
    ) {
      contexto.addIssue({
        code: "custom",
        path: ["costoReparacion"],
        message: "El costo de reparación no puede ser negativo.",
      });
    }
  });

export type EvaluacionDanoFormulario = z.infer<typeof esquemaEvaluacionDano>;

export function formularioDeEvaluacion(dano: DanoDeMercancia): EvaluacionDanoFormulario {
  return {
    disposicion: dano.disposicion,
    proveedorId: dano.proveedorId ?? "",
    costoReparacion: dano.costoReparacion,
    cantidad: dano.cantidad,
    descripcion: dano.descripcion,
  };
}

/** El costo de reparación solo se guarda en una reparación con proveedor, que es donde cobra. */
export function edicionDeFormulario(valores: EvaluacionDanoFormulario): EdicionDano {
  return {
    disposicion: valores.disposicion,
    proveedorId: valores.proveedorId || undefined,
    costoReparacion:
      valores.disposicion === "REPARACION_PROVEEDOR"
        ? valores.costoReparacion
        : undefined,
    cantidad: valores.cantidad,
    descripcion: valores.descripcion,
  };
}
