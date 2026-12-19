import { redondearCentavos } from "@/nucleo/dinero";

import type { EstadoDeResultados, SaldosIndicadores } from "./estados";

/*
 * Indicadores financieros con las fórmulas estándar de indicadores financieros,
 * adaptados a la forma de C6: los productos
 * financieros van dentro de `ingresos` y los gastos financieros dentro de
 * `gastos`. Todo cociente con divisor cero da cero, nunca NaN ni Infinity.
 */

const DIAS_DEL_ANIO = 365;

/** Cociente seguro: cero si el divisor es cero o el resultado no es finito. */
function dividir(dividendo: number, divisor: number): number {
  if (divisor === 0) {
    return 0;
  }
  const cociente = dividendo / divisor;
  return Number.isFinite(cociente) ? cociente : 0;
}

/** utilidad − productos financieros + gastos financieros. */
export function utilidadDeOperacion(resultados: EstadoDeResultados): number {
  return redondearCentavos(
    resultados.utilidad - resultados.productosFinancieros + resultados.gastosFinancieros,
  );
}

/** ingresos − productos financieros. */
export function ingresosDeOperacion(resultados: EstadoDeResultados): number {
  return redondearCentavos(resultados.ingresos - resultados.productosFinancieros);
}

/** utilidad / ingresos. */
export function margenNetoDe(
  resultados: Pick<EstadoDeResultados, "utilidad" | "ingresos">,
): number {
  return dividir(resultados.utilidad, resultados.ingresos);
}

export interface Liquidez {
  /** Activo circulante / pasivo de corto plazo. */
  razonCirculante: number;
  /** (Activo circulante − inventario − pagos anticipados − anticipos) / pasivo de corto plazo. */
  pruebaAcida: number;
  /** Activo circulante − pasivo de corto plazo. */
  capitalDeTrabajo: number;
}

/** Los indicadores de liquidez con los saldos a una fecha. */
export function liquidezDe(saldos: SaldosIndicadores): Liquidez {
  const activoLiquido =
    saldos.activoCirculante -
    saldos.inventario -
    saldos.pagosAnticipados -
    saldos.anticiposProveedores;
  return {
    razonCirculante: dividir(saldos.activoCirculante, saldos.pasivoCortoPlazo),
    pruebaAcida: dividir(activoLiquido, saldos.pasivoCortoPlazo),
    capitalDeTrabajo: redondearCentavos(
      saldos.activoCirculante - saldos.pasivoCortoPlazo,
    ),
  };
}

/** Hay cobro que medir solo con saldo de clientes positivo: con cero o negativo, los días no significan nada. */
export function cobroMedible(saldos: Pick<SaldosIndicadores, "clientes">): boolean {
  return saldos.clientes > 0;
}

export interface IndicadoresFinancieros {
  /** Del mes: utilidad de operación / ingresos de operación. */
  margenOperativo: number;
  /** Del mes: utilidad / ingresos. */
  margenNeto: number;
  razonCirculante: number;
  pruebaAcida: number;
  capitalDeTrabajo: number;
  /** De 12 meses: ingresos / clientes. */
  rotacionCuentasPorCobrar: number;
  /** Cero sin saldo de clientes positivo: no hay cobro que medir (ver `cobroMedible`). */
  diasCuentasPorCobrar: number;
  /** De 12 meses: costos / inventario. */
  rotacionInventarios: number;
  diasInventario: number;
  /** Pasivo total / activo total. */
  razonEndeudamiento: number;
  /** Pasivo total / capital. */
  razonDeuda: number;
  /** De 12 meses: utilidad de operación / gastos financieros. */
  coberturaIntereses: number;
  /** De 12 meses: utilidad / capital. */
  roe: number;
  /** De 12 meses: utilidad / activo total. */
  roa: number;
}

/**
 * Indicadores del mes elegido: los márgenes con el mes; rotaciones, días,
 * cobertura, ROE y ROA con los últimos 12 meses; y los saldos a fin de mes.
 */
export function indicadoresFinancieros(
  resultadosDelMes: EstadoDeResultados,
  resultadosDe12Meses: EstadoDeResultados,
  saldos: SaldosIndicadores,
): IndicadoresFinancieros {
  const activoTotal = saldos.activoCirculante + saldos.activoNoCirculante;
  const pasivoTotal = saldos.pasivoCortoPlazo + saldos.pasivoLargoPlazo;
  const rotacionCuentasPorCobrar = dividir(resultadosDe12Meses.ingresos, saldos.clientes);
  const rotacionInventarios = dividir(resultadosDe12Meses.costos, saldos.inventario);
  return {
    margenOperativo: dividir(
      utilidadDeOperacion(resultadosDelMes),
      ingresosDeOperacion(resultadosDelMes),
    ),
    margenNeto: margenNetoDe(resultadosDelMes),
    ...liquidezDe(saldos),
    rotacionCuentasPorCobrar,
    diasCuentasPorCobrar: cobroMedible(saldos)
      ? dividir(DIAS_DEL_ANIO, rotacionCuentasPorCobrar)
      : 0,
    rotacionInventarios,
    diasInventario: dividir(DIAS_DEL_ANIO, rotacionInventarios),
    razonEndeudamiento: dividir(pasivoTotal, activoTotal),
    razonDeuda: dividir(pasivoTotal, saldos.capital),
    coberturaIntereses: dividir(
      utilidadDeOperacion(resultadosDe12Meses),
      resultadosDe12Meses.gastosFinancieros,
    ),
    roe: dividir(resultadosDe12Meses.utilidad, saldos.capital),
    roa: dividir(resultadosDe12Meses.utilidad, activoTotal),
  };
}

