import {
  ID_CLIENTE_PUBLICO_EN_GENERAL,
  repoClientes,
  repoProductos,
} from "@/modulos/catalogos";
import { registrarCobroConTicket, type TicketDeCobro } from "@/modulos/finanzas";
import {
  existenciaDe,
  repoAlmacenes,
  repoMovimientosInventario,
  registrarSalidaDeVenta,
} from "@/modulos/inventario";
import {
  canjearPuntos,
  crearPedido,
  emitirFactura,
  reglasDePuntos,
  repoPedidos,
  repoPromociones,
  saldoDePuntos,
  tipoDeVentaDeCliente,
  valorDeCanje,
  type TipoDeVenta,
} from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { TASA_IVA } from "@/nucleo/dinero";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { CanalDeVenta, VentaDeMostrador } from "../dominio/tipos";
import {
  almacenDeMostrador,
  cotizarVenta,
  problemasDeExistencia,
  validarCobroDeVenta,
  vendedorDeLaVenta,
  type CobroDeMostrador,
  type LineaDeMostrador,
} from "../dominio/venta";
import { repoVentasDeMostrador } from "./repositorios";
import { crearMovimientoDeCaja, obtenerSesionAbierta } from "./servicios-caja";

/*
 * Venta de mostrador y venta rápida (decisión 2 del sub-plan 14): pedido y
 * factura de `ventas`, salida de inventario, cobro de `finanzas` y movimiento
 * de caja. Primero valida todo sin escribir; si el cobro falla tras facturar,
 * la venta queda por cobrar y el servicio no lanza (un segundo intento
 * duplicaría pedido, factura y salida).
 */

export type { CobroDeMostrador, LineaDeMostrador } from "../dominio/venta";

export const SERIE_VENTA_DE_MOSTRADOR = "VM";

export interface EntradaDeVenta {
  sesionId: string;
  canal: CanalDeVenta;
  clienteId: string;
  lineas: LineaDeMostrador[];
  /** Sin cobro: queda por cobrar (solo un cliente con días de crédito). */
  cobro?: CobroDeMostrador;
  puntosACanjear?: number;
  pesoTeorico?: number;
  pesoReal?: number;
}

export interface ResultadoDeVenta {
  venta: VentaDeMostrador;
  ticket?: TicketDeCobro;
  motivoSinCobro?: string;
}

interface Canje {
  puntos: number;
  valor: number;
}

/** El canje pedido, validado contra el programa, el cliente y su saldo, sin escribir nada. */
async function canjeValidado(
  entrada: EntradaDeVenta,
  cliente: { id: string; diasCredito: number },
): Promise<Canje | undefined> {
  const puntos = entrada.puntosACanjear ?? 0;
  if (puntos === 0) return undefined;
  if (!Number.isInteger(puntos) || puntos < 0) {
    throw new ErrorDeNegocio("Los puntos a canjear son un número entero positivo.");
  }
  if (entrada.canal !== "MOSTRADOR" || cliente.id === ID_CLIENTE_PUBLICO_EN_GENERAL) {
    throw new ErrorDeNegocio(
      "Solo un cliente identificado canjea puntos en el mostrador.",
    );
  }
  if (!(await solucionPrendida("programa-de-puntos"))) {
    throw new ErrorDeNegocio("El programa de puntos está apagado.");
  }
  const saldo = await saldoDePuntos(cliente.id);
  if (puntos > saldo) {
    throw new ErrorDeNegocio(
      `El cliente tiene ${formatCantidad(saldo, "punto", "puntos")}: no alcanza para canjear ${formatNumero(puntos)}.`,
    );
  }
  const regla = (await reglasDePuntos()).find(
    (r) => r.tipoDeVenta === tipoDeVentaDeCliente(cliente),
  );
  if (!regla) {
    throw new ErrorDeNegocio(
      "No hay equivalencia de puntos para el tipo de venta del cliente.",
    );
  }
  return { puntos, valor: valorDeCanje(puntos, regla) };
}

