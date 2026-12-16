import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type { TicketDeCobro } from "../dominio/ticket";
import { semillaTickets } from "./semillas-cobranza";

/* Tickets de cobro (sub-plan 07, decisión 17): por sucursal. */
export const repoTickets: Repositorio<TicketDeCobro> = crearRepositorio<TicketDeCobro>({
  coleccion: "finanzas.tickets",
  etiqueta: "Tickets de cobro",
  prefijoId: "tik",
  porSucursal: true,
  semilla: semillaTickets,
  describir: (ticket) => `Ticket ${ticket.folio} por ${formatMoneda(ticket.monto)}`,
});
