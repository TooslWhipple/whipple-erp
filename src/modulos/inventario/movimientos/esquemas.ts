import { z } from "zod";

import { formatNumero } from "@/nucleo/formato";

import type {
  AjusteInventario,
  EntradaInventario,
  SalidaInventario,
  TraspasoInventario,
} from "../datos/servicios";

/** Lo que se captura en el diálogo de movimiento: entrada, salida o ajuste. */
export type TipoCaptura = "ENTRADA" | "SALIDA" | "AJUSTE";

const campoCantidad = z
  .number({ error: "Escribe la cantidad." })
  .refine((cantidad) => Number.isFinite(cantidad) && cantidad > 0, {
    message: "La cantidad debe ser mayor que cero.",
  });

function mensajeDisponible(disponible: number): string {
  return disponible > 0
    ? `Solo hay ${formatNumero(disponible)} disponibles en el almacén.`
    : "No hay existencia de este producto en el almacén.";
}

/**
 * Entrada, salida o ajuste. La entrada exige costo y referencia; el ajuste,
 * motivo; la salida y el ajuste de disminución no pasan de lo `disponible` (si
 * se conoce: lo calcula la pantalla con el producto y el almacén elegidos).
 */
export function esquemaMovimiento(disponible?: number) {
  return z
    .object({
      tipo: z.enum(["ENTRADA", "SALIDA", "AJUSTE"]),
      sentido: z.enum(["AUMENTO", "DISMINUCION"]),
      almacenId: z.string().min(1, "Elige el almacén."),
      productoId: z.string().min(1, "Elige el producto."),
      cantidad: campoCantidad,
      costoUnitario: z.number().optional(),
      referencia: z.string().trim().max(40, "Usa una referencia de hasta 40 caracteres."),
      proyectoId: z.string(),
      motivo: z.string().trim().max(200, "Usa un motivo de hasta 200 caracteres."),
    })
    .superRefine((valores, contexto) => {
      if (valores.tipo === "ENTRADA") {
        if (
          valores.costoUnitario === undefined ||
          !Number.isFinite(valores.costoUnitario)
        ) {
          contexto.addIssue({
            code: "custom",
            path: ["costoUnitario"],
            message: "Escribe el costo unitario.",
          });
        } else if (valores.costoUnitario < 0) {
          contexto.addIssue({
            code: "custom",
            path: ["costoUnitario"],
            message: "El costo unitario no puede ser negativo.",
          });
        }
        if (valores.referencia === "") {
          contexto.addIssue({
            code: "custom",
            path: ["referencia"],
            message: "Escribe la referencia: factura, remisión o vale.",
          });
        }
      }
      if (valores.tipo === "AJUSTE" && valores.motivo === "") {
        contexto.addIssue({
          code: "custom",
          path: ["motivo"],
          message: "Escribe el motivo del ajuste.",
        });
      }
      const resta =
        valores.tipo === "SALIDA" ||
        (valores.tipo === "AJUSTE" && valores.sentido === "DISMINUCION");
      if (resta && disponible !== undefined && valores.cantidad > disponible) {
        contexto.addIssue({
          code: "custom",
          path: ["cantidad"],
          message: mensajeDisponible(disponible),
        });
      }
    });
}

type EsquemaMovimiento = ReturnType<typeof esquemaMovimiento>;
export type MovimientoFormulario = z.input<EsquemaMovimiento>;
export type MovimientoValidado = z.output<EsquemaMovimiento>;

export function movimientoVacio(tipo: TipoCaptura, almacenId = ""): MovimientoFormulario {
  return {
    tipo,
    sentido: "AUMENTO",
    almacenId,
    productoId: "",
    cantidad: Number.NaN,
    costoUnitario: undefined,
    referencia: "",
    proyectoId: "",
    motivo: "",
  };
}

/** La llamada al servicio que corresponde al tipo capturado. */
export type CapturaMovimiento =
  | { tipo: "ENTRADA"; datos: EntradaInventario }
  | { tipo: "SALIDA"; datos: SalidaInventario }
  | { tipo: "AJUSTE"; datos: AjusteInventario };

export function capturaDeMovimiento(valores: MovimientoValidado): CapturaMovimiento {
  const base = {
    productoId: valores.productoId,
    almacenId: valores.almacenId,
    cantidad: valores.cantidad,
  };
  const referencia = valores.referencia === "" ? undefined : valores.referencia;
  if (valores.tipo === "ENTRADA") {
    return {
      tipo: "ENTRADA",
      datos: {
        ...base,
        costoUnitario: valores.costoUnitario ?? 0,
        origen: "MANUAL",
        referencia: valores.referencia,
      },
    };
  }
  if (valores.tipo === "SALIDA") {
    return {
      tipo: "SALIDA",
      datos: {
        ...base,
        referencia,
        proyectoId: valores.proyectoId === "" ? undefined : valores.proyectoId,
        motivo: valores.motivo === "" ? undefined : valores.motivo,
      },
    };
  }
  return {
    tipo: "AJUSTE",
    datos: { ...base, sentido: valores.sentido, motivo: valores.motivo, referencia },
  };
}

/** Traspaso entre dos almacenes distintos; la cantidad no pasa de lo disponible en el origen. */
export function esquemaTraspaso(disponible?: number) {
  return z
    .object({
      productoId: z.string().min(1, "Elige el producto."),
      almacenOrigenId: z.string().min(1, "Elige el almacén de origen."),
      almacenDestinoId: z.string().min(1, "Elige el almacén de destino."),
      cantidad: campoCantidad,
      referencia: z.string().trim().max(40, "Usa una referencia de hasta 40 caracteres."),
    })
    .superRefine((valores, contexto) => {
      if (
        valores.almacenDestinoId !== "" &&
        valores.almacenDestinoId === valores.almacenOrigenId
      ) {
        contexto.addIssue({
          code: "custom",
          path: ["almacenDestinoId"],
          message: "Elige un almacén de destino distinto al de origen.",
        });
      }
      if (disponible !== undefined && valores.cantidad > disponible) {
        contexto.addIssue({
          code: "custom",
          path: ["cantidad"],
          message: mensajeDisponible(disponible),
        });
      }
    });
}

type EsquemaTraspaso = ReturnType<typeof esquemaTraspaso>;
export type TraspasoFormulario = z.input<EsquemaTraspaso>;
export type TraspasoValidado = z.output<EsquemaTraspaso>;

export const TRASPASO_VACIO: TraspasoFormulario = {
  productoId: "",
  almacenOrigenId: "",
  almacenDestinoId: "",
  cantidad: Number.NaN,
  referencia: "",
};

export function datosDeTraspaso(valores: TraspasoValidado): TraspasoInventario {
  return {
    productoId: valores.productoId,
    almacenOrigenId: valores.almacenOrigenId,
    almacenDestinoId: valores.almacenDestinoId,
    cantidad: valores.cantidad,
    referencia: valores.referencia === "" ? undefined : valores.referencia,
  };
}
