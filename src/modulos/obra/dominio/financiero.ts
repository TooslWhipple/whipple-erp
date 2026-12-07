import {
  CLASIFICACIONES_GASTO,
  type Categoria,
  type ClasificacionGasto,
} from "@/modulos/catalogos";
import {
  estadoDeCuenta,
  type CuentaPorCobrar,
  type CuentaPorPagar,
} from "@/modulos/finanzas";
import {
  margenEsperado,
  presupuestoTotal,
  rentabilidadEsperada,
  type Proyecto,
} from "@/modulos/proyectos";
import { sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

/** Presupuesto contra lo pagado y lo comprometido de una clasificación de gasto. */
export interface RenglonFinanciero {
  clasificacion: ClasificacionGasto;
  /** Presupuesto de costo del proyecto, sin IVA. */
  presupuesto: number;
  /** Lo pagado de las cuentas por pagar de esa clasificación. */
  ejercido: number;
  /** El total de esas cuentas por pagar (pagado o no). */
  comprometido: number;
}

/** Tablero financiero de un proyecto, a partir de sus cuentas de finanzas. */
export interface ResumenFinanciero {
  /** Valor de venta del proyecto, con IVA. */
  venta: number;
  /** Total de las cuentas por cobrar del proyecto. */
  facturado: number;
  cobrado: number;
  saldoPorCobrar: number;
  /** Saldo de las cuentas por cobrar vencidas a `hoy`. */
  vencidoPorCobrar: number;
  /** Presupuesto total de costo, sin IVA. */
  presupuesto: number;
  /** Pagado de las cuentas por pagar del proyecto. */
  ejercido: number;
  /** Total de las cuentas por pagar del proyecto. */
  comprometido: number;
  porClasificacion: RenglonFinanciero[];
  /** Venta sin IVA menos presupuesto (de la API de proyectos). */
  rentabilidad: number;
  /** Fracción de la rentabilidad sobre la venta sin IVA. */
  margen: number;
  /** Lo cobrado menos lo pagado. */
  flujo: number;
  /** Cuentas del proyecto sin cancelar que quedan fuera por no estar en MXN. */
  fueraDeMoneda: number;
}

/** Clasificación de una cuenta por pagar: la suya, luego la de su categoría y, si no, Otros. */
function clasificacionDe(
  cuenta: CuentaPorPagar,
  categorias: ReadonlyMap<string, Categoria>,
): ClasificacionGasto {
  if (cuenta.clasificacion) return cuenta.clasificacion;
  const categoria = cuenta.categoriaId ? categorias.get(cuenta.categoriaId) : undefined;
  return categoria?.clasificacion ?? "OTROS";
}

/**
 * Resumen financiero del proyecto: considera solo las cuentas con su
 * `proyectoId`, sin cancelar y en MXN, como los indicadores de finanzas; las de
 * otra moneda se cuentan en `fueraDeMoneda`. La rentabilidad y el margen no se
 * recalculan: son los esperados del proyecto (decisión 15 del sub-plan).
 */
export function resumenFinanciero(
  proyecto: Proyecto,
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  categorias: readonly Categoria[],
  hoy: FechaISO,
): ResumenFinanciero {
  const delProyecto = <T extends CuentaPorCobrar | CuentaPorPagar>(
    cuentas: readonly T[],
  ): T[] => cuentas.filter((c) => c.proyectoId === proyecto.id && !c.cancelada);
  const vigentesPorCobrar = delProyecto(cuentasPorCobrar);
  const vigentesPorPagar = delProyecto(cuentasPorPagar);
  const porCobrar = vigentesPorCobrar.filter((c) => c.moneda === "MXN");
  const porPagar = vigentesPorPagar.filter((c) => c.moneda === "MXN");
  const categoriasPorId = new Map(categorias.map((c) => [c.id, c]));

  const porClasificacion = CLASIFICACIONES_GASTO.map((clasificacion) => {
    const cuentas = porPagar.filter(
      (c) => clasificacionDe(c, categoriasPorId) === clasificacion,
    );
    return {
      clasificacion,
      presupuesto: proyecto.presupuesto[clasificacion],
      ejercido: sumar(cuentas.map((c) => c.pagado)),
      comprometido: sumar(cuentas.map((c) => c.total)),
    };
  });

  const cobrado = sumar(porCobrar.map((c) => c.pagado));
  const ejercido = sumar(porPagar.map((c) => c.pagado));
  return {
    venta: proyecto.valorVenta,
    facturado: sumar(porCobrar.map((c) => c.total)),
    cobrado,
    saldoPorCobrar: sumar(porCobrar.map((c) => c.saldo)),
    vencidoPorCobrar: sumar(
      porCobrar.filter((c) => estadoDeCuenta(c, hoy) === "VENCIDA").map((c) => c.saldo),
    ),
    presupuesto: presupuestoTotal(proyecto),
    ejercido,
    comprometido: sumar(porPagar.map((c) => c.total)),
    porClasificacion,
    rentabilidad: rentabilidadEsperada(proyecto),
    margen: margenEsperado(proyecto),
    flujo: sumar([cobrado, -ejercido]),
    fueraDeMoneda:
      vigentesPorCobrar.length +
      vigentesPorPagar.length -
      porCobrar.length -
      porPagar.length,
  };
}
