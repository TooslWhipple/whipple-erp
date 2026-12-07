import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";

import { esAfectable } from "./cuentas";
import type {
  CuentaContable,
  EstadoPoliza,
  MovimientoPoliza,
  OrigenPoliza,
  TipoPoliza,
} from "./tipos";

export const TIPOS_POLIZA: readonly TipoPoliza[] = ["INGRESO", "EGRESO", "DIARIO"];

export const ETIQUETA_TIPO_POLIZA: Record<TipoPoliza, string> = {
  INGRESO: "Ingreso",
  EGRESO: "Egreso",
  DIARIO: "Diario",
};

/** Prefijo del folio según el tipo (decisión 3). */
export const PREFIJO_FOLIO_POLIZA: Record<TipoPoliza, string> = {
  INGRESO: "I",
  EGRESO: "E",
  DIARIO: "D",
};

export const ETIQUETA_ESTADO_POLIZA: Record<EstadoPoliza, string> = {
  BORRADOR: "Borrador",
  APLICADA: "Aplicada",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_POLIZA: Record<EstadoPoliza, TonoChip> = {
  BORRADOR: "morado",
  APLICADA: "verde",
  CANCELADA: "neutro",
};

export const ETIQUETA_ORIGEN_POLIZA: Record<OrigenPoliza, string> = {
  MANUAL: "Manual",
  AUTOMATICA: "Automática",
  SEMILLA: "Sembrada",
};

/** Diferencia máxima, en pesos, que todavía se considera cuadre (menos de un centavo). */
const TOLERANCIA = 0.005;

export interface TotalesPoliza {
  cargos: number;
  abonos: number;
  /** Cargos − abonos: cero si cuadra. */
  diferencia: number;
}

export function totalesDePoliza(poliza: {
  movimientos: readonly MovimientoPoliza[];
}): TotalesPoliza {
  const cargos = sumar(poliza.movimientos.map((movimiento) => movimiento.cargo));
  const abonos = sumar(poliza.movimientos.map((movimiento) => movimiento.abono));
  return { cargos, abonos, diferencia: redondearCentavos(cargos - abonos) };
}

/** La suma de cargos es igual a la de abonos, con tolerancia de un centavo. */
export function estaCuadrada(poliza: {
  movimientos: readonly MovimientoPoliza[];
}): boolean {
  return Math.abs(totalesDePoliza(poliza).diferencia) < TOLERANCIA;
}

function importeValido(importe: number): boolean {
  return Number.isFinite(importe) && importe >= 0;
}

/**
 * Lo que exige guardar un borrador: al menos un movimiento; cada uno con
 * cargo o abono (no los dos, no ninguno) y una cuenta existente, activa y
 * afectable. No exige que cuadre.
 */
export function erroresDeMovimientos(
  poliza: { movimientos: readonly MovimientoPoliza[] },
  cuentas: readonly CuentaContable[],
): string[] {
  if (poliza.movimientos.length === 0) {
    return ["Agrega al menos un movimiento."];
  }
  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const errores: string[] = [];
  poliza.movimientos.forEach((movimiento, indice) => {
    const renglon = `Renglón ${indice + 1}`;
    const cuenta = porId.get(movimiento.cuentaId);
    if (!cuenta) {
      errores.push(`${renglon}: elige una cuenta del catálogo.`);
    } else if (!cuenta.activa) {
      errores.push(`${renglon}: la cuenta ${cuenta.codigo} está inactiva.`);
    } else if (!esAfectable(cuenta, cuentas)) {
      errores.push(
        `${renglon}: la cuenta ${cuenta.codigo} es agrupadora; usa una de sus subcuentas.`,
      );
    }
    if (!importeValido(movimiento.cargo) || !importeValido(movimiento.abono)) {
      errores.push(`${renglon}: los importes no pueden ser negativos.`);
    } else if (movimiento.cargo > 0 && movimiento.abono > 0) {
      errores.push(`${renglon}: lleva cargo o abono, no los dos.`);
    } else if (movimiento.cargo === 0 && movimiento.abono === 0) {
      errores.push(`${renglon}: escribe el cargo o el abono.`);
    }
  });
  return errores;
}

/** Lo que exige aplicar: lo del borrador, al menos dos movimientos y que cuadre. */
export function erroresDePoliza(
  poliza: { movimientos: readonly MovimientoPoliza[] },
  cuentas: readonly CuentaContable[],
): string[] {
  const errores = erroresDeMovimientos(poliza, cuentas);
  if (poliza.movimientos.length === 1) {
    errores.push("Una póliza aplicada lleva al menos dos movimientos.");
  }
  if (poliza.movimientos.length > 0 && !estaCuadrada(poliza)) {
    errores.push("Los cargos y los abonos no suman lo mismo.");
  }
  return errores;
}
