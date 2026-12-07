import { aCsv } from "@/nucleo/csv";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { finDeMes, mesDe, sumarMeses } from "@/nucleo/fechas";
import { formatMesAnio } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { FilaBalanza } from "../dominio/balanza";
import {
  estadoDeResultados,
  estadoDeResultadosPorMes,
  type BalanceGeneral,
  type EstadoDeResultados,
} from "../dominio/estados";
import {
  ingresosDeOperacion,
  utilidadDeOperacion,
  variacion,
} from "../dominio/indicadores";
import type { ResultadoProyecto } from "../dominio/resultado-por-proyecto";
import type { CuentaContable, Poliza } from "../dominio/tipos";

/*
 * Vista-modelo de Estados financieros: periodo, renglones del estado de
 * resultados, totales de la balanza, serie de 12 meses y los CSV del estado
 * de resultados y del balance (la balanza y el resultado por proyecto se
 * exportan desde su tabla). Todo puro.
 */

export type ModoPeriodo = "MES" | "ACUMULADO";

/** Rango del periodo: el mes elegido o del 1 de enero al fin de ese mes. */
export function periodoDe(
  mes: string,
  modo: ModoPeriodo,
): { desde: FechaISO; hasta: FechaISO } {
  const hasta = finDeMes(`${mes}-01`);
  return { desde: modo === "MES" ? `${mes}-01` : `${mes.slice(0, 4)}-01-01`, hasta };
}

/** Los últimos `cuantos` meses ("AAAA-MM") hasta `mes`, del más antiguo al más reciente. */
export function mesesHasta(mes: string, cuantos: number): string[] {
  return Array.from({ length: cuantos }, (_, indice) =>
    mesDe(sumarMeses(`${mes}-01`, indice - cuantos + 1)),
  );
}

/** El mismo mes del año anterior. */
export function mesDelAnioAnterior(mes: string): string {
  return mesDe(sumarMeses(`${mes}-01`, -12));
}

/** Hay pólizas aplicadas con fecha en ese mes. */
export function hayPolizasEn(polizas: readonly Poliza[], mes: string): boolean {
  return polizas.some(
    (poliza) => poliza.estado === "APLICADA" && mesDe(poliza.fecha) === mes,
  );
}

/* ------------------------------------------------------------ balanza */

export interface TotalesBalanza {
  cargos: number;
  abonos: number;
  cuadra: boolean;
}

/** Totales de la balanza sobre las cuentas afectables (las agrupadoras ya los acumulan). */
export function totalesDeBalanza(filas: readonly FilaBalanza[]): TotalesBalanza {
  const afectables = filas.filter((fila) => fila.nivel === 2);
  const cargos = sumar(afectables.map((fila) => fila.cargos));
  const abonos = sumar(afectables.map((fila) => fila.abonos));
  return { cargos, abonos, cuadra: cargos === abonos };
}

/** Las filas con saldo o movimientos: la balanza no lista cuentas en cero. */
export function filasConMovimiento(filas: readonly FilaBalanza[]): FilaBalanza[] {
  return filas.filter(
    (fila) =>
      fila.saldoInicial !== 0 ||
      fila.cargos !== 0 ||
      fila.abonos !== 0 ||
      fila.saldoFinal !== 0,
  );
}

/* ------------------------------------------------- estado de resultados */

export type ClaveRenglon =
  | "ingresosDeOperacion"
  | "costos"
  | "utilidadBruta"
  | "gastosDeOperacion"
  | "utilidadDeOperacion"
  | "productosFinancieros"
  | "gastosFinancieros"
  | "utilidad";

export type RenglonesResultados = Record<ClaveRenglon, number>;

/** Orden, etiqueta y si es subtotal de cada renglón del estado de resultados. */
export const RENGLONES_RESULTADOS: readonly {
  clave: ClaveRenglon;
  etiqueta: string;
  subtotal: boolean;
}[] = [
  { clave: "ingresosDeOperacion", etiqueta: "Ingresos de operación", subtotal: false },
  { clave: "costos", etiqueta: "Costos", subtotal: false },
  { clave: "utilidadBruta", etiqueta: "Utilidad bruta", subtotal: true },
  { clave: "gastosDeOperacion", etiqueta: "Gastos de operación", subtotal: false },
  { clave: "utilidadDeOperacion", etiqueta: "Utilidad de operación", subtotal: true },
  { clave: "productosFinancieros", etiqueta: "Productos financieros", subtotal: false },
  { clave: "gastosFinancieros", etiqueta: "Gastos financieros", subtotal: false },
  { clave: "utilidad", etiqueta: "Utilidad del periodo", subtotal: true },
];

/**
 * Renglones del estado de resultados: utilidad bruta = ingresos de operación
 * − costos; gastos de operación = gastos − gastos financieros.
 */
