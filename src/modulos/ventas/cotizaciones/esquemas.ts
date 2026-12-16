import { z } from "zod";

import { UNIDADES, type Unidad } from "@/modulos/catalogos";
import { TASA_IVA } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaCotizacion } from "../datos/servicios";
import { TASAS_IVA_DOCUMENTO } from "../dominio/documentos";
import type { Cotizacion, PartidaVenta } from "../dominio/tipos";

/** Vigencia por omisión de una cotización nueva, en días. */
export const DIAS_VIGENCIA = 15;

/** Producto vacío: la partida se capturó a mano. */
export const SIN_PRODUCTO = "";

/** Una partida del editor; la comparten cotizaciones y pedidos. */
export const esquemaPartida = z.object({
  productoId: z.string(),
  descripcion: z
    .string()
    .trim()
    .min(1, "Escribe la descripción.")
    .max(200, "Usa una descripción de hasta 200 caracteres."),
  cantidad: z
    .number({ error: "Escribe la cantidad." })
    .gt(0, "La cantidad debe ser mayor que cero."),
  unidad: z.enum(UNIDADES as [Unidad, ...Unidad[]], { error: "Elige la unidad." }),
  precioUnitario: z
    .number({ error: "Escribe el precio." })
    .min(0, "El precio no puede ser negativo."),
  descuento: z
    .number({ error: "Escribe el descuento; puede ser 0." })
    .min(0, "El descuento va de 0 a 100%.")
    .max(100, "El descuento va de 0 a 100%."),
});

export type PartidaFormulario = z.infer<typeof esquemaPartida>;

export const campoPartidas = z
  .array(esquemaPartida)
  .min(1, "Agrega al menos una partida.");

export const campoTasaIva = z
  .number()
  .refine(
    (tasa) => TASAS_IVA_DOCUMENTO.includes(tasa),
    "La tasa de IVA debe ser 16, 8 o 0%.",
  );

export const PARTIDA_VACIA: PartidaFormulario = {
  productoId: SIN_PRODUCTO,
  descripcion: "",
  cantidad: 1,
  unidad: "PZA",
  precioUnitario: 0,
  descuento: 0,
};

export function partidaDeFormulario(partida: PartidaFormulario): PartidaVenta {
  return {
    ...(partida.productoId === SIN_PRODUCTO ? {} : { productoId: partida.productoId }),
    descripcion: partida.descripcion,
    cantidad: partida.cantidad,
    unidad: partida.unidad,
    precioUnitario: partida.precioUnitario,
    descuento: partida.descuento,
  };
}

export function formularioDePartida(partida: PartidaVenta): PartidaFormulario {
  return {
    productoId: partida.productoId ?? SIN_PRODUCTO,
    descripcion: partida.descripcion,
    cantidad: partida.cantidad,
    unidad: partida.unidad,
    precioUnitario: partida.precioUnitario,
    descuento: partida.descuento,
  };
}

export type Destinatario = "cliente" | "prospecto";

export const esquemaCotizacion = z
  .object({
    destinatario: z.enum(["cliente", "prospecto"]),
    clienteId: z.string(),
    prospectoId: z.string(),
    vendedorId: z.string().min(1, "Elige el vendedor."),
    fecha: z.string().min(1, "Elige la fecha."),
    vigencia: z.string().min(1, "Elige hasta cuándo vale la cotización."),
    tasaIva: campoTasaIva,
    notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
    partidas: campoPartidas,
  })
  .superRefine((valores, contexto) => {
    if (valores.destinatario === "cliente" && valores.clienteId === "") {
      contexto.addIssue({
        code: "custom",
        path: ["clienteId"],
        message: "Elige el cliente.",
      });
    }
    if (valores.destinatario === "prospecto" && valores.prospectoId === "") {
      contexto.addIssue({
        code: "custom",
        path: ["prospectoId"],
        message: "Elige el prospecto.",
      });
    }
    if (
      valores.fecha !== "" &&
      valores.vigencia !== "" &&
      valores.vigencia < valores.fecha
    ) {
      contexto.addIssue({
        code: "custom",
        path: ["vigencia"],
        message: "La vigencia no puede ser anterior a la fecha.",
      });
    }
  });

export type CotizacionFormulario = z.infer<typeof esquemaCotizacion>;

/** Formulario de una cotización nueva; con `clienteId`, ese cliente queda elegido. */
export function cotizacionVacia(
  hoy: FechaISO,
  vendedorId: string,
  clienteId?: string,
): CotizacionFormulario {
  return {
    destinatario: "cliente",
    clienteId: clienteId ?? "",
    prospectoId: "",
    vendedorId,
    fecha: hoy,
    vigencia: sumarDias(hoy, DIAS_VIGENCIA),
    tasaIva: TASA_IVA,
    notas: "",
    partidas: [PARTIDA_VACIA],
  };
}

export function formularioDeCotizacion(cotizacion: Cotizacion): CotizacionFormulario {
  return {
    destinatario: cotizacion.clienteId ? "cliente" : "prospecto",
    clienteId: cotizacion.clienteId ?? "",
    prospectoId: cotizacion.prospectoId ?? "",
    vendedorId: cotizacion.vendedorId,
    fecha: cotizacion.fecha,
    vigencia: cotizacion.vigencia,
    tasaIva: cotizacion.tasaIva,
    notas: cotizacion.notas ?? "",
    partidas: cotizacion.partidas.map(formularioDePartida),
  };
}

export function datosDeCotizacion(valores: CotizacionFormulario): EntradaCotizacion {
  return {
    ...(valores.destinatario === "cliente"
      ? { clienteId: valores.clienteId }
      : { prospectoId: valores.prospectoId }),
    vendedorId: valores.vendedorId,
    fecha: valores.fecha,
    vigencia: valores.vigencia,
    tasaIva: valores.tasaIva,
    notas: valores.notas === "" ? undefined : valores.notas,
    partidas: valores.partidas.map(partidaDeFormulario),
  };
}
