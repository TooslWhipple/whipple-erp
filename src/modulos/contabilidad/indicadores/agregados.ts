import type { TonoChip } from "@/components/shared";
import { fraccionVencida, type KpisCartera } from "@/modulos/finanzas";
import { finDeMes, mesDe } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import {
  estadoDeResultados,
  estadoDeResultadosPorMes,
  saldosParaIndicadores,
  type EstadoDeResultados,
} from "../dominio/estados";
import {
  UMBRALES,
  cobroMedible,
  indicadoresFinancieros,
  liquidezDe,
  margenNetoDe,
  recomendaciones,
  type IndicadoresFinancieros,
  type Liquidez,
  type Recomendacion,
} from "../dominio/indicadores";
import type { CuentaContable, Poliza } from "../dominio/tipos";
import { mesesHasta, periodoDe } from "../estados-financieros/agregados";

/*
 * Reporte ejecutivo mensual (decisión 8), versión hecha pantalla:
 * franjas de resultados y liquidez, resumen ejecutivo con semáforo, liquidez
 * y resultados de los últimos 6 meses, y recomendaciones.
 */

const MESES_HISTORIAL = 6;

/** Cartera vencida desde la que el renglón deja de ser sano: 20 % del saldo por cobrar. */
const CARTERA_VENCIDA_ALTA = 0.2;

export interface RenglonResumen {
  clave:
    | "margenNeto"
    | "pruebaAcida"
    | "roe"
    | "diasCuentasPorCobrar"
    | "endeudamiento"
    | "carteraVencida";
  etiqueta: string;
  valor: string;
  tono: TonoChip;
  estado: string;
  texto: string;
}

export interface LiquidezDelMes extends Liquidez {
  mes: string;
  activoCirculante: number;
  pasivoCortoPlazo: number;
}

export interface ReporteEjecutivo {
  /** El mes que se pidió. */
  mesSolicitado: string;
  /** El mes de las cifras: el pedido o, si no tiene pólizas aplicadas, el último que sí. */
  mes: string;
  /** Las cifras son de otro mes: la hoja dice «Cifras de <mes>». */
  usaOtroMes: boolean;
  /** No hay ninguna póliza aplicada. */
  sinDatos: boolean;
  resultados: {
    utilidadDelMes: number;
    utilidadAcumulada: number;
    ingresosAcumulados: number;
  };
  indicadores: IndicadoresFinancieros;
  resumen: RenglonResumen[];
  liquidez: LiquidezDelMes[];
  historial: ({ mes: string; margenNeto: number } & EstadoDeResultados)[];
  recomendaciones: Recomendacion[];
}

/** Meses con pólizas aplicadas, ordenados. */
function mesesConDatos(polizas: readonly Poliza[]): string[] {
  return [
    ...new Set(
      polizas
        .filter((poliza) => poliza.estado === "APLICADA")
        .map((poliza) => mesDe(poliza.fecha)),
    ),
  ].sort();
}

/** El mes pedido si tiene pólizas aplicadas; si no, el último anterior con pólizas (o el último). */
export function mesConCifras(polizas: readonly Poliza[], mes: string): string | null {
  const meses = mesesConDatos(polizas);
  if (meses.includes(mes)) return mes;
  const anteriores = meses.filter((candidato) => candidato < mes);
  return anteriores.at(-1) ?? meses.at(-1) ?? null;
}

/** `medible` es falso sin saldo de clientes positivo: el cartel de cobro dice «Sin datos». */
function resumenEjecutivo(
  indicadores: IndicadoresFinancieros,
  medible: boolean,
): RenglonResumen[] {
  const { margenNeto, pruebaAcida, roe, diasCuentasPorCobrar, razonEndeudamiento } =
    indicadores;
  return [
    {
      clave: "margenNeto",
      etiqueta: "Margen neto",
      valor: formatPorcentaje(margenNeto),
      ...(margenNeto < 0
        ? { tono: "rojo", estado: "Negativo", texto: "El mes cerró con pérdida." }
        : margenNeto < UMBRALES.margenNetoBajo
          ? { tono: "ambar", estado: "Bajo", texto: "Queda poco de cada peso vendido." }
          : { tono: "verde", estado: "Sano", texto: "La operación deja utilidad." }),
    },
    {
      clave: "pruebaAcida",
      etiqueta: "Prueba ácida",
      valor: formatNumero(pruebaAcida),
      ...(pruebaAcida < UMBRALES.pruebaAcidaBaja
        ? {
            tono: "ambar",
            estado: "Justa",
            texto:
              "Sin inventario ni anticipos no alcanza para el pasivo de corto plazo.",
          }
        : {
            tono: "verde",
            estado: "Suficiente",
            texto: "El activo líquido cubre el pasivo de corto plazo.",
          }),
    },
    {
      clave: "roe",
      etiqueta: "ROE (12 meses)",
      valor: formatPorcentaje(roe),
      ...(roe < 0
        ? {
            tono: "rojo",
            estado: "Negativo",
            texto: "El capital perdió valor en el año.",
          }
        : roe > UMBRALES.roeAlto
          ? {
              tono: "verde",
              estado: "Excelente",
              texto: "El capital rinde por encima de lo esperado.",
            }
          : roe < UMBRALES.roeBajo
            ? { tono: "ambar", estado: "Bajo", texto: "El capital rinde poco." }
            : {
                tono: "azul",
                estado: "Adecuado",
                texto: "El capital rinde en un rango sano.",
              }),
    },
    {
      clave: "diasCuentasPorCobrar",
      etiqueta: "Días de cuentas por cobrar",
      valor: medible ? formatNumero(Math.round(diasCuentasPorCobrar)) : "—",
      ...(!medible
        ? {
            tono: "neutro",
            estado: "Sin datos",
            texto: "Sin saldo de clientes no hay días de cobro que medir.",
          }
        : diasCuentasPorCobrar > UMBRALES.diasCobroAltos
          ? {
              tono: "ambar",
              estado: "Lento",
              texto: "Los clientes tardan más de 60 días en pagar.",
            }
          : {
              tono: "verde",
              estado: "En rango",
              texto: "La cobranza se recupera en menos de 60 días.",
            }),
    },
    {
      clave: "endeudamiento",
      etiqueta: "Endeudamiento",
      valor: formatPorcentaje(razonEndeudamiento),
      ...(razonEndeudamiento > UMBRALES.endeudamientoAlto
        ? {
            tono: "ambar",
            estado: "Alto",
            texto: "Más del 60% del activo está financiado con deuda.",
          }
        : {
            tono: "verde",
            estado: "Controlado",
            texto: "La deuda está en un nivel prudente.",
          }),
    },
  ];
}

