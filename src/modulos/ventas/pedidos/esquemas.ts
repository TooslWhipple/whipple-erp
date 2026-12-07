import { z } from "zod";

import { TASA_IVA } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import type { EntradaPedido } from "../datos/servicios";
import {
  PARTIDA_VACIA,
  campoPartidas,
  campoTasaIva,
  partidaDeFormulario,
} from "../cotizaciones/esquemas";

const campoReferencia = z
  .string()
  .trim()
  .max(40, "Usa una referencia de hasta 40 caracteres.");

/** Entrega opcional: vacía o no antes de `fecha`. */
function entregaValida(fecha: string, entrega: string): boolean {
  return entrega === "" || fecha === "" || entrega >= fecha;
}

const MENSAJE_ENTREGA = "La entrega no puede ser anterior a la fecha del pedido.";

export const esquemaPedidoDirecto = z
  .object({
    clienteId: z.string().min(1, "Elige el cliente."),
    vendedorId: z.string().min(1, "Elige el vendedor."),
    fecha: z.string().min(1, "Elige la fecha."),
    fechaEntrega: z.string(),
    referenciaCliente: campoReferencia,
    tasaIva: campoTasaIva,
    notas: z.string().trim().max(500, "Usa notas de hasta 500 caracteres."),
    partidas: campoPartidas,
  })
  .refine((v) => entregaValida(v.fecha, v.fechaEntrega), {
    path: ["fechaEntrega"],
    message: MENSAJE_ENTREGA,
  });

export type PedidoDirectoFormulario = z.infer<typeof esquemaPedidoDirecto>;

export function pedidoDirectoVacio(
  hoy: FechaISO,
  vendedorId: string,
): PedidoDirectoFormulario {
  return {
    clienteId: "",
    vendedorId,
    fecha: hoy,
    fechaEntrega: "",
    referenciaCliente: "",
    tasaIva: TASA_IVA,
    notas: "",
    partidas: [PARTIDA_VACIA],
  };
}

function opcional(texto: string): string | undefined {
  return texto === "" ? undefined : texto;
}

export function datosDePedidoDirecto(valores: PedidoDirectoFormulario): EntradaPedido {
  return {
    clienteId: valores.clienteId,
    vendedorId: valores.vendedorId,
    fecha: valores.fecha,
    fechaEntrega: opcional(valores.fechaEntrega),
    referenciaCliente: opcional(valores.referenciaCliente),
    tasaIva: valores.tasaIva,
    notas: opcional(valores.notas),
    partidas: valores.partidas.map(partidaDeFormulario),
  };
}

/** Pedido desde una cotización aceptada (decisión 18). */
export function esquemaPedidoDeCotizacion(hoy: FechaISO) {
  return z
    .object({
      cotizacionId: z.string().min(1, "Elige la cotización aceptada."),
      fechaEntrega: z.string(),
      referenciaCliente: campoReferencia,
    })
    .refine((v) => entregaValida(hoy, v.fechaEntrega), {
      path: ["fechaEntrega"],
      message: MENSAJE_ENTREGA,
    });
}

export type PedidoDeCotizacionFormulario = z.infer<
  ReturnType<typeof esquemaPedidoDeCotizacion>
>;

export const PEDIDO_DE_COTIZACION_VACIO: PedidoDeCotizacionFormulario = {
  cotizacionId: "",
  fechaEntrega: "",
  referenciaCliente: "",
};

export function extraDePedidoDeCotizacion(
  valores: PedidoDeCotizacionFormulario,
): Pick<EntradaPedido, "fechaEntrega" | "referenciaCliente"> {
  return {
    fechaEntrega: opcional(valores.fechaEntrega),
    referenciaCliente: opcional(valores.referenciaCliente),
  };
}
