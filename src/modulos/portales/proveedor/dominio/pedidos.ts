import type { TonoChip } from "@/components/shared";
import {
  ETAPAS_DE_PEDIDO,
  estadoDeOrden,
  etapaEfectiva,
  etiquetaDeEtapa,
  pedidoAbierto,
  pendientePorRecibir,
  retrasoEnDias,
  totalesDeOrden,
  type DatosDeSeguimiento,
  type EtapaDePedido,
  type OrdenCompra,
} from "@/modulos/compras";
import { estadoDeCuenta, type CuentaPorPagar } from "@/modulos/finanzas";
import { sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  DetalleDePedido,
  EntregaDePedido,
  EstadoDePago,
  FilaDePedido,
  TipoDeEntrega,
} from "./tipos";

/*
 * Pedidos del proveedor (decisiones 4, 8, 9 y 10 del sub-plan 10c). Reglas de
 * `toPagoEstatus` y `toPedidosPendientes` de foly con las piezas de este ERP:
 * la etapa, la fecha comprometida y el retraso son los del 10b, sin
 * recalcularlos. Funciones puras: la lectura las aplica y las pantallas pintan.
 */

export const ETIQUETA_ESTADO_DE_PAGO: Readonly<Record<EstadoDePago, string>> = {
  SIN_FACTURA: "Sin factura",
  PENDIENTE: "Pendiente",
  PAGADO: "Pagado",
};

export const TONO_ESTADO_DE_PAGO: Readonly<Record<EstadoDePago, TonoChip>> = {
  SIN_FACTURA: "neutro",
  PENDIENTE: "ambar",
  PAGADO: "verde",
};

export const ETIQUETA_TIPO_DE_ENTREGA: Readonly<Record<TipoDeEntrega, string>> = {
  COMPROMETIDA: "Fecha comprometida",
  ESTIMADA: "Entrega estimada",
  SIN_FECHA: "Sin fecha",
};

/** La etapa que el proveedor nunca avisa: la entrega la confirma el almacén al recibir. */
const ETAPA_QUE_CONFIRMA_EL_ALMACEN: EtapaDePedido = "ENTREGADO";

