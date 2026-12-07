import { z } from "zod";

import { UNIDADES } from "@/modulos/catalogos";
import { formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { DatosOrden, EntradaRecepcion, FacturaProveedor } from "../datos/servicios";
import type { OrdenCompra, PendientePartida } from "../dominio/tipos";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const campoCantidad = z
  .number({ error: "Escribe la cantidad." })
  .refine((cantidad) => Number.isFinite(cantidad) && cantidad > 0, {
    message: "La cantidad debe ser mayor que cero.",
  });

/* ------------------------------------------------------------------ orden directa */

/** Orden directa: proveedor, almacén, proyecto opcional y partidas con costo. */
export function esquemaOrden(hoy: FechaISO) {
  return z
    .object({
      proveedorId: z.string().min(1, "Elige el proveedor."),
      almacenId: z.string().min(1, "Elige el almacén de entrega."),
      proyectoId: z.string(),
      fechaEntrega: z.string(),
      notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
      partidas: z
        .array(
          z.object({
            productoId: z.string(),
            descripcion: z
              .string()
              .trim()
              .max(200, "Usa una descripción de hasta 200 caracteres."),
            unidad: z.enum(UNIDADES),
            cantidad: campoCantidad,
            costoUnitario: z
              .number({ error: "Escribe el costo unitario." })
              .min(0, "El costo no puede ser negativo."),
          }),
        )
        .min(1, "Agrega al menos una partida."),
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
      valores.partidas.forEach((partida, i) => {
        if (partida.productoId === "" && partida.descripcion === "") {
          contexto.addIssue({
            code: "custom",
            path: ["partidas", i, "descripcion"],
            message: "Elige un producto o describe lo que compras.",
          });
        }
      });
    });
}

type EsquemaOrden = ReturnType<typeof esquemaOrden>;
export type OrdenFormulario = z.input<EsquemaOrden>;
export type OrdenValidada = z.output<EsquemaOrden>;
export type PartidaOrdenFormulario = OrdenFormulario["partidas"][number];

export const PARTIDA_ORDEN_VACIA: PartidaOrdenFormulario = {
  productoId: "",
  descripcion: "",
  unidad: "PZA",
  cantidad: Number.NaN,
  costoUnitario: Number.NaN,
};

export function ordenVacia(almacenId = ""): OrdenFormulario {
  return {
    proveedorId: "",
    almacenId,
    proyectoId: "",
    fechaEntrega: "",
    notas: "",
    partidas: [PARTIDA_ORDEN_VACIA],
  };
}

export function datosDeOrden(valores: OrdenValidada): DatosOrden {
  return {
    proveedorId: valores.proveedorId,
    almacenId: valores.almacenId,
    proyectoId: valores.proyectoId === "" ? undefined : valores.proyectoId,
    fechaEntrega: valores.fechaEntrega === "" ? undefined : valores.fechaEntrega,
    notas: valores.notas === "" ? undefined : valores.notas,
    partidas: valores.partidas.map((partida) => ({
      ...(partida.productoId === "" ? {} : { productoId: partida.productoId }),
      descripcion: partida.descripcion,
      unidad: partida.unidad,
      cantidad: partida.cantidad,
      costoUnitario: partida.costoUnitario,
    })),
  };
}

/* ------------------------------------------------------------------ recepción */

/**
 * Recepción: una cantidad por partida (cero si no llegó), sin pasar de lo
 * pendiente, y al menos una con cantidad.
 */
export function esquemaRecepcion(pendientes: readonly PendientePartida[]) {
  return z
    .object({
      cantidades: z.array(
        z
          .number({ error: "Escribe la cantidad recibida; puede ser 0." })
          .min(0, "La cantidad no puede ser negativa."),
      ),
      notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
    })
    .superRefine((valores, contexto) => {
      valores.cantidades.forEach((cantidad, i) => {
        const pendiente = pendientes[i]?.pendiente ?? 0;
        if (cantidad > pendiente) {
          contexto.addIssue({
            code: "custom",
            path: ["cantidades", i],
            message:
              pendiente > 0
                ? `Solo faltan ${formatNumero(pendiente)} por recibir.`
                : "Esta partida ya se recibió completa.",
          });
        }
      });
      if (!valores.cantidades.some((cantidad) => cantidad > 0)) {
        contexto.addIssue({
          code: "custom",
          path: ["cantidades"],
          message: "Captura la cantidad recibida de al menos una partida.",
        });
      }
    });
}

type EsquemaRecepcion = ReturnType<typeof esquemaRecepcion>;
export type RecepcionFormulario = z.input<EsquemaRecepcion>;
export type RecepcionValidada = z.output<EsquemaRecepcion>;

/** Propone recibir todo lo pendiente. */
export function recepcionPropuesta(
  pendientes: readonly PendientePartida[],
): RecepcionFormulario {
  return { cantidades: pendientes.map((p) => p.pendiente), notas: "" };
}

export function entradaDeRecepcion(
  orden: Pick<OrdenCompra, "partidas">,
  valores: RecepcionValidada,
): EntradaRecepcion {
  return {
    lineas: orden.partidas.map((partida, i) => ({
      partidaId: partida.id,
      cantidad: valores.cantidades[i] ?? 0,
    })),
    notas: valores.notas === "" ? undefined : valores.notas,
  };
}

/* ------------------------------------------------------------------ factura */

/** Factura del proveedor: folio y fecha, que no puede ser futura. */
export function esquemaFactura(hoy: FechaISO) {
  return z.object({
    folio: z
      .string()
      .trim()
      .min(1, "Escribe el folio de la factura del proveedor.")
      .max(40, "Usa un folio de hasta 40 caracteres."),
    fecha: z
      .string()
      .regex(PATRON_FECHA, "Elige la fecha de la factura.")
      .refine((fecha) => fecha <= hoy, "La fecha de la factura no puede ser futura."),
  });
}

type EsquemaFactura = ReturnType<typeof esquemaFactura>;
export type FacturaFormulario = z.input<EsquemaFactura>;
export type FacturaValidada = z.output<EsquemaFactura>;

export function datosDeFactura(valores: FacturaValidada): FacturaProveedor {
  return { folio: valores.folio, fecha: valores.fecha };
}
