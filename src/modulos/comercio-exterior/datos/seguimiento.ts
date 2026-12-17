import {
  ETIQUETA_ESTADO_ORDEN,
  estadoDeOrden,
  pedidoAbierto,
  registrarAvisoDePedido,
  repoOrdenesCompra,
} from "@/modulos/compras";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { ETAPA_DE_PEDIDO_POR_ESTADO, ETIQUETA_ESTADO_EMBARQUE } from "../dominio/estados";
import type { Embarque } from "../dominio/tipos";

/*
 * Aviso al seguimiento de pedidos de Compras (decisión 6): al llegar a aduana
 * o al entregarse, el embarque mueve la etapa del pedido de su orden. El
 * aviso nunca revierte el cambio del embarque: si no puede registrarse,
 * devuelve el motivo.
 */

export type ResultadoDeAviso = { avisado: true } | { avisado: false; motivo: string };

const SOLUCION_DE_PEDIDOS = "pedidos-y-backorder";

/**
 * Motivo por el que el embarque no avisa al pedido (sin orden ligada o con un
 * estado que no corresponde a una etapa del pedido), o `null` si puede avisar.
 */
export function motivoSinAviso(
  embarque: Pick<Embarque, "estado" | "ordenCompraId">,
): string | null {
  if (!embarque.ordenCompraId) {
    return "el embarque no está ligado a una orden de compra.";
  }
  if (ETAPA_DE_PEDIDO_POR_ESTADO[embarque.estado] === undefined) {
    return `el estado «${ETIQUETA_ESTADO_EMBARQUE[embarque.estado]}» no se avisa al pedido.`;
  }
  return null;
}

/**
 * Registra en el seguimiento de la orden ligada la etapa que corresponde al
 * estado del embarque, con su ETA y la fuente «Captura de Compras». La orden
 * puede ser de otra sucursal: el aviso corre con la sucursal de la orden.
 */
export async function avisarAlSeguimiento(
  embarque: Pick<Embarque, "referencia" | "estado" | "eta" | "ordenCompraId">,
): Promise<ResultadoDeAviso> {
  const motivo = motivoSinAviso(embarque);
  if (motivo) return { avisado: false, motivo };
  const etapa = ETAPA_DE_PEDIDO_POR_ESTADO[embarque.estado];
  if (!(await solucionPrendida(SOLUCION_DE_PEDIDOS))) {
    return {
      avisado: false,
      motivo: `la solución «${solucionDe(SOLUCION_DE_PEDIDOS).nombre}» está apagada.`,
    };
  }
  const orden = (await repoOrdenesCompra.listarTodas()).find(
    (o) => o.id === embarque.ordenCompraId,
  );
  if (!orden) {
    return { avisado: false, motivo: "la orden de compra ligada ya no existe." };
  }
  if (!pedidoAbierto(orden)) {
    return {
      avisado: false,
      motivo: `la orden ${orden.folio} ya no está abierta (${ETIQUETA_ESTADO_ORDEN[estadoDeOrden(orden)].toLowerCase()}).`,
    };
  }
  try {
    await conContextoDatos({ sucursalActivaId: orden.sucursalId }, () =>
      registrarAvisoDePedido(orden.id, {
        fuente: "MANUAL",
        texto: `Embarque ${embarque.referencia}: ${ETIQUETA_ESTADO_EMBARQUE[embarque.estado].toLowerCase()}.`,
        etapa,
        eta: embarque.eta,
      }),
    );
    return { avisado: true };
  } catch (error) {
    if (error instanceof ErrorDeNegocio) {
      return { avisado: false, motivo: error.message };
    }
    throw error;
  }
}
