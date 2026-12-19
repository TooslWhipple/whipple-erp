import {
  importePorRecibir,
  piezasEnBackorder,
  type NivelDeScore,
  type OrdenCompra,
  type ScorecardDeProveedor,
} from "@/modulos/compras";
import { cargosDeProveedor, type DanoDeMercancia } from "@/modulos/inventario";
import { sumar } from "@/nucleo/dinero";
import { formatPorcentaje } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { pedidosDeProveedor } from "./pedidos";
import type {
  EntregaProgramada,
  FilaDeFactura,
  FilaDePedido,
  ResumenDelInicio,
  VistaDeScorecard,
} from "./tipos";

/*
 * Inicio del portal (decisiones 5, 7 y 14 del sub-plan 10c, reglas de
 * `getDashboard` de foly con las piezas de este ERP): cinco tarjetas, las
 * entregas programadas, los cobros próximos y el scorecard propio.
 */

/** Días de entrega que se muestran, como `MAX_DELIVERY_GROUPS` de foly. */
export const TOPE_DIAS_DE_ENTREGA = 5;
/** Facturas que se muestran en los cobros próximos. */
export const TOPE_COBROS_PROXIMOS = 5;

/**
 * Cómo ve el proveedor su nivel. Rótulos propios del portal: «verde»,
 * «amarillo» y «rojo» son jerga interna de Compras. El tono es
 * `TONO_NIVEL_SCORE` de Compras.
 */
export const NIVEL_EN_PORTAL: Readonly<Record<NivelDeScore, string>> = {
  VERDE: "Desempeño alto",
  AMARILLO: "Desempeño medio",
  ROJO: "Desempeño bajo",
};

/**
 * Las cinco tarjetas: cobros pendientes (saldo de sus facturas no canceladas),
 * cargos pendientes por daños del 10, total a cobrar (sin piso en cero),
 * artículos pendientes (`piezasEnBackorder`) y su valor (`importePorRecibir`,
 * sin IVA). Sin daños conocidos, no hay cargos y el total es lo pendiente.
 */
export function resumenDelInicio(
  ordenes: readonly OrdenCompra[],
  facturas: readonly Pick<FilaDeFactura, "saldo">[],
  danos: readonly DanoDeMercancia[] | undefined,
  proveedorId: string,
): ResumenDelInicio {
  const propias = pedidosDeProveedor(ordenes, proveedorId);
  const cobrosPendientes = sumar(facturas.map((f) => f.saldo));
  const cargos = danos ? cargosDeProveedor(danos, proveedorId).pendiente : undefined;
  return {
    cobrosPendientes,
    ...(cargos === undefined ? {} : { cargos }),
    totalACobrar: sumar([cobrosPendientes, -(cargos ?? 0)]),
    articulosPendientes: piezasEnBackorder(propias).piezas,
    valorPendiente: importePorRecibir(propias),
  };
}

/**
 * Los pedidos abiertos con fecha, agrupados por su fecha de entrega, de la
 * más próxima a la más lejana: las que ya pasaron van primero y marcadas
 * «Atrasada». Tope de cinco días.
 */
export function entregasProgramadas(
  pedidos: readonly FilaDePedido[],
  hoy: FechaISO,
): EntregaProgramada[] {
  const grupos = new Map<FechaISO, EntregaProgramada>();
  for (const pedido of pedidos) {
    const { fecha, tipo } = pedido.entrega;
    if (!pedido.abierto || fecha === null || tipo === "SIN_FECHA") continue;
    const grupo = grupos.get(fecha) ?? {
      fecha,
      tipo,
      atrasada: fecha < hoy,
      pedidos: [],
    };
    grupo.pedidos.push({
      id: pedido.id,
      folio: pedido.folio,
      piezasPendientes: pedido.piezasPendientes,
      retraso: pedido.seguimiento?.retraso ?? 0,
    });
    grupos.set(fecha, grupo);
  }
  return [...grupos.values()]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, TOPE_DIAS_DE_ENTREGA);
}

/** Sus facturas con saldo, las vencidas primero y luego por vencimiento. Tope de cinco. */
export function cobrosProximos(facturas: readonly FilaDeFactura[]): FilaDeFactura[] {
  const rango = (f: FilaDeFactura) => (f.estado === "VENCIDA" ? 0 : 1);
  return facturas
    .filter((f) => f.saldo > 0)
    .sort(
      (a, b) =>
        rango(a) - rango(b) ||
        (a.fechaVencimiento ?? "9999-12-31").localeCompare(
          b.fechaVencimiento ?? "9999-12-31",
        ),
    )
    .slice(0, TOPE_COBROS_PROXIMOS);
}

/**
 * El scorecard del proveedor sin la clase ni el precio contra lista
 * (decisión 10). La tasa de daños sin dato se rotula «Sin dato», nunca 0 %.
 */
export function scorecardPropio(
  scorecards: readonly ScorecardDeProveedor[],
  proveedorId: string,
): VistaDeScorecard | undefined {
  const propio = scorecards.find((s) => s.proveedorId === proveedorId);
  if (!propio) {
    return undefined;
  }
  return {
    score: propio.score,
    nivel: propio.nivel,
    puntualidad: propio.puntualidad,
    cumplimiento: propio.cumplimiento,
    tasaDeDanos: propio.tasaDeDanos,
    textoTasaDeDanos:
      propio.tasaDeDanos === null ? "Sin dato" : formatPorcentaje(propio.tasaDeDanos),
    merma: propio.merma,
    tolerancia: propio.tolerancia,
    alertas: [...propio.alertas],
  };
}