export type NivelRecomendacion = "CRITICO" | "ALERTA" | "SUGERENCIA" | "POSITIVO";

export interface Recomendacion {
  nivel: NivelRecomendacion;
  texto: string;
}

export const ETIQUETA_NIVEL_RECOMENDACION: Record<NivelRecomendacion, string> = {
  CRITICO: "Crítico",
  ALERTA: "Alerta",
  SUGERENCIA: "Sugerencia",
  POSITIVO: "Positivo",
};

export const SIN_RECOMENDACIONES = "Sin recomendaciones específicas para este periodo.";

/** Umbrales de las recomendaciones, como fracciones. */
export const UMBRALES = {
  razonCirculanteBaja: 1.5,
  razonCirculanteAlta: 3,
  pruebaAcidaBaja: 1,
  margenNetoBajo: 0.05,
  margenOperativoAlto: 0.15,
  endeudamientoAlto: 0.6,
  diasCobroAltos: 60,
  roeBajo: 0.1,
  roeAlto: 0.25,
} as const;

/**
 * Recomendaciones según los umbrales, con su nivel. `utilidad` es la del mes.
 * Sin ninguna, una sola: "Sin recomendaciones específicas".
 */
export function recomendaciones(
  indicadores: IndicadoresFinancieros,
  utilidad: number,
): Recomendacion[] {
  const lista: Recomendacion[] = [];
  const agregar = (nivel: NivelRecomendacion, texto: string) =>
    lista.push({ nivel, texto });

  if (indicadores.razonCirculante < UMBRALES.razonCirculanteBaja) {
    agregar(
      "ALERTA",
      "La razón circulante es baja. Mejora la liquidez cobrando antes o reestructurando pasivos.",
    );
  } else if (indicadores.razonCirculante > UMBRALES.razonCirculanteAlta) {
    agregar(
      "SUGERENCIA",
      "La razón circulante es muy alta. Evalúa invertir el excedente para aprovechar el capital.",
    );
  }
  if (indicadores.pruebaAcida < UMBRALES.pruebaAcidaBaja) {
    agregar(
      "ALERTA",
      "La prueba ácida indica un posible problema de liquidez inmediata. Revisa la cobranza.",
    );
  }
  if (indicadores.margenNeto < 0) {
    agregar(
      "CRITICO",
      "El margen neto es negativo. Prioriza reducir costos y mejorar la eficiencia.",
    );
  } else if (indicadores.margenNeto < UMBRALES.margenNetoBajo) {
    agregar(
      "ALERTA",
      "El margen neto es bajo. Analiza la estructura de costos y los precios.",
    );
  }
  if (utilidad > 0 && indicadores.margenOperativo > UMBRALES.margenOperativoAlto) {
    agregar("POSITIVO", "Excelente margen operativo. Mantén la disciplina en costos.");
  }
  if (indicadores.razonEndeudamiento > UMBRALES.endeudamientoAlto) {
    agregar(
      "ALERTA",
      "El endeudamiento es alto. Considera una estrategia para reducir deuda.",
    );
  }
  if (indicadores.diasCuentasPorCobrar > UMBRALES.diasCobroAltos) {
    agregar(
      "ALERTA",
      "Los días de cuentas por cobrar son elevados. Refuerza las políticas de cobranza.",
    );
  }
  if (indicadores.roe > 0 && indicadores.roe < UMBRALES.roeBajo) {
    agregar(
      "SUGERENCIA",
      "El retorno sobre el capital es bajo. Evalúa proyectos con mayor rentabilidad.",
    );
  } else if (indicadores.roe > UMBRALES.roeAlto) {
    agregar("POSITIVO", "Excelente retorno sobre el capital: la empresa genera valor.");
  }
  if (indicadores.capitalDeTrabajo < 0) {
    agregar(
      "CRITICO",
      "El capital de trabajo es negativo. Es una situación que requiere atención inmediata.",
    );
  }
  if (utilidad < 0) {
    agregar(
      "ALERTA",
      "La utilidad del periodo es negativa. Revisa la estrategia comercial y los costos.",
    );
  }
  return lista.length > 0 ? lista : [{ nivel: "POSITIVO", texto: SIN_RECOMENDACIONES }];
}

/**
 * Variación contra el periodo previo: absoluta y porcentual como fracción
 * (sobre |previo|, para no invertir el signo). Cero si no hay previo.
 */
export function variacion(
  actual: number,
  previo: number | undefined,
): { absoluta: number; porcentual: number } {
  if (previo === undefined) {
    return { absoluta: 0, porcentual: 0 };
  }
  const absoluta = redondearCentavos(actual - previo);
  return { absoluta, porcentual: dividir(absoluta, Math.abs(previo)) };
}
