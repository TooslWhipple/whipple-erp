import { z } from "zod";

import { UNIDADES } from "@/modulos/catalogos";
import type { FechaISO } from "@/nucleo/tipos";

import type { Requisicion } from "../dominio/tipos";
import type { DatosGenerarOrden, DatosRequisicion } from "../datos/servicios";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const campoCantidad = z
  .number({ error: "Escribe la cantidad." })
  .refine((cantidad) => Number.isFinite(cantidad) && cantidad > 0, {
    message: "La cantidad debe ser mayor que cero.",
  });

const esquemaPartida = z.object({
  /** "" es una partida de descripción libre. */
  productoId: z.string(),
  descripcion: z.string().trim().max(200, "Usa una descripción de hasta 200 caracteres."),
  unidad: z.enum(UNIDADES),
  cantidad: campoCantidad,
});

/**
 * Alta o edición de una requisición: al menos una partida, cada una con
 * producto del catálogo o descripción, y la fecha requerida no antes de la
 * fecha de la requisición (`fecha`: hoy en un alta, la suya al editar).
 */
export function esquemaRequisicion(fecha: FechaISO) {
  return z
    .object({
      proyectoId: z.string(),
      fechaRequerida: z
        .string()
        .regex(PATRON_FECHA, "Elige la fecha en que se necesita."),
      notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
      partidas: z.array(esquemaPartida).min(1, "Agrega al menos una partida."),
    })
    .superRefine((valores, contexto) => {
      if (PATRON_FECHA.test(valores.fechaRequerida) && valores.fechaRequerida < fecha) {
        contexto.addIssue({
          code: "custom",
          path: ["fechaRequerida"],
          message: "La fecha requerida no puede ser anterior a la de la requisición.",
        });
      }
      valores.partidas.forEach((partida, i) => {
        if (partida.productoId === "" && partida.descripcion === "") {
          contexto.addIssue({
            code: "custom",
            path: ["partidas", i, "descripcion"],
            message: "Elige un producto o describe lo que pides.",
          });
        }
      });
    });
}

type EsquemaRequisicion = ReturnType<typeof esquemaRequisicion>;
export type RequisicionFormulario = z.input<EsquemaRequisicion>;
export type RequisicionValidada = z.output<EsquemaRequisicion>;
export type PartidaFormulario = RequisicionFormulario["partidas"][number];

export const PARTIDA_VACIA: PartidaFormulario = {
  productoId: "",
  descripcion: "",
  unidad: "PZA",
  cantidad: Number.NaN,
};

export function requisicionVacia(fechaRequerida: FechaISO): RequisicionFormulario {
  return { proyectoId: "", fechaRequerida, notas: "", partidas: [PARTIDA_VACIA] };
}

export function formularioDeRequisicion(requisicion: Requisicion): RequisicionFormulario {
  return {
    proyectoId: requisicion.proyectoId ?? "",
    fechaRequerida: requisicion.fechaRequerida,
    notas: requisicion.notas ?? "",
    partidas: requisicion.partidas.map((partida) => ({
      productoId: partida.productoId ?? "",
      descripcion: partida.productoId ? "" : partida.descripcion,
      unidad: partida.unidad,
      cantidad: partida.cantidad,
    })),
  };
}

export function datosDeRequisicion(valores: RequisicionValidada): DatosRequisicion {
  return {
    proyectoId: valores.proyectoId === "" ? undefined : valores.proyectoId,
    fechaRequerida: valores.fechaRequerida,
    notas: valores.notas === "" ? undefined : valores.notas,
    partidas: valores.partidas.map((partida) => ({
      ...(partida.productoId === "" ? {} : { productoId: partida.productoId }),
      descripcion: partida.descripcion,
      unidad: partida.unidad,
      cantidad: partida.cantidad,
    })),
  };
}

/** Orden desde una requisición: proveedor, almacén de entrega y costo de cada partida. */
export function esquemaGenerarOrden(hoy: FechaISO) {
  return z
    .object({
      proveedorId: z.string().min(1, "Elige el proveedor."),
      almacenId: z.string().min(1, "Elige el almacén de entrega."),
      fechaEntrega: z.string(),
      notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
      costos: z.array(
        z
          .number({ error: "Escribe el costo unitario." })
          .min(0, "El costo no puede ser negativo."),
      ),
    })
    .superRefine((valores, contexto) => {
      if (valores.fechaEntrega !== "" && !PATRON_FECHA.test(valores.fechaEntrega)) {
        contexto.addIssue({
          code: "custom",
          path: ["fechaEntrega"],
          message: "Elige una fecha válida o déjala vacía.",
        });
      } else if (valores.fechaEntrega !== "" && valores.fechaEntrega < hoy) {
        contexto.addIssue({
          code: "custom",
          path: ["fechaEntrega"],
          message: "La fecha de entrega no puede ser anterior a hoy.",
        });
      }
    });
}

type EsquemaGenerarOrden = ReturnType<typeof esquemaGenerarOrden>;
export type GenerarOrdenFormulario = z.input<EsquemaGenerarOrden>;
export type GenerarOrdenValidado = z.output<EsquemaGenerarOrden>;

export function datosDeGenerarOrden(valores: GenerarOrdenValidado): DatosGenerarOrden {
  return {
    proveedorId: valores.proveedorId,
    almacenId: valores.almacenId,
    fechaEntrega: valores.fechaEntrega === "" ? undefined : valores.fechaEntrega,
    notas: valores.notas === "" ? undefined : valores.notas,
    costos: valores.costos,
  };
}
