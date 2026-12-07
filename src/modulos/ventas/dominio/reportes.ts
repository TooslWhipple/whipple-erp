import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre, mesDe, sumarMeses } from "@/nucleo/fechas";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import type { FacturaVenta, MetaVendedor, Pedido, VentaHistorica } from "./tipos";

/*
 * Reportes de ventas (decisiones 8 y 12). Venta = `total` con IVA de las
 * facturas vigentes. El historial agregado cubre los meses anteriores al mes de
 * corte y las facturas cuentan desde el corte, así un mes nunca se suma dos
 * veces. El corte es el mes siguiente al último mes presente en el historial;
 * sin historial no hay corte y todo sale de las facturas.
 */

export type FacturaDeReporte = Pick<
  FacturaVenta,
  "fecha" | "total" | "estado" | "vendedorId" | "clienteId"
>;
export type HistoricaDeReporte = Pick<
  VentaHistorica,
  "mes" | "vendedorId" | "clienteId" | "facturado" | "facturas" | "pedidos"
>;
export type PedidoDeReporte = Pick<
  Pedido,
  "id" | "folio" | "fecha" | "total" | "estado" | "clienteId" | "vendedorId"
>;

/** Venta o pedido de un mes, de una factura (con fecha) o de una fila de historial. */
interface Movimiento {
  mes: string;
  fecha?: FechaISO;
  vendedorId: string;
  clienteId?: string;
  total: number;
  facturas: number;
}

function mesSiguiente(mes: string, meses = 1): string {
  return mesDe(sumarMeses(`${mes}-01`, meses));
}

/** Mes de corte: el siguiente al último mes del historial; `null` sin historial. */
export function mesDeCorte(
  historicas: readonly Pick<VentaHistorica, "mes">[],
): string | null {
  if (historicas.length === 0) {
    return null;
  }
  const ultimo = historicas.reduce(
    (max, h) => (h.mes > max ? h.mes : max),
    historicas[0].mes,
  );
  return mesSiguiente(ultimo);
}

function cuentaDesdeElCorte(fecha: FechaISO, corte: string | null): boolean {
  return corte === null || mesDe(fecha) >= corte;
}

/** Ventas por mes: historial antes del corte y facturas vigentes desde el corte. */
function movimientosDeVenta(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
): Movimiento[] {
  const corte = mesDeCorte(historicas);
  const deHistorial = historicas.map((h): Movimiento => ({
    mes: h.mes,
    vendedorId: h.vendedorId,
    clienteId: h.clienteId,
    total: h.facturado,
    facturas: h.facturas,
  }));
  const deFacturas = facturas
    .filter((f) => f.estado === "VIGENTE" && cuentaDesdeElCorte(f.fecha, corte))
    .map((f): Movimiento => ({
      mes: mesDe(f.fecha),
      fecha: f.fecha,
      vendedorId: f.vendedorId,
      clienteId: f.clienteId,
      total: f.total,
      facturas: 1,
    }));
  return [...deHistorial, ...deFacturas];
}

/** Importe de pedidos no cancelados con la misma regla de corte. */
function movimientosDePedidos(
  pedidos: readonly PedidoDeReporte[],
  historicas: readonly HistoricaDeReporte[],
): Movimiento[] {
  const corte = mesDeCorte(historicas);
  const deHistorial = historicas.map((h): Movimiento => ({
    mes: h.mes,
    vendedorId: h.vendedorId,
    clienteId: h.clienteId,
    total: h.pedidos,
    facturas: 0,
  }));
  const dePedidos = pedidos
    .filter((p) => p.estado !== "CANCELADO" && cuentaDesdeElCorte(p.fecha, corte))
    .map((p): Movimiento => ({
      mes: mesDe(p.fecha),
      fecha: p.fecha,
      vendedorId: p.vendedorId,
      clienteId: p.clienteId,
      total: p.total,
      facturas: 0,
    }));
  return [...deHistorial, ...dePedidos];
}

/** Con fecha, dentro de `[desde, hasta]`; una fila de historial, si su mes cae en el rango. */
function enRango(movimiento: Movimiento, desde: FechaISO, hasta: FechaISO): boolean {
  if (movimiento.fecha !== undefined) {
    return movimiento.fecha >= desde && movimiento.fecha <= hasta;
  }
  return movimiento.mes >= mesDe(desde) && movimiento.mes <= mesDe(hasta);
}

