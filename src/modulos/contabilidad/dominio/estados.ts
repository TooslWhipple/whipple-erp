import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { finDeMes, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { sumasPorCuenta, type SumasCuenta } from "./balanza";
import { ETIQUETA_RUBRO, RUBROS_DE_TIPO, marcaDe } from "./cuentas";
import type {
  CuentaContable,
  MarcaIndicador,
  Poliza,
  RubroCuenta,
  TipoCuenta,
} from "./tipos";

/*
 * Estados financieros sobre las pólizas aplicadas (las de borrador y las
 * canceladas no cuentan). El resultado no se cierra con póliza: se calcula y
 * se presenta en el capital (decisión 6).
 */

/** Forma del contrato C6, con los financieros del periodo. */
export interface EstadoDeResultados {
  /** Incluye los productos financieros. */
  ingresos: number;
  costos: number;
  /** Incluye los gastos financieros. */
  gastos: number;
  /** ingresos − costos − gastos. */
  utilidad: number;
  productosFinancieros: number;
  gastosFinancieros: number;
}

/** Importe de una cuenta de resultados con el signo de su tipo (no de su naturaleza). */
function importeDeResultados(tipo: TipoCuenta, sumas: SumasCuenta): number {
  return tipo === "INGRESO" ? sumas.abonos - sumas.cargos : sumas.cargos - sumas.abonos;
}

function resultadosDeSumas(
  sumas: ReadonlyMap<string, SumasCuenta>,
  cuentas: readonly CuentaContable[],
): EstadoDeResultados {
  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const ingresos: number[] = [];
  const costos: number[] = [];
  const gastos: number[] = [];
  const productosFinancieros: number[] = [];
  const gastosFinancieros: number[] = [];
  for (const [cuentaId, sumasCuenta] of sumas) {
    const cuenta = porId.get(cuentaId);
    if (!cuenta) {
      continue;
    }
    const importe = importeDeResultados(cuenta.tipo, sumasCuenta);
    const marca = marcaDe(cuenta, porId);
    if (cuenta.tipo === "INGRESO") {
      ingresos.push(importe);
      if (marca === "PRODUCTOS_FINANCIEROS") productosFinancieros.push(importe);
    } else if (cuenta.tipo === "COSTO") {
      costos.push(importe);
    } else if (cuenta.tipo === "GASTO") {
      gastos.push(importe);
      if (marca === "GASTOS_FINANCIEROS") gastosFinancieros.push(importe);
    }
  }
  const totalIngresos = sumar(ingresos);
  const totalCostos = sumar(costos);
  const totalGastos = sumar(gastos);
  return {
    ingresos: totalIngresos,
    costos: totalCostos,
    gastos: totalGastos,
    utilidad: redondearCentavos(totalIngresos - totalCostos - totalGastos),
    productosFinancieros: sumar(productosFinancieros),
    gastosFinancieros: sumar(gastosFinancieros),
  };
}

/** Estado de resultados de las pólizas aplicadas con fecha en [`desde`, `hasta`]. */
export function estadoDeResultados(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  desde: FechaISO,
  hasta: FechaISO,
): EstadoDeResultados {
  return resultadosDeSumas(sumasPorCuenta(polizas, desde, hasta), cuentas);
}

/** El estado de resultados de cada mes ("AAAA-MM"), en el orden recibido. */
export function estadoDeResultadosPorMes(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  meses: readonly string[],
): ({ mes: string } & EstadoDeResultados)[] {
  return meses.map((mes) => ({
    mes,
    ...estadoDeResultados(polizas, cuentas, `${mes}-01`, finDeMes(`${mes}-01`)),
  }));
}

export interface RenglonBalance {
  cuenta: CuentaContable;
  saldo: number;
}

export interface RubroBalance {
  rubro: RubroCuenta;
  etiqueta: string;
  total: number;
  cuentas: RenglonBalance[];
}

export interface LadoBalance {
  rubros: RubroBalance[];
  total: number;
}

export interface BalanceGeneral {
  fecha: FechaISO;
  activo: LadoBalance;
  pasivo: LadoBalance;
  /** Solo las cuentas de capital, sin los resultados. */
  capital: LadoBalance;
  /** Utilidad de lo aplicado antes del 1 de enero del año de la fecha. */
  resultadoEjerciciosAnteriores: number;
  /** Utilidad del 1 de enero a la fecha. */
  resultadoDelEjercicio: number;
  /** Capital más los dos resultados. */
  capitalContable: number;
  pasivoMasCapital: number;
  /** Activo − (pasivo + capital + resultados): cero si cuadra. */
  diferencia: number;
  cuadra: boolean;
}

/** Lado del balance de cada tipo y el signo con que suma: el activo es deudor. */
const LADO_DE_TIPO: Partial<Record<TipoCuenta, "activo" | "pasivo" | "capital">> = {
  ACTIVO: "activo",
  PASIVO: "pasivo",
  CAPITAL: "capital",
};

/** El rubro de la cuenta; si no corresponde a su tipo, el primero de su tipo. */
function rubroDe(cuenta: CuentaContable): RubroCuenta {
  const validos = RUBROS_DE_TIPO[cuenta.tipo];
  return validos.includes(cuenta.rubro) ? cuenta.rubro : validos[0];
}

function saldoDeBalance(cuenta: CuentaContable, sumas: SumasCuenta): number {
  return redondearCentavos(
    cuenta.tipo === "ACTIVO" ? sumas.cargos - sumas.abonos : sumas.abonos - sumas.cargos,
  );
}

function armarLado(
  renglones: readonly { rubro: RubroCuenta; renglon: RenglonBalance }[],
  rubros: readonly RubroCuenta[],
): LadoBalance {
  const porRubro = rubros.map((rubro): RubroBalance => {
    const cuentas = renglones
      .filter((item) => item.rubro === rubro)
      .map((item) => item.renglon)
      .sort((a, b) =>
        a.cuenta.codigo.localeCompare(b.cuenta.codigo, "es-MX", { numeric: true }),
      );
    return {
      rubro,
      etiqueta: ETIQUETA_RUBRO[rubro],
      total: sumar(cuentas.map((renglon) => renglon.saldo)),
      cuentas,
    };
  });
  return { rubros: porRubro, total: sumar(porRubro.map((rubro) => rubro.total)) };
}

/** Tolerancia del cuadre del balance: menos de un centavo. */
const TOLERANCIA = 0.005;

/**
 * Balance general a la fecha: activo; pasivo; capital con el resultado de
 * ejercicios anteriores y el del ejercicio; y la comprobación
 * activo = pasivo + capital + resultados.
 */
export function balanceGeneral(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  fecha: FechaISO,
): BalanceGeneral {
  const sumas = sumasPorCuenta(polizas, null, fecha);
  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const renglones: Record<
    "activo" | "pasivo" | "capital",
    { rubro: RubroCuenta; renglon: RenglonBalance }[]
  > = {
    activo: [],
    pasivo: [],
    capital: [],
  };
  for (const [cuentaId, sumasCuenta] of sumas) {
    const cuenta = porId.get(cuentaId);
    const lado = cuenta ? LADO_DE_TIPO[cuenta.tipo] : undefined;
    if (!cuenta || !lado) {
      continue;
    }
    const saldo = saldoDeBalance(cuenta, sumasCuenta);
    if (saldo !== 0) {
      renglones[lado].push({ rubro: rubroDe(cuenta), renglon: { cuenta, saldo } });
    }
  }

  const activo = armarLado(renglones.activo, RUBROS_DE_TIPO.ACTIVO);
  const pasivo = armarLado(renglones.pasivo, RUBROS_DE_TIPO.PASIVO);
  const capital = armarLado(renglones.capital, RUBROS_DE_TIPO.CAPITAL);

  const inicioDelAnio = `${fecha.slice(0, 4)}-01-01`;
  const resultadoEjerciciosAnteriores = resultadosDeSumas(
    sumasPorCuenta(polizas, null, sumarDias(inicioDelAnio, -1)),
    cuentas,
  ).utilidad;
  const resultadoDelEjercicio = resultadosDeSumas(
    sumasPorCuenta(polizas, inicioDelAnio, fecha),
    cuentas,
  ).utilidad;
  const capitalContable = sumar([
    capital.total,
    resultadoEjerciciosAnteriores,
    resultadoDelEjercicio,
  ]);
  const pasivoMasCapital = sumar([pasivo.total, capitalContable]);
  const diferencia = redondearCentavos(activo.total - pasivoMasCapital);

  return {
    fecha,
    activo,
    pasivo,
    capital,
    resultadoEjerciciosAnteriores,
    resultadoDelEjercicio,
    capitalContable,
    pasivoMasCapital,
    diferencia,
    cuadra: Math.abs(diferencia) < TOLERANCIA,
  };
}

/** Saldos de balance a la fecha que usan los indicadores financieros. */
export interface SaldosIndicadores {
  activoCirculante: number;
  activoNoCirculante: number;
  pasivoCortoPlazo: number;
  pasivoLargoPlazo: number;
  /** Capital con el resultado de ejercicios anteriores y el del ejercicio. */
  capital: number;
  bancos: number;
  clientes: number;
  inventario: number;
  anticiposProveedores: number;
  pagosAnticipados: number;
}

function totalDeRubro(lado: LadoBalance, rubro: RubroCuenta): number {
  return lado.rubros.find((item) => item.rubro === rubro)?.total ?? 0;
}

export function saldosParaIndicadores(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  fecha: FechaISO,
): SaldosIndicadores {
  const balance = balanceGeneral(polizas, cuentas, fecha);
  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const conMarca = (marca: MarcaIndicador): number =>
    sumar(
      balance.activo.rubros
        .flatMap((rubro) => rubro.cuentas)
        .filter((renglon) => marcaDe(renglon.cuenta, porId) === marca)
        .map((renglon) => renglon.saldo),
    );
  return {
    activoCirculante: totalDeRubro(balance.activo, "ACTIVO_CIRCULANTE"),
    activoNoCirculante: totalDeRubro(balance.activo, "ACTIVO_NO_CIRCULANTE"),
    pasivoCortoPlazo: totalDeRubro(balance.pasivo, "PASIVO_CORTO_PLAZO"),
    pasivoLargoPlazo: totalDeRubro(balance.pasivo, "PASIVO_LARGO_PLAZO"),
    capital: balance.capitalContable,
    bancos: conMarca("BANCOS"),
    clientes: conMarca("CLIENTES"),
    inventario: conMarca("INVENTARIO"),
    anticiposProveedores: conMarca("ANTICIPOS_PROVEEDORES"),
    pagosAnticipados: conMarca("PAGOS_ANTICIPADOS"),
  };
}