/** Las órdenes de compra de ese proveedor, de la más reciente a la más antigua. */
export function pedidosDeProveedor<T extends Pick<OrdenCompra, "proveedorId" | "fecha">>(
  ordenes: readonly T[],
  proveedorId: string,
): T[] {
  return ordenes
    .filter((orden) => orden.proveedorId === proveedorId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/**
 * Sin cuenta por pagar o con ella cancelada, «Sin factura»; pagada, «Pagado»;
 * en otro caso, «Pendiente». La cuenta se busca por `orden.cuentaPorPagarId`.
 */
export function estadoDePagoDeOrden(
  orden: Pick<OrdenCompra, "cuentaPorPagarId">,
  cuentas: readonly CuentaPorPagar[],
  hoy: FechaISO,
): EstadoDePago {
  const cuenta = cuentas.find((c) => c.id === orden.cuentaPorPagarId);
  if (!cuenta) {
    return "SIN_FACTURA";
  }
  const estado = estadoDeCuenta(cuenta, hoy);
  if (estado === "CANCELADA") {
    return "SIN_FACTURA";
  }
  return estado === "PAGADA" ? "PAGADO" : "PENDIENTE";
}

/**
 * La fecha comprometida del seguimiento; sin seguimiento (solución apagada),
 * la fecha de entrega de la orden como entrega estimada; sin ninguna, «Sin fecha».
 */
export function entregaComprometida(
  orden: Pick<OrdenCompra, "fechaEntrega">,
  seguimiento: Pick<DatosDeSeguimiento, "fechaComprometida"> | undefined,
): EntregaDePedido {
  if (seguimiento) {
    return { tipo: "COMPROMETIDA", fecha: seguimiento.fechaComprometida };
  }
  if (orden.fechaEntrega) {
    return { tipo: "ESTIMADA", fecha: orden.fechaEntrega };
  }
  return { tipo: "SIN_FECHA", fecha: null };
}

/**
 * La fila de un pedido. El seguimiento es el que da `seguimientoDe` del 10b
 * (guardado o por omisión); sin él, el pedido sale sin etapa.
 */
export function filaDePedido(
  orden: OrdenCompra,
  cuentas: readonly CuentaPorPagar[],
  seguimiento: DatosDeSeguimiento | undefined,
  hoy: FechaISO,
): FilaDePedido {
  const pendientes = pendientePorRecibir(orden);
  return {
    id: orden.id,
    folio: orden.folio,
    fecha: orden.fecha,
    piezasPedidas: sumar(orden.partidas.map((p) => p.cantidad)),
    piezasRecibidas: sumar(orden.partidas.map((p) => p.cantidadRecibida)),
    piezasPendientes: sumar(pendientes.map((p) => p.pendiente)),
    total: totalesDeOrden(orden).total,
    estado: estadoDeOrden(orden),
    abierto: pedidoAbierto(orden),
    estadoDePago: estadoDePagoDeOrden(orden, cuentas, hoy),
    entrega: entregaComprometida(orden, seguimiento),
    ...(seguimiento
      ? {
          seguimiento: {
            etapa: etapaEfectiva(seguimiento, orden),
            etiqueta: etiquetaDeEtapa(seguimiento, orden),
            eta: seguimiento.eta,
            retraso: retrasoEnDias(seguimiento, orden, hoy),
          },
        }
      : {}),
  };
}

/** Las etapas posteriores a la actual que el proveedor puede avisar, nunca `ENTREGADO` (decisión 9). */
export function etapasQuePuedeAvisar(etapaActual: EtapaDePedido): EtapaDePedido[] {
  return ETAPAS_DE_PEDIDO.slice(ETAPAS_DE_PEDIDO.indexOf(etapaActual) + 1).filter(
    (etapa) => etapa !== ETAPA_QUE_CONFIRMA_EL_ALMACEN,
  );
}

/**
 * El detalle de un pedido con sus partidas y su bitácora sin `usuarioId`, o
 * `undefined` si la orden es de otro proveedor.
 */
export function detalleDePedido(
  orden: OrdenCompra,
  proveedorId: string,
  cuentas: readonly CuentaPorPagar[],
  seguimiento: DatosDeSeguimiento | undefined,
  hoy: FechaISO,
): DetalleDePedido | undefined {
  if (orden.proveedorId !== proveedorId) {
    return undefined;
  }
  const fila = filaDePedido(orden, cuentas, seguimiento, hoy);
  const pendientes = new Map(pendientePorRecibir(orden).map((p) => [p.partidaId, p]));
  const totales = totalesDeOrden(orden);
  const avisable = fila.abierto && seguimiento !== undefined;
  return {
    ...fila,
    ...(orden.fechaEntrega ? { fechaEntrega: orden.fechaEntrega } : {}),
    subtotal: totales.subtotal,
    iva: totales.iva,
    partidas: orden.partidas.map((partida) => {
      const pendiente = pendientes.get(partida.id);
      return {
        id: partida.id,
        descripcion: partida.descripcion,
        unidad: partida.unidad,
        cantidad: partida.cantidad,
        recibida: partida.cantidadRecibida,
        pendiente: pendiente?.pendiente ?? 0,
        costoUnitario: partida.costoUnitario,
        importe: totalesDeOrden({ partidas: [partida], iva: 0 }).subtotal,
        importePendiente: pendiente?.importe ?? 0,
      };
    }),
    bitacora: [...(seguimiento?.bitacora ?? [])]
      .sort((a, b) => b.momento.localeCompare(a.momento))
      .map((evento) => ({
        momento: evento.momento,
        fuente: evento.fuente,
        texto: evento.texto,
        ...(evento.etapa ? { etapa: evento.etapa } : {}),
        ...(evento.eta ? { eta: evento.eta } : {}),
      })),
    avisable,
    etapasAvisables:
      avisable && seguimiento ? etapasQuePuedeAvisar(seguimiento.etapa) : [],
  };
}