function enMeses(movimiento: Movimiento, desdeMes: string, hastaMes: string): boolean {
  return movimiento.mes >= desdeMes && movimiento.mes <= hastaMes;
}

function totalDe(movimientos: readonly Movimiento[]): number {
  return sumar(movimientos.map((m) => m.total));
}

function mesesDelAnio(anio: number): string[] {
  return Array.from(
    { length: 12 },
    (_, i) => `${anio}-${String(i + 1).padStart(2, "0")}`,
  );
}

/* ------------------------------------------------------------------ fórmulas */

/** Año de una fecha ISO. */
export function anioDe(fecha: FechaISO): number {
  return Number(fecha.slice(0, 4));
}

/**
 * Vendedores activos de la sucursal (decisión 1); con `null` ("Todas"), los de
 * todas las sucursales.
 */
export function vendedoresDeSucursal<
  T extends Pick<Usuario, "activo" | "esVendedor" | "sucursalId">,
>(usuarios: readonly T[], sucursalId: string | null): T[] {
  return usuarios.filter(
    (u) =>
      u.activo && u.esVendedor && (sucursalId === null || u.sucursalId === sucursalId),
  );
}

/** (actual − previo) / previo; cero si no hay previo. */
export function variacion(actual: number, previo: number): number {
  return previo === 0 ? 0 : (actual - previo) / previo;
}

/** (venta del mes − meta) / meta, como fracción; 0 con meta menor o igual a 0. */
export function ritmoContraMeta(ventaDelMes: number, metaDelMes: number): number {
  return metaDelMes <= 0 ? 0 : (ventaDelMes - metaDelMes) / metaDelMes;
}

/** Venta entre número de facturas; cero sin facturas. */
export function ticketPromedio(venta: number, facturas: number): number {
  return facturas <= 0 ? 0 : redondearCentavos(venta / facturas);
}

/**
 * Meta mensual del equipo (decisión 1): la suma de `metaMensual` del año de
 * los vendedores activos de la sucursal; con `null` ("Todas"), de todos.
 */
export function metaDelEquipo(
  metas: readonly Pick<MetaVendedor, "vendedorId" | "anio" | "metaMensual">[],
  usuarios: readonly Pick<Usuario, "id" | "activo" | "esVendedor" | "sucursalId">[],
  anio: number,
  sucursalId: string | null,
): number {
  const vendedores = new Set(vendedoresDeSucursal(usuarios, sucursalId).map((u) => u.id));
  return sumar(
    metas
      .filter((meta) => meta.anio === anio && vendedores.has(meta.vendedorId))
      .map((meta) => meta.metaMensual),
  );
}

/* ------------------------------------------------------------------ ventas */

/** Venta de cada mes del año: siempre los 12 meses. */
export function ventasPorMes(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  anio: number,
): { mes: string; total: number }[] {
  const movimientos = movimientosDeVenta(facturas, historicas);
  return mesesDelAnio(anio).map((mes) => ({
    mes,
    total: totalDe(movimientos.filter((m) => m.mes === mes)),
  }));
}

/** Venta y número de facturas por vendedor en el periodo, de mayor a menor venta. */
export function ventasPorVendedor(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  desde: FechaISO,
  hasta: FechaISO,
): { vendedorId: string; total: number; facturas: number }[] {
  const porVendedor = new Map<string, Movimiento[]>();
  for (const movimiento of movimientosDeVenta(facturas, historicas)) {
    if (enRango(movimiento, desde, hasta)) {
      porVendedor.set(movimiento.vendedorId, [
        ...(porVendedor.get(movimiento.vendedorId) ?? []),
        movimiento,
      ]);
    }
  }
  return [...porVendedor.entries()]
    .map(([vendedorId, movimientos]) => ({
      vendedorId,
      total: totalDe(movimientos),
      facturas: movimientos.reduce((suma, m) => suma + m.facturas, 0),
    }))
    .sort((a, b) => b.total - a.total || a.vendedorId.localeCompare(b.vendedorId));
}

