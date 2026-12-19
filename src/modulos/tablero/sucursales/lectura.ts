import { repoOrdenes, montoDeOrden } from "@/modulos/mantenimiento";
import { costoDeTrasladosPorSucursal } from "@/modulos/logistica";
import { coberturaDeCapacitacion, costoDePersonalPorSucursal } from "@/modulos/personal";
import {
  repoFacturasVenta,
  repoVentasHistoricas,
  resumenDeVentas,
  vendedoresDeSucursal,
  ventasPorVendedor,
} from "@/modulos/ventas";
import { sumar } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { FechaISO } from "@/nucleo/tipos";

import { parametrosDeTablero } from "../datos/parametros";
import type { FiltroReporte } from "../reportes/tipos";
import {
  SOLUCION_FUENTE_DE_COSTO,
  comparativoDeSucursales,
  insightsDeSucursales,
  type CoberturaDeSucursal,
  type EntradaDeSucursal,
  type FilaDeSucursal,
  type FuenteDeCosto,
  type InsightDeSucursal,
} from "./agregados";

/** Días de la ventana móvil del comparativo, contando `hoy`. */
export const DIAS_DEL_COMPARATIVO = 30;

/*
 * Lectura del comparativo por sucursal (decisiones 5 y 6 del sub-plan 17 del
 * catálogo 88; la ventana es la decisión 1 del 21b: los últimos 30 días, no el
 * mes anterior, para que la utilidad no dependa del día del mes). Lee todas las sucursales con `listarTodas`: el comparativo no
 * depende de la sucursal activa. Cada costo sale de su dueño solo si su
 * solución está prendida; apagada, la fuente vale `null` y nada lanza.
 */

export interface Comparativo {
  /** Los últimos 30 días, hasta hoy. */
  periodo: FiltroReporte;
  ventaMinima: number;
  filas: FilaDeSucursal[];
  insights: InsightDeSucursal[];
}

type PorSucursal = Readonly<Record<string, number>>;

function deSucursal<T extends { sucursalId: string }>(
  filas: readonly T[],
  sucursalId: string,
): T[] {
  return filas.filter((fila) => fila.sucursalId === sucursalId);
}

/** Suma de las órdenes finalizadas en el periodo, por sucursal. */
async function costoDeMantenimientoPorSucursal(
  periodo: FiltroReporte,
): Promise<PorSucursal> {
  const porSucursal: Record<string, number> = {};
  for (const orden of await repoOrdenes.listarTodas()) {
    if (
      orden.estatus !== "FINALIZADA" ||
      orden.fechaFin === undefined ||
      orden.fechaFin < periodo.desde ||
      orden.fechaFin > periodo.hasta
    ) {
      continue;
    }
    porSucursal[orden.sucursalId] = sumar([
      porSucursal[orden.sucursalId] ?? 0,
      montoDeOrden(orden),
    ]);
  }
  return porSucursal;
}

/** El costo de una fuente por sucursal, o `null` si su solución está apagada. */
async function leerFuente(
  fuente: FuenteDeCosto,
  lector: () => Promise<PorSucursal>,
): Promise<PorSucursal | null> {
  return (await solucionPrendida(SOLUCION_FUENTE_DE_COSTO[fuente])) ? lector() : null;
}

async function costosPorFuente(
  periodo: FiltroReporte,
): Promise<Record<FuenteDeCosto, PorSucursal | null>> {
  const [personal, traslados, mantenimiento] = await Promise.all([
    leerFuente("personal", costoDePersonalPorSucursal),
    leerFuente("traslados", () =>
      costoDeTrasladosPorSucursal(periodo.desde, periodo.hasta),
    ),
    leerFuente("mantenimiento", () => costoDeMantenimientoPorSucursal(periodo)),
  ]);
  return { personal, traslados, mantenimiento };
}

/** Cobertura de capacitación de cada sucursal, o `null` con `personal` apagado. */
async function coberturaPorSucursal(
  sucursalIds: readonly string[],
): Promise<Record<string, CoberturaDeSucursal> | null> {
  if (!(await solucionPrendida(SOLUCION_FUENTE_DE_COSTO.personal))) return null;
  const coberturas = await Promise.all(sucursalIds.map(coberturaDeCapacitacion));
  return Object.fromEntries(sucursalIds.map((id, i) => [id, coberturas[i]]));
}

/**
 * El comparativo de los últimos 30 días: una entrada por sucursal activa
 * con su venta (`resumenDeVentas` sobre sus facturas e historial), la venta
 * de cada vendedor activo y el costo de cada fuente prendida; una sucursal
 * sin llave en una fuente prendida vale 0.
 */
export async function leerComparativo(hoy: FechaISO): Promise<Comparativo> {
  const periodo: FiltroReporte = {
    desde: sumarDias(hoy, 1 - DIAS_DEL_COMPARATIVO),
    hasta: hoy,
  };
  const [sucursales, usuarios, facturas, historicas, parametros, costos] =
    await Promise.all([
      repoSucursales.listarTodas(),
      repoUsuarios.listarTodas(),
      repoFacturasVenta.listarTodas(),
      repoVentasHistoricas.listarTodas(),
      parametrosDeTablero(),
      costosPorFuente(periodo),
    ]);
  const activas = sucursales.filter((s) => s.activa);
  const cobertura = await coberturaPorSucursal(activas.map((s) => s.id));

  const entradas = activas.map((sucursal): EntradaDeSucursal => {
    const suyas = deSucursal(facturas, sucursal.id);
    const suHistorial = deSucursal(historicas, sucursal.id);
    const porVendedor = new Map(
      ventasPorVendedor(suyas, suHistorial, periodo.desde, periodo.hasta).map((v) => [
        v.vendedorId,
        v.total,
      ]),
    );
    const costoDe = (fuente: FuenteDeCosto): number | null => {
      const fuenteLeida = costos[fuente];
      return fuenteLeida === null ? null : (fuenteLeida[sucursal.id] ?? 0);
    };
    return {
      id: sucursal.id,
      nombre: sucursal.nombre,
      venta: resumenDeVentas(suyas, suHistorial, periodo.desde, periodo.hasta).total,
      costos: {
        personal: costoDe("personal"),
        traslados: costoDe("traslados"),
        mantenimiento: costoDe("mantenimiento"),
      },
      plazas: vendedoresDeSucursal(usuarios, sucursal.id).map((vendedor) => ({
        vendedorId: vendedor.id,
        nombre: vendedor.nombre,
        venta: porVendedor.get(vendedor.id) ?? 0,
      })),
    };
  });

  const filas = comparativoDeSucursales(entradas, parametros.ventaMinimaFuncional);
  return {
    periodo,
    ventaMinima: parametros.ventaMinimaFuncional,
    filas,
    insights: insightsDeSucursales({ filas, cobertura }),
  };
}
