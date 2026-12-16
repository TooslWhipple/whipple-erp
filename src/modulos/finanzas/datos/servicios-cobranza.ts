import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  cambioDeEfectivo,
  metodoDeForma,
  referenciaDeCobro,
  validarCobro,
  type DatosDeCobro,
  type FormaDeCobro,
} from "../dominio/cobro";
import { SERIE_TICKET, type TicketDeCobro } from "../dominio/ticket";
import type { Pago } from "../dominio/tipos";
import { repoCuentasPorCobrar } from "./repositorios";
import { repoTickets } from "./repositorios-cobranza";
import { registrarPago } from "./servicios";

/*
 * Cobranza multiforma con ticket (sub-plan 07, decisión 17; diseño propio, por
 * validar con Allan). Cada cobro es un pago con `registrarPago` (y con él el
 * candado del cierre diario) y un ticket con folio consecutivo por año.
 */

export interface EntradaCobroMultiforma {
  cuentaId: string;
  forma: FormaDeCobro;
  monto: number;
  datos: DatosDeCobro;
  /** Sin ella, hoy. */
  fecha?: FechaISO;
}

/** Valida la forma, registra el pago y emite su ticket; si el pago falla no queda ticket. */
export async function registrarCobroConTicket(
  entrada: EntradaCobroMultiforma,
): Promise<{ pago: Pago; ticket: TicketDeCobro }> {
  const cuenta = await repoCuentasPorCobrar.obtener(entrada.cuentaId);
  if (!cuenta || cuenta.cancelada) {
    throw new ErrorDeNegocio("No se encontró la cuenta por cobrar o está cancelada.");
  }
  const validacion = validarCobro(
    entrada.forma,
    entrada.monto,
    cuenta.saldo,
    entrada.datos,
  );
  if (!validacion.valido) {
    throw new ErrorDeNegocio(validacion.motivo);
  }
  const { hoy, usuarioId, ahora } = contextoDatos();
  const fecha = entrada.fecha ?? hoy;
  const efectivo = entrada.forma === "EFECTIVO";
  const referencia = referenciaDeCobro(entrada.forma, entrada.monto, entrada.datos);
  const pago = await registrarPago({
    tipo: "COBRO",
    cuentaId: cuenta.id,
    monto: entrada.monto,
    fecha,
    metodo: metodoDeForma(entrada.forma),
    referencia,
    ...(efectivo ? {} : { cuentaBancariaId: entrada.datos.cuentaBancariaId }),
  });
  const folios = (await repoTickets.listarTodas()).map((ticket) => ticket.folio);
  const recibido = efectivo ? (entrada.datos.montoRecibido ?? pago.monto) : undefined;
  const ticket = await repoTickets.crear({
    sucursalId: cuenta.sucursalId,
    folio: siguienteFolio(SERIE_TICKET, folios, anioDe(fecha)),
    pagoId: pago.id,
    cuentaId: cuenta.id,
    clienteId: cuenta.clienteId,
    forma: entrada.forma,
    monto: pago.monto,
    fecha,
    emitidoEn: ahora,
    cobradoPor: usuarioId,
    ...(recibido === undefined
      ? {}
      : { recibido, cambio: cambioDeEfectivo(pago.monto, recibido) }),
    referencia,
    impresiones: 1,
  });
  return { pago, ticket };
}

/** Reimprime: suma una impresión al mismo ticket, sin crear otro folio. */
export async function reimprimirTicket(id: string): Promise<TicketDeCobro> {
  const ticket = await repoTickets.obtener(id);
  if (!ticket) {
    throw new ErrorDeNegocio("No se encontró el ticket.");
  }
  return repoTickets.actualizar(ticket.id, { impresiones: ticket.impresiones + 1 });
}
