import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO } from "@/nucleo/tipos";

import { FORMAS_DE_COBRO, cambioDeEfectivo, type FormaDeCobro } from "../dominio/cobro";
import { SERIE_TICKET, type TicketDeCobro } from "../dominio/ticket";
import type { Pago } from "../dominio/tipos";
import { semillaCuentasPorCobrar, semillaPagos } from "./semillas";

/*
 * Semilla de tickets de cobro (sub-plan 07, decisión 17): pura, determinista
 * y sin pagos nuevos (C7). Toma los cobros sembrados más recientes en pesos
 * de las cuatro formas y les da su ticket, con folios consecutivos por año en
 * orden de emisión.
 */

const TICKETS = 10;

/** Billete con que se paga en efectivo: el cobro redondeado hacia arriba a esta cifra. */
const BILLETE = 500;

function esForma(metodo: Pago["metodo"]): metodo is FormaDeCobro {
  return FORMAS_DE_COBRO.some((forma) => forma === metodo);
}

function construir(hoy: FechaISO): TicketDeCobro[] {
  const enPesos = new Map(
    semillaCuentasPorCobrar(hoy)
      .filter((cuenta) => cuenta.moneda === "MXN")
      .map((cuenta) => [cuenta.id, cuenta]),
  );
  const cobros = semillaPagos(hoy)
    .filter(
      (pago) =>
        pago.tipo === "COBRO" && enPesos.has(pago.cuentaId) && esForma(pago.metodo),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id))
    .slice(0, TICKETS)
    .reverse();
  const folios: string[] = [];
  return cobros.flatMap((pago, indice): TicketDeCobro[] => {
    const cuenta = enPesos.get(pago.cuentaId);
    if (!cuenta || !esForma(pago.metodo)) return [];
    const folio = siguienteFolio(SERIE_TICKET, folios, anioDe(pago.fecha));
    folios.push(folio);
    const recibido =
      pago.metodo === "EFECTIVO" ? Math.ceil(pago.monto / BILLETE) * BILLETE : undefined;
    return [
      {
        id: `tik-${String(indice + 1).padStart(4, "0")}`,
        sucursalId: pago.sucursalId,
        folio,
        pagoId: pago.id,
        cuentaId: cuenta.id,
        clienteId: cuenta.clienteId,
        forma: pago.metodo,
        monto: pago.monto,
        fecha: pago.fecha,
        emitidoEn: pago.creadoEn,
        cobradoPor: pago.registradoPor,
        ...(recibido === undefined
          ? {}
          : { recibido, cambio: cambioDeEfectivo(pago.monto, recibido) }),
        ...(pago.referencia ? { referencia: pago.referencia } : {}),
        impresiones: 1,
        creadoEn: pago.creadoEn,
        actualizadoEn: pago.creadoEn,
      },
    ];
  });
}

let ultima: { hoy: FechaISO; datos: TicketDeCobro[] } | undefined;

/** Entrega copias: quien las recibe puede guardarlas sin tocar la caché. */
export function semillaTickets(hoy: FechaISO): TicketDeCobro[] {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos.map((fila) => ({ ...fila }));
}
