import { normalizarBusqueda } from "@/nucleo/formato";

import type { FilaBalanza } from "../dominio/balanza";
import {
  esAfectable,
  esCuentaDeSistema,
  faltaCuentaDeSistema,
  puedeSerPadre,
  tieneMovimientos,
} from "../dominio/cuentas";
import type { CuentaContable, Poliza, TipoCuenta } from "../dominio/tipos";

/*
 * Vista-modelo del catálogo de cuentas: el árbol de dos niveles como filas
 * planas ya ordenadas, con plegado, búsqueda y filtro por tipo. La tabla
 * recibe estas filas sin búsqueda ni orden propios.
 */

export type FiltroTipoCuenta = "TODAS" | TipoCuenta;

export interface FilaArbol {
  cuenta: CuentaContable;
  nivel: 1 | 2;
  /** Saldo final de la balanza; en una agrupadora, el acumulado de sus subcuentas. */
  saldo: number;
  /** Solo en las agrupadoras. */
  tieneHijas: boolean;
  /** La agrupadora está plegada (sus subcuentas no se ven). */
  plegada: boolean;
  visible: boolean;
  deSistema: boolean;
}

export interface OpcionesArbol {
  plegadas: ReadonlySet<string>;
  busqueda?: string;
  tipo?: FiltroTipoCuenta;
}

function porCodigo(a: FilaBalanza, b: FilaBalanza): number {
  return a.cuenta.codigo.localeCompare(b.cuenta.codigo, "es-MX", { numeric: true });
}

/**
 * Cuelga cada subcuenta de su agrupadora y toma el saldo (y el acumulado de
 * la agrupadora) de las filas de `balanza`. Una agrupadora plegada oculta sus
 * subcuentas; al buscar, se despliegan las agrupadoras de las coincidencias.
 */
export function arbolDeCuentas(
  filas: readonly FilaBalanza[],
  opciones: OpcionesArbol,
): FilaArbol[] {
  const texto = normalizarBusqueda(opciones.busqueda ?? "");
  const tipo = opciones.tipo ?? "TODAS";
  const coincide = (cuenta: CuentaContable) =>
    texto === "" ||
    normalizarBusqueda(`${cuenta.codigo} ${cuenta.nombre}`).includes(texto);
  const delTipo = filas.filter((fila) => tipo === "TODAS" || fila.cuenta.tipo === tipo);

  const hijasDe = new Map<string, FilaBalanza[]>();
  for (const fila of delTipo) {
    if (fila.nivel === 2 && fila.cuenta.padreId) {
      hijasDe.set(fila.cuenta.padreId, [
        ...(hijasDe.get(fila.cuenta.padreId) ?? []),
        fila,
      ]);
    }
  }

  const resultado: FilaArbol[] = [];
  for (const padre of delTipo.filter((fila) => fila.nivel === 1).sort(porCodigo)) {
    const hijas = [...(hijasDe.get(padre.cuenta.id) ?? [])].sort(porCodigo);
    const padreCoincide = coincide(padre.cuenta);
    const hijaCoincide = hijas.some((hija) => coincide(hija.cuenta));
    const visible = padreCoincide || hijaCoincide;
    const plegada =
      texto !== "" && hijaCoincide ? false : opciones.plegadas.has(padre.cuenta.id);
    resultado.push({
      cuenta: padre.cuenta,
      nivel: 1,
      saldo: padre.saldoFinal,
      tieneHijas: hijas.length > 0,
      plegada,
      visible,
      deSistema: esCuentaDeSistema(padre.cuenta),
    });
    for (const hija of hijas) {
      resultado.push({
        cuenta: hija.cuenta,
        nivel: 2,
        saldo: hija.saldoFinal,
        tieneHijas: false,
        plegada: false,
        visible: visible && !plegada && (padreCoincide || coincide(hija.cuenta)),
        deSistema: esCuentaDeSistema(hija.cuenta),
      });
    }
  }
  return resultado;
}

/** Conteo de cuentas por tipo para las pestañas del filtro. */
export function conteoPorTipo(
  cuentas: readonly CuentaContable[],
): Record<FiltroTipoCuenta, number> {
  const de = (tipo: TipoCuenta) =>
    cuentas.filter((cuenta) => cuenta.tipo === tipo).length;
  return {
    TODAS: cuentas.length,
    ACTIVO: de("ACTIVO"),
    PASIVO: de("PASIVO"),
    CAPITAL: de("CAPITAL"),
    INGRESO: de("INGRESO"),
    COSTO: de("COSTO"),
    GASTO: de("GASTO"),
  };
}

export interface IndicadoresCatalogo {
  total: number;
  activas: number;
  inactivas: number;
  /** Cuentas de sistema presentes en el catálogo. */
  deSistema: number;
  /** Falta alguna cuenta de sistema: las pólizas automáticas no se pueden generar. */
  faltaDeSistema: boolean;
  /** Subcuentas activas que ninguna póliza vigente afecta todavía. */
  subcuentasSinMovimientos: number;
}

/**
 * Franja de indicadores del catálogo. `polizas` son las de todas las
 * sucursales, como en las reglas de "tiene movimientos".
 */
export function indicadoresDelCatalogo(
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
): IndicadoresCatalogo {
  const activas = cuentas.filter((cuenta) => cuenta.activa);
  return {
    total: cuentas.length,
    activas: activas.length,
    inactivas: cuentas.length - activas.length,
    deSistema: cuentas.filter((cuenta) => esCuentaDeSistema(cuenta)).length,
    faltaDeSistema: faltaCuentaDeSistema(cuentas),
    subcuentasSinMovimientos: activas.filter(
      (cuenta) => esAfectable(cuenta, cuentas) && !tieneMovimientos(cuenta.id, polizas),
    ).length,
  };
}

/**
 * Agrupadoras que puede elegir una cuenta como padre: las que la regla del
 * dominio (`puedeSerPadre`) acepta, por código.
 */
export function padresPosibles(
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
  tipo: TipoCuenta,
  idPropio?: string,
): CuentaContable[] {
  return cuentas
    .filter((candidata) =>
      puedeSerPadre(candidata, { id: idPropio, tipo }, cuentas, polizas),
    )
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "es-MX", { numeric: true }));
}