/** Venta, número de facturas y clientes atendidos en un periodo. */
export function resumenDeVentas(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  desde: FechaISO,
  hasta: FechaISO,
): { total: number; facturas: number; clientes: number; vendedores: number } {
  const movimientos = movimientosDeVenta(facturas, historicas).filter((m) =>
    enRango(m, desde, hasta),
  );
  return {
    total: totalDe(movimientos),
    facturas: movimientos.reduce((suma, m) => suma + m.facturas, 0),
    clientes: new Set(
      movimientos.flatMap((m) => (m.clienteId === undefined ? [] : [m.clienteId])),
    ).size,
    vendedores: new Set(movimientos.filter((m) => m.total > 0).map((m) => m.vendedorId))
      .size,
  };
}

export interface FilaVentaContraMeta {
  mes: string;
  meta: number;
  actual: number;
  /** Ritmo contra la meta: fracción. */
  variacionMeta: number;
  /** El mismo mes del año anterior. */
  anterior: number;
  variacionAnterior: number;
}

/** Venta de cada mes del año contra la meta mensual y contra el mismo mes del año anterior. */
export function ventaMensualContraMeta(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  metaMensual: number,
  anio: number,
): FilaVentaContraMeta[] {
  const actuales = ventasPorMes(facturas, historicas, anio);
  const anteriores = ventasPorMes(facturas, historicas, anio - 1);
  return actuales.map((fila, i) => ({
    mes: fila.mes,
    meta: metaMensual,
    actual: fila.total,
    variacionMeta: ritmoContraMeta(fila.total, metaMensual),
    anterior: anteriores[i].total,
    variacionAnterior: variacion(fila.total, anteriores[i].total),
  }));
}

/** Venta de cada trimestre del año contra el mismo trimestre del año anterior. */
export function ventasPorTrimestre(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  anio: number,
): { trimestre: number; actual: number; anterior: number; variacion: number }[] {
  const actuales = ventasPorMes(facturas, historicas, anio);
  const anteriores = ventasPorMes(facturas, historicas, anio - 1);
  return [0, 1, 2, 3].map((t) => {
    const actual = sumar(actuales.slice(t * 3, t * 3 + 3).map((m) => m.total));
    const anterior = sumar(anteriores.slice(t * 3, t * 3 + 3).map((m) => m.total));
    return { trimestre: t + 1, actual, anterior, variacion: variacion(actual, anterior) };
  });
}

/** Venta por año con sus dos semestres y la variación contra el año anterior. */
export function ventasPorAnio(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  anios: readonly number[],
): {
  anio: number;
  primerSemestre: number;
  segundoSemestre: number;
  total: number;
  variacion: number;
}[] {
  const totalDelAnio = (anio: number) =>
    sumar(ventasPorMes(facturas, historicas, anio).map((m) => m.total));
  return anios.map((anio) => {
    const meses = ventasPorMes(facturas, historicas, anio);
    const primerSemestre = sumar(meses.slice(0, 6).map((m) => m.total));
    const segundoSemestre = sumar(meses.slice(6).map((m) => m.total));
    const total = redondearCentavos(primerSemestre + segundoSemestre);
    return {
      anio,
      primerSemestre,
      segundoSemestre,
      total,
      variacion: variacion(total, totalDelAnio(anio - 1)),
    };
  });
}

/**
 * Clientes con más venta en el periodo (5 por omisión). Las filas de historial
 * sin cliente no entran.
 */
export function clientesPrincipales(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  desde: FechaISO,
  hasta: FechaISO,
  limite = 5,
): { clienteId: string; total: number; facturas: number }[] {
  const porCliente = new Map<string, Movimiento[]>();
  for (const movimiento of movimientosDeVenta(facturas, historicas)) {
    if (movimiento.clienteId !== undefined && enRango(movimiento, desde, hasta)) {
      porCliente.set(movimiento.clienteId, [
        ...(porCliente.get(movimiento.clienteId) ?? []),
        movimiento,
      ]);
    }
  }
  return [...porCliente.entries()]
    .map(([clienteId, movimientos]) => ({
      clienteId,
      total: totalDe(movimientos),
      facturas: movimientos.reduce((suma, m) => suma + m.facturas, 0),
    }))
    .sort((a, b) => b.total - a.total || a.clienteId.localeCompare(b.clienteId))
    .slice(0, limite);
}

