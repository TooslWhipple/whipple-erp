import { redondearCentavos } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import { FORMAS_DE_COBRO, type FormaDeCobro } from "../dominio/cobro";
import type { TicketDeCobro } from "../dominio/ticket";
import type { CuentaPorCobrar } from "../dominio/tipos";

/* Lo que la pantalla Cobranza multiforma calcula (sub-plan 07; diseño propio, por validar con Allan). */

/** Lo cobrado hoy en la caja, por forma de pago (de los tickets del día). */
export function cobradoHoyPorForma(
  tickets: readonly Pick<TicketDeCobro, "fecha" | "forma" | "monto">[],
  hoy: FechaISO,
): Record<FormaDeCobro, number> {
  const total = Object.fromEntries(FORMAS_DE_COBRO.map((forma) => [forma, 0])) as Record<
    FormaDeCobro,
    number
  >;
  for (const ticket of tickets) {
    if (ticket.fecha === hoy) {
      total[ticket.forma] = redondearCentavos(total[ticket.forma] + ticket.monto);
    }
  }
  return total;
}

/** Las cuentas del cliente que se pueden cobrar: en pesos, vigentes y con saldo, la más antigua primero. */
export function cuentasElegibles(
  cuentas: readonly CuentaPorCobrar[],
  clienteId: string | undefined,
): CuentaPorCobrar[] {
  if (clienteId === undefined) return [];
  return cuentas
    .filter(
      (cuenta) =>
        cuenta.clienteId === clienteId &&
        cuenta.moneda === "MXN" &&
        !cuenta.cancelada &&
        redondearCentavos(cuenta.saldo) > 0,
    )
    .sort(
      (a, b) =>
        (a.fechaVencimiento ?? a.fechaEmision).localeCompare(
          b.fechaVencimiento ?? b.fechaEmision,
        ) || a.folio.localeCompare(b.folio),
    );
}

/** Los clientes con algo que cobrar, para el selector. */
export function clientesConSaldo(cuentas: readonly CuentaPorCobrar[]): Set<string> {
  return new Set(
    cuentas
      .filter(
        (cuenta) =>
          cuenta.moneda === "MXN" &&
          !cuenta.cancelada &&
          redondearCentavos(cuenta.saldo) > 0,
      )
      .map((cuenta) => cuenta.clienteId),
  );
}

/** Los tickets del día, del más reciente al más antiguo. */
export function ticketsDelDia<T extends Pick<TicketDeCobro, "fecha" | "emitidoEn">>(
  tickets: readonly T[],
  hoy: FechaISO,
): T[] {
  return tickets
    .filter((ticket) => ticket.fecha === hoy)
    .sort((a, b) => b.emitidoEn.localeCompare(a.emitidoEn));
}
