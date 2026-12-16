import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { DIAS_POR_VENCER, rangoAntiguedad } from "./dominio/cartera";
import { estadoDeCuenta } from "./dominio/cuentas";
import type { CuentaBase, CuentaPorCobrar, CuentaPorPagar } from "./dominio/tipos";

const REGLA_POR_COBRAR = "finanzas.cuenta-por-cobrar-vencida";
const REGLA_POR_PAGAR = "finanzas.cuenta-por-pagar-por-vencer";

function resumenDeCuenta(cuenta: CuentaBase, vencimiento: FechaISO): string {
  return `Saldo ${formatMoneda(cuenta.saldo, cuenta.moneda)}, vence el ${formatFecha(vencimiento)}.`;
}

/** Cuentas por cobrar vencidas: URGENTE salvo las que llevan de 1 a 30 días. */
export function alertasCuentasPorCobrar(
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): Alerta[] {
  return cuentas.flatMap((cuenta) => {
    if (
      estadoDeCuenta(cuenta, hoy) !== "VENCIDA" ||
      cuenta.fechaVencimiento === undefined
    ) {
      return [];
    }
    const dias = diasEntre(cuenta.fechaVencimiento, hoy);
    return [
      {
        id: `${REGLA_POR_COBRAR}:${cuenta.id}`,
        regla: REGLA_POR_COBRAR,
        etiquetaRegla: "Cuentas por cobrar vencidas",
        modulo: "finanzas",
        severidad: rangoAntiguedad(dias) === "1-30" ? "ATENCION" : "URGENTE",
        titulo: `${cuenta.folio} vencida hace ${dias} días`,
        detalle: `${cuenta.descripcion}. ${resumenDeCuenta(cuenta, cuenta.fechaVencimiento)}`,
        fecha: cuenta.fechaVencimiento,
        ruta: `/finanzas/cuentas-por-cobrar?id=${cuenta.id}`,
        permiso: "finanzas.cuentas-por-cobrar.ver",
        sucursalId: cuenta.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Cuentas por pagar vencidas (URGENTE) o que vencen en `DIAS_POR_VENCER` días o menos (ATENCION). */
export function alertasCuentasPorPagar(
  cuentas: readonly CuentaPorPagar[],
  hoy: FechaISO,
): Alerta[] {
  return cuentas.flatMap((cuenta) => {
    if (cuenta.fechaVencimiento === undefined) {
      return [];
    }
    const estado = estadoDeCuenta(cuenta, hoy);
    if (estado === "CANCELADA" || estado === "PAGADA") {
      return [];
    }
    const faltan = diasEntre(hoy, cuenta.fechaVencimiento);
    if (estado !== "VENCIDA" && faltan > DIAS_POR_VENCER) {
      return [];
    }
    return [
      {
        id: `${REGLA_POR_PAGAR}:${cuenta.id}`,
        regla: REGLA_POR_PAGAR,
        etiquetaRegla: "Cuentas por pagar vencidas o por vencer",
        modulo: "finanzas",
        severidad: estado === "VENCIDA" ? "URGENTE" : "ATENCION",
        titulo:
          estado === "VENCIDA"
            ? `${cuenta.folio} vencida hace ${-faltan} días`
            : `${cuenta.folio} vence en ${faltan} días`,
        detalle: `${cuenta.descripcion}. ${resumenDeCuenta(cuenta, cuenta.fechaVencimiento)}`,
        fecha: cuenta.fechaVencimiento,
        ruta: `/finanzas/cuentas-por-pagar?id=${cuenta.id}`,
        permiso: "finanzas.cuentas-por-pagar.ver",
        sucursalId: cuenta.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Las alertas de finanzas con los datos de la sucursal activa; es lo que carga el manifiesto. */
export async function alertasDeFinanzas(): Promise<Alerta[]> {
  const { repoCuentasPorCobrar, repoCuentasPorPagar } =
    await import("./datos/repositorios");
  const { hoy } = contextoDatos();
  const [porCobrar, porPagar] = await Promise.all([
    repoCuentasPorCobrar.listar(),
    repoCuentasPorPagar.listar(),
  ]);
  return [
    ...alertasCuentasPorCobrar(porCobrar, hoy),
    ...alertasCuentasPorPagar(porPagar, hoy),
  ];
}