export interface FacturacionDeCliente {
  clienteId: string;
  facturado: number;
  facturas: number;
  pedidos: number;
  /** Mes de `hasta` contra el mes anterior. */
  variacionMensual: number;
  /** Los tres meses que terminan en `hasta` contra los tres anteriores. */
  variacionTrimestral: number;
}

/**
 * Facturación e importe de pedidos por cliente en el periodo, con su variación
 * mensual y trimestral. Las filas de historial sin cliente no entran.
 */
export function facturacionYPedidosPorCliente(
  facturas: readonly FacturaDeReporte[],
  pedidos: readonly PedidoDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  desde: FechaISO,
  hasta: FechaISO,
): FacturacionDeCliente[] {
  const ventas = movimientosDeVenta(facturas, historicas).filter(
    (m) => m.clienteId !== undefined,
  );
  const importesDePedidos = movimientosDePedidos(pedidos, historicas).filter(
    (m) => m.clienteId !== undefined && enRango(m, desde, hasta),
  );
  const mesFinal = mesDe(hasta);
  const mesPrevio = mesSiguiente(mesFinal, -1);
  const trimestreDesde = mesSiguiente(mesFinal, -2);
  const trimestrePrevioHasta = mesSiguiente(mesFinal, -3);
  const trimestrePrevioDesde = mesSiguiente(mesFinal, -5);

  const clientes = new Set([
    ...ventas.filter((m) => enRango(m, desde, hasta)).map((m) => m.clienteId as string),
    ...importesDePedidos.map((m) => m.clienteId as string),
  ]);

  return [...clientes]
    .map((clienteId) => {
      const delCliente = ventas.filter((m) => m.clienteId === clienteId);
      const enPeriodo = delCliente.filter((m) => enRango(m, desde, hasta));
      const deMeses = (desdeMes: string, hastaMes: string) =>
        totalDe(delCliente.filter((m) => enMeses(m, desdeMes, hastaMes)));
      return {
        clienteId,
        facturado: totalDe(enPeriodo),
        facturas: enPeriodo.reduce((suma, m) => suma + m.facturas, 0),
        pedidos: totalDe(importesDePedidos.filter((m) => m.clienteId === clienteId)),
        variacionMensual: variacion(
          deMeses(mesFinal, mesFinal),
          deMeses(mesPrevio, mesPrevio),
        ),
        variacionTrimestral: variacion(
          deMeses(trimestreDesde, mesFinal),
          deMeses(trimestrePrevioDesde, trimestrePrevioHasta),
        ),
      };
    })
    .sort((a, b) => b.facturado - a.facturado || a.clienteId.localeCompare(b.clienteId));
}

/* ------------------------------------------------------------------ pedidos */

export interface PedidoSinFacturar {
  pedidoId: string;
  folio: string;
  clienteId: string;
  vendedorId: string;
  fecha: FechaISO;
  total: number;
  diasAbierto: number;
}

/**
 * Días que lleva abierto un pedido, sin bajar de cero (un pedido con fecha
 * futura lleva 0); `null` si ya se facturó o se canceló.
 */
export function diasAbierto(
  pedido: Pick<Pedido, "estado" | "fecha">,
  hoy: FechaISO,
): number | null {
  return pedido.estado === "ABIERTO" ? Math.max(0, diasEntre(pedido.fecha, hoy)) : null;
}

/** Pedidos abiertos con sus días abiertos, del más antiguo al más reciente. */
export function pedidosSinFacturar(
  pedidos: readonly PedidoDeReporte[],
  hoy: FechaISO,
): PedidoSinFacturar[] {
  return pedidos
    .flatMap((pedido) => {
      const dias = diasAbierto(pedido, hoy);
      return dias === null
        ? []
        : [
            {
              pedidoId: pedido.id,
              folio: pedido.folio,
              clienteId: pedido.clienteId,
              vendedorId: pedido.vendedorId,
              fecha: pedido.fecha,
              total: pedido.total,
              diasAbierto: dias,
            },
          ];
    })
    .sort((a, b) => b.diasAbierto - a.diasAbierto || a.folio.localeCompare(b.folio));
}
