import { z } from "zod";

import type { Producto } from "@/modulos/catalogos";
import { TASA_IVA, aPesos } from "@/nucleo/dinero";

import type { EntradaAutocotizacion } from "../datos/servicios-cotizador";
import {
  TIPO_DE_CAMBIO_POR_OMISION,
  errorDeDescuentoDelCotizador,
  type FichaDeAutocotizacion,
} from "../dominio/cotizador";
import { TASAS_IVA_DOCUMENTO } from "../dominio/documentos";
import type { Cotizacion } from "../dominio/tipos";

/*
 * Formulario del cotizador (sub-plan 13 del catálogo 88). El esquema depende
 * de quién cotiza (decisión 25) y de qué productos son en dólares: solo
 * entonces se exige el tipo de cambio.
 */

export const esquemaLineaDelCotizador = z.object({
  productoId: z.string().min(1, "Elige el producto."),
  cantidad: z
    .number({ error: "Escribe la cantidad." })
    .gt(0, "La cantidad debe ser mayor que cero."),
  /** En pesos: el precio anterior al recotizar. */
  precioLista: z.number().optional(),
});

export type LineaFormulario = z.infer<typeof esquemaLineaDelCotizador>;

export interface ContextoDelCotizador {
  esVendedor: boolean;
  productosEnDolares: ReadonlySet<string>;
}

export function esquemaCotizador(contexto: ContextoDelCotizador) {
  return z
    .object({
      destinatario: z.enum(["cliente", "prospecto"]),
      clienteId: z.string(),
      prospectoId: z.string(),
      vendedorId: z.string(),
      baseId: z.string().min(1, "Elige la sucursal que surte."),
      tipoCambio: z.number({ error: "Escribe el tipo de cambio." }),
      tasaIva: z
        .number()
        .refine(
          (tasa) => TASAS_IVA_DOCUMENTO.includes(tasa),
          "La tasa de IVA debe ser 16, 8 o 0%.",
        ),
      descuento: z.number(),
      notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
      recotizadaDeId: z.string(),
      lineas: z
        .array(esquemaLineaDelCotizador)
        .min(1, "Agrega al menos un producto a la cotización."),
    })
    .superRefine((valores, ctx) => {
      if (valores.destinatario === "cliente" && valores.clienteId === "") {
        ctx.addIssue({
          code: "custom",
          path: ["clienteId"],
          message: "Elige el cliente.",
        });
      }
      if (valores.destinatario === "prospecto" && valores.prospectoId === "") {
        ctx.addIssue({
          code: "custom",
          path: ["prospectoId"],
          message: "Elige el prospecto.",
        });
      }
      if (!contexto.esVendedor && valores.vendedorId === "") {
        ctx.addIssue({
          code: "custom",
          path: ["vendedorId"],
          message: "Elige el vendedor de la cotización.",
        });
      }
      const errorDescuento = errorDeDescuentoDelCotizador(valores.descuento);
      if (errorDescuento) {
        ctx.addIssue({ code: "custom", path: ["descuento"], message: errorDescuento });
      }
      const hayDolares = valores.lineas.some((l) =>
        contexto.productosEnDolares.has(l.productoId),
      );
      if (hayDolares && !(valores.tipoCambio > 0)) {
        ctx.addIssue({
          code: "custom",
          path: ["tipoCambio"],
          message: "Captura el tipo de cambio: hay productos en dólares.",
        });
      }
    });
}

export type CotizadorFormulario = z.infer<ReturnType<typeof esquemaCotizador>>;

/** Cotización nueva: cliente por elegir, la sucursal activa surte y sin descuento. */
export function cotizadorVacio(baseId: string): CotizadorFormulario {
  return {
    destinatario: "cliente",
    clienteId: "",
    prospectoId: "",
    vendedorId: "",
    baseId,
    tipoCambio: TIPO_DE_CAMBIO_POR_OMISION,
    tasaIva: TASA_IVA,
    descuento: 0,
    notas: "",
    recotizadaDeId: "",
    lineas: [],
  };
}

/**
 * El formulario de una autocotización guardada: sus partidas con producto y
 * su ficha. Una partida conserva su precio solo si ya no es el del catálogo
 * (se recotizó o cambió el catálogo); si no, sigue al tipo de cambio.
 */
export function formularioDeAutocotizacion(
  cotizacion: Cotizacion,
  ficha: FichaDeAutocotizacion,
  productos: readonly Pick<Producto, "id" | "precioVenta" | "moneda">[],
): CotizadorFormulario {
  const porId = new Map(productos.map((p) => [p.id, p]));
  return {
    destinatario: cotizacion.clienteId ? "cliente" : "prospecto",
    clienteId: cotizacion.clienteId ?? "",
    prospectoId: cotizacion.prospectoId ?? "",
    vendedorId: cotizacion.vendedorId,
    baseId: ficha.baseId,
    tipoCambio: ficha.tipoCambio,
    tasaIva: cotizacion.tasaIva,
    descuento: ficha.descuentoSolicitado,
    notas: cotizacion.notas ?? "",
    recotizadaDeId: ficha.recotizadaDeId ?? "",
    lineas: cotizacion.partidas.flatMap((partida): LineaFormulario[] => {
      if (!partida.productoId) return [];
      const producto = porId.get(partida.productoId);
      const deCatalogo =
        producto !== undefined &&
        aPesos(producto.precioVenta, producto.moneda, ficha.tipoCambio) ===
          partida.precioUnitario;
      return [
        {
          productoId: partida.productoId,
          cantidad: partida.cantidad,
          ...(deCatalogo ? {} : { precioLista: partida.precioUnitario }),
        },
      ];
    }),
  };
}

export function entradaDeCotizador(valores: CotizadorFormulario): EntradaAutocotizacion {
  return {
    ...(valores.destinatario === "cliente"
      ? { clienteId: valores.clienteId }
      : { prospectoId: valores.prospectoId }),
    ...(valores.vendedorId ? { vendedorId: valores.vendedorId } : {}),
    baseId: valores.baseId,
    tipoCambio: valores.tipoCambio,
    tasaIva: valores.tasaIva,
    descuentoSolicitado: valores.descuento,
    lineas: valores.lineas.map((linea) => ({ ...linea })),
    ...(valores.recotizadaDeId ? { recotizadaDeId: valores.recotizadaDeId } : {}),
    ...(valores.notas.trim() ? { notas: valores.notas.trim() } : {}),
  };
}
