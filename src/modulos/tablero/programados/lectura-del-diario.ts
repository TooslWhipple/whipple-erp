import { kpisCartera, repoCuentasPorCobrar } from "@/modulos/finanzas";
import { indicadoresDeReparto } from "@/modulos/logistica";
import {
  estadoVisibleCotizacion,
  repoCotizaciones,
  repoFacturasVenta,
  repoVentasHistoricas,
  resumenDeVentas,
} from "@/modulos/ventas";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { FechaISO } from "@/nucleo/tipos";

import { SEMANAS_DEL_DIARIO, type EntradaDelDiario } from "./diario";

/*
 * Lectura del reporte diario de dirección (decisiones 12 y 19 del sub-plan
 * 17 del catálogo 88). Lee con `listar`: la sucursal en turno, que en el
 * programador es la sucursal de la corrida. Una fuente apagada da `null` y
 * nada lanza: ventas y cotizaciones con `ventas-y-crm`, entregas con
 * `app-de-reparto` y cartera con `cuentas-por-cobrar-y-pagar`.
 */

/** Los lunes de las últimas ocho semanas, la actual al final. */
function lunesDelDiario(hoy: FechaISO): FechaISO[] {
  const actual = lunesDeSemana(hoy);
  return Array.from({ length: SEMANAS_DEL_DIARIO }, (_, i) =>
    sumarDias(actual, -7 * (SEMANAS_DEL_DIARIO - 1 - i)),
  );
}

async function leerVentas(
  hoy: FechaISO,
): Promise<Pick<EntradaDelDiario, "ventas" | "semanas" | "cotizacionesAbiertas">> {
  if (!(await solucionPrendida("ventas-y-crm"))) {
    return { ventas: null, semanas: null, cotizacionesAbiertas: null };
  }
  const [facturas, historicas, cotizaciones] = await Promise.all([
    repoFacturasVenta.listar(),
    repoVentasHistoricas.listar(),
    repoCotizaciones.listar(),
  ]);
  const venta = (desde: FechaISO, hasta: FechaISO) =>
    resumenDeVentas(facturas, historicas, desde, hasta).total;
  return {
    ventas: {
      ultimaSemana: venta(sumarDias(hoy, -6), hoy),
      semanaAnterior: venta(sumarDias(hoy, -13), sumarDias(hoy, -7)),
    },
    semanas: lunesDelDiario(hoy).map((semana) => ({
      semana,
      total: venta(semana, sumarDias(semana, 6)),
    })),
    cotizacionesAbiertas: cotizaciones.filter(
      (c) => estadoVisibleCotizacion(c, hoy) === "ENVIADA",
    ).length,
  };
}

/** Lo que necesita el diario de la sucursal en turno, a la fecha `hoy`. */
export async function leerEntradaDelDiario(hoy: FechaISO): Promise<EntradaDelDiario> {
  const [ventas, conReparto, conCartera] = await Promise.all([
    leerVentas(hoy),
    solucionPrendida("app-de-reparto"),
    solucionPrendida("cuentas-por-cobrar-y-pagar"),
  ]);
  const [entregas, cuentas] = await Promise.all([
    conReparto ? indicadoresDeReparto(sumarDias(hoy, -6), hoy) : null,
    conCartera ? repoCuentasPorCobrar.listar() : null,
  ]);
  const kpis = cuentas === null ? null : kpisCartera(cuentas, hoy);
  return {
    ...ventas,
    entregas,
    cartera: kpis === null ? null : { saldo: kpis.saldo, vencido: kpis.vencido },
  };
}