export function renglonesDeResultados(
  resultados: EstadoDeResultados,
): RenglonesResultados {
  const ingresos = ingresosDeOperacion(resultados);
  const gastosDeOperacion = redondearCentavos(
    resultados.gastos - resultados.gastosFinancieros,
  );
  return {
    ingresosDeOperacion: ingresos,
    costos: resultados.costos,
    utilidadBruta: redondearCentavos(ingresos - resultados.costos),
    gastosDeOperacion,
    utilidadDeOperacion: utilidadDeOperacion(resultados),
    productosFinancieros: resultados.productosFinancieros,
    gastosFinancieros: resultados.gastosFinancieros,
    utilidad: resultados.utilidad,
  };
}

export interface FilaResultados {
  clave: ClaveRenglon;
  etiqueta: string;
  subtotal: boolean;
  delMes: number;
  acumulado: number;
  /** `null`: sin comparativo (no hay pólizas en el mismo mes del año anterior). */
  variacion: { absoluta: number; porcentual: number } | null;
}

/** El estado de resultados del mes y acumulado del año, con la variación del mes. */
export function estadoDeResultadosComparado(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  mes: string,
): { filas: FilaResultados[]; conComparativo: boolean } {
  const delMes = periodoDe(mes, "MES");
  const acumulado = periodoDe(mes, "ACUMULADO");
  const mesPrevio = mesDelAnioAnterior(mes);
  const conComparativo = hayPolizasEn(polizas, mesPrevio);
  const actual = renglonesDeResultados(
    estadoDeResultados(polizas, cuentas, delMes.desde, delMes.hasta),
  );
  const delAnio = renglonesDeResultados(
    estadoDeResultados(polizas, cuentas, acumulado.desde, acumulado.hasta),
  );
  const previoPeriodo = periodoDe(mesPrevio, "MES");
  const previo = conComparativo
    ? renglonesDeResultados(
        estadoDeResultados(polizas, cuentas, previoPeriodo.desde, previoPeriodo.hasta),
      )
    : null;
  return {
    conComparativo,
    filas: RENGLONES_RESULTADOS.map((renglon) => ({
      ...renglon,
      delMes: actual[renglon.clave],
      acumulado: delAnio[renglon.clave],
      variacion: previo ? variacion(actual[renglon.clave], previo[renglon.clave]) : null,
    })),
  };
}

/** Ingresos, costos y gastos, y utilidad de los 12 meses que terminan en `mes`, para la gráfica. */
export function serieDeResultados(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  mes: string,
): { mes: string; ingresos: number; egresos: number; utilidad: number }[] {
  return estadoDeResultadosPorMes(polizas, cuentas, mesesHasta(mes, 12)).map((fila) => ({
    mes: formatMesAnio(fila.mes),
    ingresos: fila.ingresos,
    egresos: sumar([fila.costos, fila.gastos]),
    utilidad: fila.utilidad,
  }));
}

/* ---------------------------------------------------- resultado por proyecto */

export function totalesPorProyecto(
  renglones: readonly ResultadoProyecto[],
): Pick<
  ResultadoProyecto,
  "ingreso" | "egreso" | "utilidad" | "margen" | "cobrado" | "pagado"
> {
  const ingreso = sumar(renglones.map((r) => r.ingreso));
  const egreso = sumar(renglones.map((r) => r.egreso));
  const utilidad = redondearCentavos(ingreso - egreso);
  return {
    ingreso,
    egreso,
    utilidad,
    margen: ingreso === 0 ? 0 : utilidad / ingreso,
    cobrado: sumar(renglones.map((r) => r.cobrado)),
    pagado: sumar(renglones.map((r) => r.pagado)),
  };
}

/* ---------------------------------------------------------------- CSV */

export function csvResultados(filas: readonly FilaResultados[]): string {
  return aCsv(
    ["Renglón", "Del mes", "Acumulado del año", "Variación", "Variación (fracción)"],
    filas.map((fila) => [
      fila.etiqueta,
      fila.delMes,
      fila.acumulado,
      fila.variacion ? fila.variacion.absoluta : "",
      fila.variacion ? fila.variacion.porcentual : "",
    ]),
  );
}

export function csvBalance(balance: BalanceGeneral): string {
  const filas: (string | number)[][] = [];
  for (const [lado, datos] of [
    ["Activo", balance.activo],
    ["Pasivo", balance.pasivo],
    ["Capital", balance.capital],
  ] as const) {
    for (const rubro of datos.rubros) {
      for (const renglon of rubro.cuentas) {
        filas.push([
          lado,
          rubro.etiqueta,
          renglon.cuenta.codigo,
          renglon.cuenta.nombre,
          renglon.saldo,
        ]);
      }
    }
  }
  filas.push([
    "Capital",
    "Resultados",
    "",
    "Resultado de ejercicios anteriores",
    balance.resultadoEjerciciosAnteriores,
  ]);
  filas.push([
    "Capital",
    "Resultados",
    "",
    "Resultado del ejercicio",
    balance.resultadoDelEjercicio,
  ]);
  return aCsv(["Lado", "Rubro", "Código", "Cuenta", "Saldo"], filas);
}
