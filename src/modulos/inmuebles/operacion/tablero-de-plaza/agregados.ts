import type { CuentaPorCobrar } from "@/modulos/finanzas";
import type {
  CentroDeMantenimiento,
  OrdenDeMantenimiento,
} from "@/modulos/mantenimiento";
import { sumar } from "@/nucleo/dinero";

import { contratosPorLocal, ocupacion } from "../../dominio/ocupacion";
import type { ContratoRenta, Local, Plaza } from "../../dominio/tipos";
import { esCentroDePlaza } from "../dominio/casos";
import { cuentasDeRentaDeLocales } from "../dominio/rentas";

/*
 * Lo que muestra el tablero de plaza (paso 15 del sub-plan 12, captura p32-3):
 * el uso de la plaza, la barra de estatus de sus locales, sus rentas por
 * cobrar y sus últimos mantenimientos.
 */

/** Segmentos de la barra de estatus, en el orden en que se pintan. */
export type SegmentoDeEstatus =
  "VACANTE" | "NEGOCIACION" | "FIRMA" | "FIRMADO" | "PREVENTA";

export const SEGMENTOS_DE_ESTATUS: readonly SegmentoDeEstatus[] = [
  "VACANTE",
  "NEGOCIACION",
  "FIRMA",
  "FIRMADO",
  "PREVENTA",
];

export const ETIQUETA_SEGMENTO: Readonly<Record<SegmentoDeEstatus, string>> = {
  VACANTE: "Vacante",
  NEGOCIACION: "Negociación",
  FIRMA: "Proceso de firma",
  FIRMADO: "Firmado",
  PREVENTA: "Preventa",
};

/** La plaza que se abre por omisión: la primera en operación, o la primera si ninguna opera. */
export function plazaPorOmision(plazas: readonly Plaza[]): Plaza | undefined {
  const ordenadas = plazas.toSorted((a, b) => a.nombre.localeCompare(b.nombre));
  return ordenadas.find((plaza) => plaza.estatus === "EN_OPERACION") ?? ordenadas[0];
}

/** Uso de la plaza: los locales firmados contra el total. */
export function usoDeLaPlaza(locales: readonly Pick<Local, "estatus">[]): {
  firmados: number;
  total: number;
  fraccion: number;
} {
  return {
    firmados: locales.filter((local) => local.estatus === "OCUPADO").length,
    total: locales.length,
    fraccion: ocupacion(locales),
  };
}

function segmentoDe(
  local: Local,
  contratosDelLocal: readonly ContratoRenta[],
): SegmentoDeEstatus {
  if (local.estatus === "OCUPADO") return "FIRMADO";
  if (local.estatus === "PREVENTA") return "PREVENTA";
  if (contratosDelLocal.some((contrato) => contrato.estado === "EN_FIRMA"))
    return "FIRMA";
  return local.estatus === "EN_COTIZACION" ? "NEGOCIACION" : "VACANTE";
}

/**
 * Cuántos locales hay en cada segmento: firmado (ocupado), proceso de firma
 * (con contrato en firma), negociación (en cotización sin contrato en firma),
 * vacante y preventa.
 */
export function segmentosDeEstatus(
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
): Record<SegmentoDeEstatus, number> {
  const porLocal = contratosPorLocal(contratos);
  const conteo: Record<SegmentoDeEstatus, number> = {
    VACANTE: 0,
    NEGOCIACION: 0,
    FIRMA: 0,
    FIRMADO: 0,
    PREVENTA: 0,
  };
  for (const local of locales) {
    conteo[segmentoDe(local, porLocal.get(local.id) ?? [])]++;
  }
  return conteo;
}

/**
 * Las rentas y recargos con saldo de los locales de la plaza. Las
 * mensualidades de oficina del 12b no tienen contrato de local y no cuentan.
 */
export function rentasPendientesDePlaza(
  cuentas: readonly CuentaPorCobrar[],
  contratos: readonly Pick<ContratoRenta, "id" | "localId">[],
  locales: readonly Pick<Local, "id" | "plazaId">[],
  plazaId: string,
): { cuentas: number; saldo: number } {
  const localesDePlaza = new Set(
    locales.filter((local) => local.plazaId === plazaId).map((local) => local.id),
  );
  const contratosDeLaPlaza = contratos.filter((contrato) =>
    localesDePlaza.has(contrato.localId),
  );
  const pendientes = cuentasDeRentaDeLocales(cuentas, contratosDeLaPlaza).filter(
    (cuenta) => !cuenta.cancelada && cuenta.saldo > 0,
  );
  return {
    cuentas: pendientes.length,
    saldo: sumar(pendientes.map((cuenta) => cuenta.saldo)),
  };
}

export interface FilaDeMantenimiento {
  orden: OrdenDeMantenimiento;
  responsable: string;
}

/**
 * Las órdenes de los centros `INMUEBLE` de la plaza, de la más reciente a la
 * más antigua, con su responsable: el proveedor, la sede o «Sin asignar».
 */
export function ultimosMantenimientos(
  ordenes: readonly OrdenDeMantenimiento[],
  centros: readonly CentroDeMantenimiento[],
  plazaId: string,
  nombreDeProveedor: ReadonlyMap<string, string>,
  nombreDeSede: ReadonlyMap<string, string>,
): FilaDeMantenimiento[] {
  const centrosDePlaza = new Set(
    centros
      .filter((centro) => esCentroDePlaza(centro, plazaId))
      .map((centro) => centro.id),
  );
  return ordenes
    .filter((orden) => centrosDePlaza.has(orden.centroId))
    .toSorted(
      (a, b) =>
        b.fechaProgramada.localeCompare(a.fechaProgramada) ||
        b.creadoEn.localeCompare(a.creadoEn),
    )
    .map((orden) => ({
      orden,
      responsable:
        (orden.proveedorId && nombreDeProveedor.get(orden.proveedorId)) ||
        (orden.sedeId && nombreDeSede.get(orden.sedeId)) ||
        "Sin asignar",
    }));
}
