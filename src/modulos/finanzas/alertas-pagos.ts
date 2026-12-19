import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { cierresPendientes, type CierreDiario } from "./dominio/cierres";
import type { DepositoBancario } from "./dominio/conciliacion";
import { depositosSinIdentificarAntiguos } from "./dominio/indicadores-pagos";
import type { Pago } from "./dominio/tipos";

/*
 * Alertas de pagos y conciliación (sub-plan 07). Se calculan al consultarlas;
 * el aporte las carga con `import()` para no cerrar el ciclo con el registro
 * (C1.10).
 */

const REGLA_SIN_IDENTIFICAR = "finanzas.deposito-sin-identificar";
const REGLA_CIERRE_PENDIENTE = "finanzas.cierre-pendiente";

/** Depósitos sin identificar con 2 días o más: ATENCION, y URGENTE desde 5. */
export function alertasDepositosSinIdentificar(
  depositos: readonly DepositoBancario[],
  hoy: FechaISO,
): Alerta[] {
  return depositosSinIdentificarAntiguos(depositos, hoy).map(
    ({ deposito, dias, severidad }): Alerta => ({
      id: `${REGLA_SIN_IDENTIFICAR}:${deposito.id}`,
      regla: REGLA_SIN_IDENTIFICAR,
      etiquetaRegla: "Depósitos sin identificar",
      modulo: "finanzas",
      severidad,
      titulo: `Depósito de ${formatMoneda(deposito.monto)} sin identificar hace ${dias} días`,
      detalle: `${deposito.ordenante}. ${deposito.motivoSinIdentificar ?? "Nadie lo ha identificado."}`,
      fecha: deposito.fechaOperacion,
      ruta: `/finanzas/conciliacion?id=${deposito.id}`,
      permiso: "finanzas.conciliacion.ver",
      sucursalId: deposito.sucursalId,
    }),
  );
}

/** Días anteriores (ventana de 7) con cobros de un asesor y sin cierre: ATENCION. */
export function alertasCierresPendientes(
  pagos: readonly Pago[],
  cierres: readonly CierreDiario[],
  hoy: FechaISO,
  nombreUsuario: ReadonlyMap<string, string>,
): Alerta[] {
  return cierresPendientes(pagos, cierres, hoy).map((pendiente): Alerta => ({
    id: `${REGLA_CIERRE_PENDIENTE}:${pendiente.asesorId}|${pendiente.fecha}`,
    regla: REGLA_CIERRE_PENDIENTE,
    etiquetaRegla: "Cierres diarios pendientes",
    modulo: "finanzas",
    severidad: "ATENCION",
    titulo: `Falta el cierre del ${formatFecha(pendiente.fecha)}`,
    detalle: `${nombreUsuario.get(pendiente.asesorId) ?? pendiente.asesorId} tiene cobros de ese día sin cerrar.`,
    fecha: pendiente.fecha,
    ruta: `/finanzas/cierre-diario?fecha=${pendiente.fecha}`,
    permiso: "finanzas.cierres.ver",
    sucursalId: pendiente.sucursalId,
  }));
}

/** Las alertas de pagos y cierres con los datos de la sucursal activa; es lo que carga el aporte. */
export async function alertasPagos(): Promise<Alerta[]> {
  const [{ repoDepositos }, { repoPagos }, { repoCierresDiarios }, { repoUsuarios }] =
    await Promise.all([
      import("./datos/repositorios-pagos"),
      import("./datos/repositorios"),
      import("./datos/repositorios-cierres"),
      import("@/nucleo/sesion/repositorios"),
    ]);
  const { hoy } = contextoDatos();
  const [depositos, pagos, cierres, usuarios] = await Promise.all([
    repoDepositos.listar(),
    repoPagos.listar(),
    repoCierresDiarios.listarTodas(),
    repoUsuarios.listarTodas(),
  ]);
  return [
    ...alertasDepositosSinIdentificar(depositos, hoy),
    ...alertasCierresPendientes(
      pagos,
      cierres,
      hoy,
      new Map(usuarios.map((usuario) => [usuario.id, usuario.nombre])),
    ),
  ];
}
