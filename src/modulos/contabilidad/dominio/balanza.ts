import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { esAfectable } from "./cuentas";
import type { CuentaContable, Naturaleza, Poliza } from "./tipos";

/** Cargos y abonos acumulados de una cuenta en un rango. */
export interface SumasCuenta {
  cargos: number;
  abonos: number;
}

/**
 * Cargos y abonos por cuenta de las pólizas aplicadas con fecha en
 * [`desde`, `hasta`] (`desde` nulo: desde el principio). Las pólizas en
 * borrador o canceladas no cuentan.
 */
export function sumasPorCuenta(
  polizas: readonly Poliza[],
  desde: FechaISO | null,
  hasta: FechaISO,
): Map<string, SumasCuenta> {
  const crudas = new Map<string, { cargos: number[]; abonos: number[] }>();
  for (const poliza of polizas) {
    if (
      poliza.estado !== "APLICADA" ||
      poliza.fecha > hasta ||
      (desde !== null && poliza.fecha < desde)
    ) {
      continue;
    }
    for (const movimiento of poliza.movimientos) {
      const acumulado = crudas.get(movimiento.cuentaId) ?? { cargos: [], abonos: [] };
      acumulado.cargos.push(movimiento.cargo);
      acumulado.abonos.push(movimiento.abono);
      crudas.set(movimiento.cuentaId, acumulado);
    }
  }
  return new Map(
    [...crudas].map(([cuentaId, { cargos, abonos }]) => [
      cuentaId,
      { cargos: sumar(cargos), abonos: sumar(abonos) },
    ]),
  );
}

/** Saldo según la naturaleza: deudora, cargos − abonos; acreedora, abonos − cargos. */
export function saldoSegunNaturaleza(naturaleza: Naturaleza, sumas: SumasCuenta): number {
  return redondearCentavos(
    naturaleza === "DEUDORA" ? sumas.cargos - sumas.abonos : sumas.abonos - sumas.cargos,
  );
}

export interface FilaBalanza {
  cuenta: CuentaContable;
  /** 1: agrupadora (acumula a sus subcuentas); 2: afectable. */
  nivel: 1 | 2;
  saldoInicial: number;
  cargos: number;
  abonos: number;
  saldoFinal: number;
}

const SIN_SUMAS: SumasCuenta = { cargos: 0, abonos: 0 };

function sumarSumas(sumas: readonly SumasCuenta[]): SumasCuenta {
  return {
    cargos: sumar(sumas.map((s) => s.cargos)),
    abonos: sumar(sumas.map((s) => s.abonos)),
  };
}

function porCodigo(a: CuentaContable, b: CuentaContable): number {
  return a.codigo.localeCompare(b.codigo, "es-MX", { numeric: true });
}

/**
 * Balanza de comprobación del periodo: por cuenta, saldo inicial (lo anterior
 * a `desde`), cargos, abonos y saldo final, según su naturaleza. Las cuentas
 * de primer nivel acumulan a sus subcuentas y se calculan con su propia
 * naturaleza. Las filas vienen en orden de árbol: cada agrupadora seguida de
 * sus subcuentas, por código.
 */
export function balanza(
  polizas: readonly Poliza[],
  cuentas: readonly CuentaContable[],
  desde: FechaISO,
  hasta: FechaISO,
): FilaBalanza[] {
  const antes = sumasPorCuenta(polizas, null, sumarDias(desde, -1));
  const periodo = sumasPorCuenta(polizas, desde, hasta);

  const fila = (
    cuenta: CuentaContable,
    nivel: 1 | 2,
    previas: SumasCuenta,
    delPeriodo: SumasCuenta,
  ): FilaBalanza => ({
    cuenta,
    nivel,
    saldoInicial: saldoSegunNaturaleza(cuenta.naturaleza, previas),
    cargos: delPeriodo.cargos,
    abonos: delPeriodo.abonos,
    saldoFinal: saldoSegunNaturaleza(
      cuenta.naturaleza,
      sumarSumas([previas, delPeriodo]),
    ),
  });

  const hijasDe = new Map<string, CuentaContable[]>();
  const primerNivel: CuentaContable[] = [];
  for (const cuenta of cuentas) {
    if (esAfectable(cuenta, cuentas) && cuenta.padreId !== undefined) {
      hijasDe.set(cuenta.padreId, [...(hijasDe.get(cuenta.padreId) ?? []), cuenta]);
    } else {
      primerNivel.push(cuenta);
    }
  }

  const filas: FilaBalanza[] = [];
  for (const padre of [...primerNivel].sort(porCodigo)) {
    const hijas = [...(hijasDe.get(padre.id) ?? [])].sort(porCodigo);
    const previasHijas = hijas.map((hija) => antes.get(hija.id) ?? SIN_SUMAS);
    const periodoHijas = hijas.map((hija) => periodo.get(hija.id) ?? SIN_SUMAS);
    filas.push(
      fila(
        padre,
        1,
        sumarSumas([antes.get(padre.id) ?? SIN_SUMAS, ...previasHijas]),
        sumarSumas([periodo.get(padre.id) ?? SIN_SUMAS, ...periodoHijas]),
      ),
    );
    hijas.forEach((hija, indice) => {
      filas.push(fila(hija, 2, previasHijas[indice], periodoHijas[indice]));
    });
  }
  return filas;
}
