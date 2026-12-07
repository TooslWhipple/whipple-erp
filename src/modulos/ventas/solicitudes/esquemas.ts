import { z } from "zod";

import { TASA_IVA } from "@/nucleo/dinero";

import type { EntradaCotizacionSolicitud } from "../datos/servicios";
import { MARGEN_POR_OMISION } from "../dominio/solicitudes";
import type { PartidaSolicitud } from "../dominio/tipos";

const MENSAJE_MARGEN = "El margen va de 0 a menos de 100%.";
const MENSAJE_IVA = "El IVA va de 0 a menos de 100%.";

function importe(nombre: string) {
  return z
    .number({ error: `Escribe ${nombre}; puede ser 0.` })
    .min(0, `${nombre[0].toUpperCase()}${nombre.slice(1)} no puede ser negativo.`);
}

export const esquemaLineaSolicitud = z.object({
  numeroPartida: z.number().int(),
  marca: z.string().trim().max(60, "Usa una marca de hasta 60 caracteres."),
  modelo: z
    .string()
    .trim()
    .min(1, "Escribe el modelo.")
    .max(60, "Usa un modelo de hasta 60 caracteres."),
  proveedor: z.string().trim().max(80, "Usa un proveedor de hasta 80 caracteres."),
  tiempoEntrega: z.string().trim().max(40, "Usa hasta 40 caracteres."),
  costoUnitario: importe("el costo unitario"),
  impuestoImportacion: importe("el impuesto de importación"),
  impuestoProducto: importe("el impuesto de producto"),
  costoEnvio: importe("el costo de envío"),
});

export type LineaSolicitudFormulario = z.infer<typeof esquemaLineaSolicitud>;

/**
 * Cotizar una solicitud (decisión 13): margen e IVA se capturan en porcentaje,
 * el margen en [0, 100); el tipo de cambio solo cuenta en USD.
 */
export const esquemaCotizar = z
  .object({
    moneda: z.enum(["MXN", "USD"]),
    tipoCambio: z.number({ error: "Escribe el tipo de cambio." }),
    margenPorcentaje: z
      .number({ error: "Escribe el margen." })
      .min(0, MENSAJE_MARGEN)
      .lt(100, MENSAJE_MARGEN),
    ivaPorcentaje: z
      .number({ error: "Escribe el IVA; puede ser 0." })
      .min(0, MENSAJE_IVA)
      .lt(100, MENSAJE_IVA),
    lineas: z.array(esquemaLineaSolicitud).min(1, "La solicitud no tiene partidas."),
  })
  .superRefine((valores, contexto) => {
    if (valores.moneda === "USD" && !(valores.tipoCambio > 0)) {
      contexto.addIssue({
        code: "custom",
        path: ["tipoCambio"],
        message: "El tipo de cambio debe ser mayor que cero.",
      });
    }
  });

export type CotizarFormulario = z.infer<typeof esquemaCotizar>;

export function cotizarVacio(partidas: readonly PartidaSolicitud[]): CotizarFormulario {
  return {
    moneda: "MXN",
    tipoCambio: 1,
    margenPorcentaje: Math.round(MARGEN_POR_OMISION * 100),
    ivaPorcentaje: Math.round(TASA_IVA * 100),
    lineas: partidas.map((partida) => ({
      numeroPartida: partida.numero,
      marca: "",
      modelo: "",
      proveedor: "",
      tiempoEntrega: "",
      costoUnitario: Number.NaN,
      impuestoImportacion: 0,
      impuestoProducto: 0,
      costoEnvio: 0,
    })),
  };
}

export function entradaDeCotizar(
  solicitudId: string,
  valores: CotizarFormulario,
): EntradaCotizacionSolicitud {
  return {
    solicitudId,
    moneda: valores.moneda,
    tipoCambio: valores.moneda === "USD" ? valores.tipoCambio : 1,
    margen: valores.margenPorcentaje / 100,
    tasaIva: valores.ivaPorcentaje / 100,
    lineas: valores.lineas,
  };
}