/**
 * Renglón «Cartera vencida» al día de hoy: vencido entre saldo por cobrar, sano
 * hasta el 20 %. Sin saldo no hay qué medir. No entra en `reporteEjecutivo`: la
 * cartera no sale de las pólizas.
 */
export function renglonCarteraVencida(
  kpis: Pick<KpisCartera, "saldo" | "vencido">,
): RenglonResumen {
  const vencida = fraccionVencida(kpis);
  const base = { clave: "carteraVencida", etiqueta: "Cartera vencida" } as const;
  if (vencida === undefined) {
    return {
      ...base,
      valor: "—",
      tono: "neutro",
      estado: "Sin datos",
      texto: "Sin saldo por cobrar no hay cartera que medir.",
    };
  }
  return {
    ...base,
    valor: formatPorcentaje(vencida),
    ...(vencida > CARTERA_VENCIDA_ALTA
      ? {
          tono: "ambar",
          estado: "Alta",
          texto: "Más del 20% del saldo por cobrar ya venció. Al día de hoy.",
        }
      : {
          tono: "verde",
          estado: "Sana",
          texto: "Hasta el 20% del saldo por cobrar está vencido. Al día de hoy.",
        }),
  };
}

/**
 * Arma el reporte del mes: márgenes con el mes; rotaciones, cobertura, ROE y
 * ROA con los 12 meses que terminan en él; saldos a fin de mes.
 */
export function reporteEjecutivo(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  mesSolicitado: string,
): ReporteEjecutivo {
  const elegido = mesConCifras(polizas, mesSolicitado);
  const mes = elegido ?? mesSolicitado;
  const delMes = periodoDe(mes, "MES");
  const acumulado = periodoDe(mes, "ACUMULADO");
  const doceMeses = mesesHasta(mes, 12);

  const resultadosDelMes = estadoDeResultados(
    polizas,
    cuentas,
    delMes.desde,
    delMes.hasta,
  );
  const resultadosAcumulados = estadoDeResultados(
    polizas,
    cuentas,
    acumulado.desde,
    acumulado.hasta,
  );
  const resultados12 = estadoDeResultados(
    polizas,
    cuentas,
    `${doceMeses[0]}-01`,
    delMes.hasta,
  );
  const saldos = saldosParaIndicadores(polizas, cuentas, delMes.hasta);
  const indicadores = indicadoresFinancieros(resultadosDelMes, resultados12, saldos);

  const seis = mesesHasta(mes, MESES_HISTORIAL);
  const liquidez = seis.map((cadaMes): LiquidezDelMes => {
    const fin = finDeMes(`${cadaMes}-01`);
    const deMes = saldosParaIndicadores(polizas, cuentas, fin);
    return {
      mes: cadaMes,
      activoCirculante: deMes.activoCirculante,
      pasivoCortoPlazo: deMes.pasivoCortoPlazo,
      ...liquidezDe(deMes),
    };
  });
  const historial = estadoDeResultadosPorMes(polizas, cuentas, seis).map((fila) => ({
    ...fila,
    margenNeto: margenNetoDe(fila),
  }));

  return {
    mesSolicitado,
    mes,
    usaOtroMes: elegido !== null && elegido !== mesSolicitado,
    sinDatos: elegido === null,
    resultados: {
      utilidadDelMes: resultadosDelMes.utilidad,
      utilidadAcumulada: resultadosAcumulados.utilidad,
      ingresosAcumulados: resultadosAcumulados.ingresos,
    },
    indicadores,
    resumen: resumenEjecutivo(indicadores, cobroMedible(saldos)),
    liquidez,
    historial,
    recomendaciones: recomendaciones(indicadores, resultadosDelMes.utilidad),
  };
}
