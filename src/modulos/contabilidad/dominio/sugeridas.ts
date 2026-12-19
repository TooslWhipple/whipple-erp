import type { Categoria } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import { mesDe } from "@/nucleo/fechas";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  esMesGenerable,
  polizaDeCuentaPorCobrar,
  polizaDeCuentaPorPagar,
  tienePolizaVigente,
  type PolizaPorGenerar,
} from "./automaticas";
import type { CuentaContable, Poliza } from "./tipos";

/*
 * Pólizas sugeridas desde un CFDI del Buzón SAT (decisiones 3 y 4 del
 * sub-plan 09 del catálogo 88): un borrador automático con origen, en el mes
 * en curso, que el contador confirma con un clic. No se amplía la póliza: que
 * viene de un CFDI se deduce de la cuenta (origen `BUZON_SAT`).
 */

/** Una cuenta de un CFDI con el tipo de póliza que le toca: emitido (CXC) o recibido (CXP). */
export type CuentaDeCfdi =
  | { origenTipo: "CXC"; cuenta: CuentaPorCobrar }
  | { origenTipo: "CXP"; cuenta: CuentaPorPagar };

/**
 * Fecha de la póliza sugerida (decisión 4): la de la cuenta si cae en el mes
 * en curso; si no, hoy. Toda póliza sugerida va en el mes en curso.
 */
export function fechaDeSugerencia(fechaDeLaCuenta: FechaISO, hoy: FechaISO): FechaISO {
  return mesDe(fechaDeLaCuenta) === mesDe(hoy) ? fechaDeLaCuenta : hoy;
}

/**
 * El momento de la siembra de pólizas: el `creadoEn` más reciente de las de
 * origen `SEMILLA`, o `null` sin semilla (modo en blanco). Lo registrado
 * antes ya está en el libro sembrado.
 */
export function ultimaSiembra(polizas: readonly Poliza[]): MomentoISO | null {
  return polizas.reduce<MomentoISO | null>(
    (ultima, poliza) =>
      poliza.origen === "SEMILLA" && (ultima === null || poliza.creadoEn > ultima)
        ? poliza.creadoEn
        : ultima,
    null,
  );
}

/**
 * La póliza que se sugeriría para la cuenta, o `undefined` si no toca: si
 * está cancelada, en dólares o ya tiene póliza no cancelada; o si se emitió
 * en un mes no generable y se registró antes de la siembra de pólizas (ya
 * está en el libro sembrado y se contaría dos veces).
 */
export function polizaSugerida(
  cuenta: CuentaPorCobrar | CuentaPorPagar,
  origenTipo: "CXC" | "CXP",
  categorias: readonly Categoria[],
  cuentasContables: readonly CuentaContable[],
  polizas: readonly Poliza[],
  hoy: FechaISO,
): PolizaPorGenerar | undefined {
  if (cuenta.cancelada || cuenta.moneda !== "MXN") return undefined;
  if (tienePolizaVigente(polizas, origenTipo, cuenta.id)) return undefined;
  if (!esMesGenerable(mesDe(cuenta.fechaEmision), polizas, hoy)) {
    const siembra = ultimaSiembra(polizas);
    if (siembra !== null && cuenta.creadoEn <= siembra) return undefined;
  }
  const fecha = fechaDeSugerencia(cuenta.fechaEmision, hoy);
  return "clienteId" in cuenta
    ? polizaDeCuentaPorCobrar(cuenta, cuentasContables, fecha)
    : polizaDeCuentaPorPagar(cuenta, categorias, cuentasContables, fecha);
}

/**
 * Las cuentas de CFDI que el lote convierte en borradores: de origen
 * `BUZON_SAT`, en MXN, no canceladas, sin póliza vigente y emitidas en un mes
 * que `esMesGenerable` acepte.
 */
export function cuentasDeCfdiSinPoliza(
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  polizas: readonly Poliza[],
  hoy: FechaISO,
): CuentaDeCfdi[] {
  const candidata = (
    cuenta: CuentaPorCobrar | CuentaPorPagar,
    origenTipo: "CXC" | "CXP",
  ): boolean =>
    cuenta.origen === "BUZON_SAT" &&
    cuenta.moneda === "MXN" &&
    !cuenta.cancelada &&
    !tienePolizaVigente(polizas, origenTipo, cuenta.id) &&
    esMesGenerable(mesDe(cuenta.fechaEmision), polizas, hoy);
  return [
    ...cuentasPorCobrar
      .filter((cuenta) => candidata(cuenta, "CXC"))
      .map((cuenta): CuentaDeCfdi => ({ origenTipo: "CXC", cuenta })),
    ...cuentasPorPagar
      .filter((cuenta) => candidata(cuenta, "CXP"))
      .map((cuenta): CuentaDeCfdi => ({ origenTipo: "CXP", cuenta })),
  ];
}

/** Un borrador automático con origen: lo que espera confirmación del contador. */
export function esSugerida(
  poliza: Pick<Poliza, "estado" | "origen" | "origenTipo" | "origenId">,
): boolean {
  return (
    poliza.estado === "BORRADOR" &&
    poliza.origen === "AUTOMATICA" &&
    poliza.origenTipo !== undefined &&
    poliza.origenId !== undefined
  );
}

/**
 * Por qué una póliza sugerida no se puede confirmar, o `undefined` si sí: su
 * cuenta de origen se canceló o ya no existe.
 */
export function motivoParaNoConfirmar(
  poliza: Pick<Poliza, "folio">,
  cuenta: Pick<CuentaPorCobrar, "folio" | "cancelada"> | undefined,
): string | undefined {
  if (cuenta === undefined) {
    return `La cuenta de origen de la póliza ${poliza.folio} ya no existe: descártala.`;
  }
  if (cuenta.cancelada) {
    return `La cuenta ${cuenta.folio} se canceló: descarta la póliza ${poliza.folio}.`;
  }
  return undefined;
}

/** Lo que hizo una corrida de contabilidad automática. */
export interface ResultadoContabilidadAutomatica {
  sugeridas: number;
  generadas: number;
}

/** Resumen legible de una corrida: «2 pólizas sugeridas, 14 generadas». */
export function textoDeContabilidadAutomatica({
  sugeridas,
  generadas,
}: ResultadoContabilidadAutomatica): string {
  const polizas = sugeridas === 1 ? "póliza sugerida" : "pólizas sugeridas";
  return `${sugeridas} ${polizas}, ${generadas} ${generadas === 1 ? "generada" : "generadas"}`;
}
