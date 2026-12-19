"use client";

import { BotonImprimir, HojaDocumento } from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";

import { ETIQUETA_FORMA_DE_COBRO } from "../dominio/cobro";
import {
  lineasDeTicket,
  type DatosDeImpresion,
  type TicketDeCobro,
} from "../dominio/ticket";

/**
 * El ticket en una hoja imprimible: el mismo texto de 32 columnas que sale
 * por la impresora térmica, con «Imprimir» para sacarlo en papel.
 */
export function TicketImprimible({
  ticket,
  datos,
}: {
  ticket: TicketDeCobro;
  datos: Omit<DatosDeImpresion, "empresa">;
}) {
  const { marca } = useConfiguracion();
  const lineas = lineasDeTicket(ticket, { ...datos, empresa: marca.nombre });
  return (
    <HojaDocumento
      titulo={`Ticket ${ticket.folio}`}
      subtitulo={datos.cliente}
      meta={[
        { etiqueta: "Fecha", valor: formatFecha(ticket.fecha) },
        { etiqueta: "Forma", valor: ETIQUETA_FORMA_DE_COBRO[ticket.forma] },
        { etiqueta: "Impresiones", valor: String(ticket.impresiones) },
      ]}
      pie={
        <div className="flex justify-end">
          <BotonImprimir etiqueta="Imprimir ticket" />
        </div>
      }
    >
      <pre className="mx-auto w-fit rounded-md bg-superficie-hundida px-4 py-3 font-mono text-xs leading-5">
        {lineas.join("\n")}
      </pre>
    </HojaDocumento>
  );
}