function motivoDe(error: unknown): string {
  return error instanceof ErrorDeNegocio
    ? error.message
    : "No se pudo registrar el cobro: la venta quedó por cobrar.";
}

/**
 * Registra la venta: valida (turno abierto del cajero, cliente, existencia,
 * promociones, canje, cobro y vendedor), crea el pedido, lo factura, descuenta
 * el inventario, canjea los puntos, cobra y deja el movimiento de caja. Los
 * puntos ganados los acumula `emitirFactura`.
 */
export async function registrarVentaDeMostrador(
  entrada: EntradaDeVenta,
): Promise<ResultadoDeVenta> {
  const { usuarioId, hoy } = contextoDatos();
  const sesion = await obtenerSesionAbierta(entrada.sesionId);
  if (sesion.cajeroId !== usuarioId) {
    throw new ErrorDeNegocio("Este turno de caja es de otra persona.");
  }
  if (entrada.lineas.length === 0) {
    throw new ErrorDeNegocio("Agrega al menos un artículo.");
  }
  if (entrada.lineas.some((l) => !Number.isFinite(l.cantidad) || l.cantidad <= 0)) {
    throw new ErrorDeNegocio("La cantidad de cada artículo debe ser mayor que cero.");
  }
  const cliente = await repoClientes.obtener(entrada.clienteId);
  if (!cliente || !cliente.activo) {
    throw new ErrorDeNegocio("No se encontró el cliente o está inactivo.");
  }
  if (entrada.canal === "VENTA_RAPIDA" && cliente.id !== ID_CLIENTE_PUBLICO_EN_GENERAL) {
    throw new ErrorDeNegocio("La venta rápida es siempre a «Público en general».");
  }
  if (!entrada.cobro && cliente.diasCredito <= 0) {
    throw new ErrorDeNegocio("Solo se deja por cobrar a un cliente con días de crédito.");
  }

  const productos = await repoProductos.listarTodas();
  const porId = new Map(productos.map((producto) => [producto.id, producto]));
  const vendidos = entrada.lineas.map((linea) => porId.get(linea.productoId));
  if (vendidos.some((producto) => !producto || !producto.activo)) {
    throw new ErrorDeNegocio("Uno de los artículos no existe o está inactivo.");
  }
  const almacen = almacenDeMostrador(await repoAlmacenes.listar(), sesion.sucursalId);
  if (!almacen) {
    throw new ErrorDeNegocio("La sucursal no tiene un almacén activo para vender.");
  }
  const movimientos = (await repoMovimientosInventario.listarTodas()).filter(
    (m) => m.almacenId === almacen.id,
  );
  const inventariables = entrada.lineas.filter(
    (l) => porId.get(l.productoId)?.inventariable,
  );
  const [problema] = problemasDeExistencia(
    inventariables,
    new Map(
      inventariables.map((l) => [
        l.productoId,
        existenciaDe(movimientos, l.productoId, almacen.id).cantidad,
      ]),
    ),
  );
  if (problema) {
    throw new ErrorDeNegocio(
      `Solo hay ${formatNumero(problema.disponible)} de ${porId.get(problema.productoId)?.descripcion} en ${almacen.nombre}; pediste ${formatNumero(problema.pedida)}.`,
    );
  }

  const tipoDeVenta: TipoDeVenta = entrada.cobro ? "CONTADO" : "CREDITO";
  const canje = await canjeValidado(entrada, cliente);
  const { partidas, promociones, totales } = cotizarVenta({
    lineas: entrada.lineas,
    productos,
    promociones: (await solucionPrendida("promociones"))
      ? await repoPromociones.listarTodas()
      : [],
    contexto: { fecha: hoy, sucursalId: sesion.sucursalId, tipoDeVenta },
    tipoCambio: sesion.tipoCambio,
    valorDelCanje: canje?.valor ?? 0,
  });
  const cambiaron = entrada.lineas.some(
    (linea, indice) =>
      linea.promocionId !== undefined && linea.promocionId !== promociones[indice]?.id,
  );
  if (cambiaron) {
    throw new ErrorDeNegocio(
      "Las promociones cambiaron: revisa el pedido antes de cobrar.",
    );
  }
  if (entrada.cobro) {
    const validacion = validarCobroDeVenta(entrada.cobro, totales.total);
    if (!validacion.valido) throw new ErrorDeNegocio(validacion.motivo);
  }
  const vendedorId = vendedorDeLaVenta(
    cliente,
    await repoUsuarios.listarTodas(),
    sesion.sucursalId,
  );
  if (!vendedorId) {
    throw new ErrorDeNegocio(
      "No hay un vendedor activo en la sucursal para el documento.",
    );
  }
  const folio = siguienteFolio(
    SERIE_VENTA_DE_MOSTRADOR,
    (await repoVentasDeMostrador.listarTodas()).map((venta) => venta.folio),
    anioDe(hoy),
  );

  // Desde aquí se escribe. Un crédito rebasado lo rechaza `crearPedido` antes de crear nada.
  const pedido = await crearPedido({
    clienteId: cliente.id,
    vendedorId,
    fecha: hoy,
    partidas,
    tasaIva: TASA_IVA,
    notas: `Venta de mostrador ${folio}`,
  });
  let facturada: Awaited<ReturnType<typeof emitirFactura>>;
  try {
    facturada = await emitirFactura(pedido.id);
  } catch (error) {
    await repoPedidos.eliminar(pedido.id);
    throw error;
  }
  const { factura, cuenta } = facturada;
  for (const linea of inventariables) {
    await registrarSalidaDeVenta({
      productoId: linea.productoId,
      almacenId: almacen.id,
      cantidad: linea.cantidad,
      facturaId: factura.id,
      referencia: folio,
    });
  }
  if (canje) {
    await canjearPuntos({
      clienteId: cliente.id,
      puntos: canje.puntos,
      referencia: `Venta ${folio}`,
    });
  }
  let cobrado: Awaited<ReturnType<typeof registrarCobroConTicket>> | undefined;
  let motivoSinCobro: string | undefined;
  if (entrada.cobro) {
    try {
      cobrado = await registrarCobroConTicket({
        cuentaId: cuenta.id,
        forma: entrada.cobro.forma,
        monto: entrada.cobro.monto,
        datos: entrada.cobro.datos,
      });
    } catch (error) {
      motivoSinCobro = motivoDe(error);
    }
  }
  const venta = await repoVentasDeMostrador.crear({
    sucursalId: sesion.sucursalId,
    folio,
    fecha: hoy,
    sesionId: sesion.id,
    cajeroId: usuarioId,
    canal: entrada.canal,
    clienteId: cliente.id,
    pedidoId: pedido.id,
    facturaId: factura.id,
    cuentaId: cuenta.id,
    almacenId: almacen.id,
    total: factura.total,
    estado: cobrado ? "COBRADA" : "POR_COBRAR",
    ...(cobrado ? { pagoId: cobrado.pago.id, ticketId: cobrado.ticket.id } : {}),
    ...(entrada.pesoTeorico === undefined ? {} : { pesoTeorico: entrada.pesoTeorico }),
    ...(entrada.pesoReal === undefined ? {} : { pesoReal: entrada.pesoReal }),
    ...(canje ? { puntosCanjeados: canje.puntos } : {}),
  });
  if (cobrado && entrada.cobro) {
    await crearMovimientoDeCaja(sesion, {
      tipo: "VENTA",
      forma: entrada.cobro.forma,
      monto: cobrado.pago.monto,
      ventaId: venta.id,
      pagoId: cobrado.pago.id,
      referencia: folio,
    });
  }
  return {
    venta,
    ...(cobrado ? { ticket: cobrado.ticket } : {}),
    ...(motivoSinCobro ? { motivoSinCobro } : {}),
  };
}
