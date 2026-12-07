import { sumar } from "@/nucleo/dinero";
import { finDeMes, inicioDeMes, mesDe, sumarMeses } from "@/nucleo/fechas";
import { formatMesAnio, formatPorcentaje } from "@/nucleo/formato";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  anioDe,
  metaDelEquipo,
  resumenDeVentas,
  ritmoContraMeta,
  ticketPromedio,
  variacion,
  ventasPorMes,
  ventasPorVendedor,
  type FacturaDeReporte,
  type HistoricaDeReporte,
} from "../dominio/reportes";
import type { MetaVendedor } from "../dominio/tipos";

type Metas = readonly Pick<MetaVendedor, "vendedorId" | "anio" | "metaMensual">[];
type Vendedores = readonly Pick<
  Usuario,
  "id" | "nombre" | "activo" | "esVendedor" | "sucursalId"
>[];

/**
 * Ritmo de un vendedor contra su meta, como fracción; `null` sin meta (o con
 * meta 0), sin llamar a `ritmoContraMeta`, para mostrar "Sin meta".
 */
export function ritmoDeVendedor(venta: number, meta: number | undefined): number | null {
  if (meta === undefined || meta <= 0) {
    return null;
  }
  return ritmoContraMeta(venta, meta);
}

/** Meta mensual de un vendedor en un año; `undefined` si no tiene. */
export function metaDe(
  metas: Metas,
  vendedorId: string,
  anio: number,
): number | undefined {
  return metas.find((m) => m.vendedorId === vendedorId && m.anio === anio)?.metaMensual;
}

export interface Periodo {
  desde: FechaISO;
  hasta: FechaISO;
}

/** El mes de `hoy` y el mes anterior completo. */
export function periodosDelMes(hoy: FechaISO): { actual: Periodo; anterior: Periodo } {
  const inicioAnterior = sumarMeses(inicioDeMes(hoy), -1);
  return {
    actual: { desde: inicioDeMes(hoy), hasta: finDeMes(hoy) },
    anterior: { desde: inicioAnterior, hasta: finDeMes(inicioAnterior) },
  };
}

/** Delta de un indicador: flecha y tono según el signo de la variación. */
export function deltaDe(
  cambio: number,
  contra: string,
): {
  texto: string;
  direccion: "sube" | "baja";
  tono: "positivo" | "peligro" | "neutro";
} {
  return {
    texto: `${formatPorcentaje(Math.abs(cambio), 1)} ${contra}`,
    direccion: cambio < 0 ? "baja" : "sube",
    tono: cambio > 0 ? "positivo" : cambio < 0 ? "peligro" : "neutro",
  };
}

export interface IndicadorEquipo {
  actual: number;
  anterior: number;
  variacion: number;
}

export interface KpisEquipo {
  ventas: IndicadorEquipo;
  vendedoresConVenta: IndicadorEquipo;
  clientesAtendidos: IndicadorEquipo;
  ticketPromedio: IndicadorEquipo;
}

function indicador(actual: number, anterior: number): IndicadorEquipo {
  return { actual, anterior, variacion: variacion(actual, anterior) };
}

/** Indicadores del mes contra el mes anterior. */
export function kpisEquipo(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  hoy: FechaISO,
): KpisEquipo {
  const { actual, anterior } = periodosDelMes(hoy);
  const ahora = resumenDeVentas(facturas, historicas, actual.desde, actual.hasta);
  const antes = resumenDeVentas(facturas, historicas, anterior.desde, anterior.hasta);
  return {
    ventas: indicador(ahora.total, antes.total),
    vendedoresConVenta: indicador(ahora.vendedores, antes.vendedores),
    clientesAtendidos: indicador(ahora.clientes, antes.clientes),
    ticketPromedio: indicador(
      ticketPromedio(ahora.total, ahora.facturas),
      ticketPromedio(antes.total, antes.facturas),
    ),
  };
}

/** Venta del mes del equipo contra la meta del equipo de la sucursal (decisión 1). */
export function ritmoDelEquipo(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  metas: Metas,
  usuarios: Vendedores,
  hoy: FechaISO,
  sucursalId: string | null,
): { venta: number; meta: number; ritmo: number | null } {
  const { actual } = periodosDelMes(hoy);
  const venta = resumenDeVentas(facturas, historicas, actual.desde, actual.hasta).total;
  const meta = metaDelEquipo(metas, usuarios, anioDe(hoy), sucursalId);
  return { venta, meta, ritmo: ritmoDeVendedor(venta, meta) };
}

export interface FilaDesempeno {
  vendedorId: string;
  nombre: string;
  venta: number;
  /** Meta del periodo: la mensual por los meses que abarca; `undefined` sin meta. */
  meta: number | undefined;
  ritmo: number | null;
  facturas: number;
  ticket: number;
}

function mesesEntre(desde: FechaISO, hasta: FechaISO): number {
  const [anioDesde, mesDesde] = mesDe(desde).split("-").map(Number);
  const [anioHasta, mesHasta] = mesDe(hasta).split("-").map(Number);
  return (anioHasta - anioDesde) * 12 + (mesHasta - mesDesde) + 1;
}

/**
 * Desempeño de cada vendedor en el periodo: venta (historial y facturas, sin
 * duplicar un mes), meta, ritmo, facturas y ticket promedio.
 */
export function tablaDesempeno(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  metas: Metas,
  vendedores: Vendedores,
  periodo: Periodo,
): FilaDesempeno[] {
  const ventas = new Map(
    ventasPorVendedor(facturas, historicas, periodo.desde, periodo.hasta).map((v) => [
      v.vendedorId,
      v,
    ]),
  );
  const meses = mesesEntre(periodo.desde, periodo.hasta);
  const anio = anioDe(periodo.hasta);
  return vendedores
    .map((vendedor) => {
      const fila = ventas.get(vendedor.id);
      const venta = fila?.total ?? 0;
      const cuantas = fila?.facturas ?? 0;
      const mensual = metaDe(metas, vendedor.id, anio);
      const meta = mensual === undefined ? undefined : sumar([mensual * meses]);
      return {
        vendedorId: vendedor.id,
        nombre: vendedor.nombre,
        venta,
        meta,
        ritmo: ritmoDeVendedor(venta, meta),
        facturas: cuantas,
        ticket: ticketPromedio(venta, cuantas),
      };
    })
    .sort((a, b) => b.venta - a.venta || a.nombre.localeCompare(b.nombre));
}

/** Venta mensual del año por vendedor, una fila por mes, para la gráfica de líneas. */
export function serieMensualPorVendedor(
  facturas: readonly FacturaDeReporte[],
  historicas: readonly HistoricaDeReporte[],
  vendedores: readonly Pick<Usuario, "id">[],
  anio: number,
): Record<string, string | number>[] {
  const porVendedor = vendedores.map((vendedor) => ({
    id: vendedor.id,
    meses: ventasPorMes(
      facturas.filter((f) => f.vendedorId === vendedor.id),
      historicas.filter((h) => h.vendedorId === vendedor.id),
      anio,
    ),
  }));
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${anio}-${String(i + 1).padStart(2, "0")}`;
    return {
      mes: formatMesAnio(mes),
      ...Object.fromEntries(porVendedor.map((v) => [v.id, v.meses[i].total])),
    };
  });
}
