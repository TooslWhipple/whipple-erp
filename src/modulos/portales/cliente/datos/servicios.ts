import {
  pagarLigaDeDemostracion,
  repoCuentasPorCobrar,
  repoLigasDePago,
  type LigaDePago,
} from "@/modulos/finanzas";
import {
  cancelarReservaDeSala,
  repoReservasDeSala,
  type ReservaDeSala,
} from "@/modulos/espacios";
import {
  abrirCaso,
  contratoVigenteDe,
  ligaDeCobro,
  repoContratos,
  repoLocales,
  type CasoDeServicio,
  type EntradaDeCaso,
} from "@/modulos/inmuebles";
import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio } from "@/nucleo/tipos";

/*
 * Lo que escribe el portal del cliente (decisiones 13 y 14 del sub-plan 12b):
 * preparar y pagar la liga de una renta suya, reportar un caso de un local
 * suyo y cancelar una reserva de sala suya. Rechazan lo que no es del cliente con `ErrorDeNegocio`. No consultan
 * permisos: los aplica la pantalla.
 */

export type FormaDePagoDelPortal = "TRANSFERENCIA" | "TARJETA";

/** Lo que captura el cliente al reportar: el cliente y el canal los pone el portal. */
export type EntradaDeReporte = Omit<EntradaDeCaso, "clienteId" | "canal">;

/**
 * La liga de pago de una renta o recargo del cliente: la activa o una nueva,
 * con la regla única de `ligaDeCobro` del sub-plan 12.
 */
export async function prepararPago(
  clienteId: string,
  cuentaId: string,
): Promise<LigaDePago> {
  const cuenta = (await repoCuentasPorCobrar.listarTodas()).find(
    (c) => c.id === cuentaId,
  );
  if (!cuenta || cuenta.clienteId !== clienteId) {
    throw new ErrorDeNegocio("No se encontró la renta entre las tuyas.");
  }
  return ligaDeCobro(cuenta.id);
}

async function ligaDelCliente(clienteId: string, ligaId: string): Promise<LigaDePago> {
  const liga = (await repoLigasDePago.listarTodas()).find((l) => l.id === ligaId);
  if (!liga || liga.clienteId !== clienteId) {
    throw new ErrorDeNegocio("No se encontró la liga de pago entre las tuyas.");
  }
  return liga;
}

/**
 * Paga una liga del cliente con un depósito de demostración por SPEI o con
 * tarjeta, y lo concilia. Escribe con la sucursal de la liga, que es la de la
 * cuenta: el usuario del cliente puede tener otra.
 */
export async function pagarRenta(
  clienteId: string,
  ligaId: string,
  forma: FormaDePagoDelPortal,
): Promise<LigaDePago> {
  const liga = await ligaDelCliente(clienteId, ligaId);
  await conContextoDatos({ sucursalActivaId: liga.sucursalId }, () =>
    pagarLigaDeDemostracion(liga.id, forma),
  );
  return ligaDelCliente(clienteId, liga.id);
}

/**
 * Reporta un caso sobre un local con contrato vigente del cliente, con canal
 * «Portal» (decisiones 14 y 22). `abrirCaso` lo abre en la sucursal de la plaza.
 */
export async function reportarCaso(
  clienteId: string,
  entrada: EntradaDeReporte,
): Promise<CasoDeServicio> {
  const local = entrada.localId
    ? (await repoLocales.listarTodas()).find((l) => l.id === entrada.localId)
    : undefined;
  const contrato = local
    ? contratoVigenteDe(local.id, await repoContratos.listarTodas(), contextoDatos().hoy)
    : undefined;
  if (!local || local.plazaId !== entrada.plazaId || contrato?.clienteId !== clienteId) {
    throw new ErrorDeNegocio("Elige uno de tus locales para reportar el caso.");
  }
  return abrirCaso({ ...entrada, clienteId, canal: "PORTAL" });
}

/**
 * Cancela una reserva de sala del cliente (decisión 14) con las reglas de
 * `cancelarReservaDeSala`: pendiente y sin empezar.
 */
export async function cancelarReservaDelCliente(
  clienteId: string,
  reservaId: string,
): Promise<ReservaDeSala> {
  const reserva = (await repoReservasDeSala.listarTodas()).find(
    (r) => r.id === reservaId,
  );
  if (!reserva || reserva.clienteId !== clienteId) {
    throw new ErrorDeNegocio("No se encontró la reserva entre las tuyas.");
  }
  return cancelarReservaDeSala(reserva.id);
}
