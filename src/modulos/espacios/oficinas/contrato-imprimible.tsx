import { HojaDocumento } from "@/components/shared";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatNumero,
} from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_ESPACIO } from "../dominio/oficinas";
import type { ContratoDeOficina, Espacio } from "../dominio/tipos";

/**
 * Hoja imprimible del contrato de oficina (decisión 7): sin machote ni firma
 * electrónica, con las partes, la oficina, la vigencia, la renta y el
 * depósito. Diseño propio, por validar con Allan.
 */
export function ContratoDeOficinaImprimible({
  contrato,
  espacio,
  ubicacion,
  arrendatario,
  arrendador,
}: {
  contrato: ContratoDeOficina;
  espacio: Espacio;
  ubicacion: string;
  arrendatario?: { nombre: string; rfc: string };
  arrendador?: { razonSocial: string; rfc: string };
}) {
  const deposito = contrato.rentaMensual * contrato.depositoMeses;
  return (
    <HojaDocumento
      titulo="Contrato de uso de oficina"
      subtitulo={
        arrendador ? `${arrendador.razonSocial} · RFC ${arrendador.rfc}` : undefined
      }
      meta={[
        { etiqueta: "Folio", valor: <span className="font-mono">{contrato.folio}</span> },
        { etiqueta: "Oficina", valor: `${espacio.nombre} · ${ubicacion}` },
        {
          etiqueta: "Vigencia",
          valor: `${formatFecha(contrato.inicio)} a ${formatFecha(contrato.fin)}`,
        },
      ]}
      pie="Contrato de demostración: no sustituye la revisión de un abogado."
    >
      <div className="flex flex-col gap-4 leading-relaxed">
        <p>
          {`Contrato que celebran ${arrendador?.razonSocial ?? "la empresa"}, como prestador del espacio, y ${arrendatario ? `${arrendatario.nombre} (RFC ${arrendatario.rfc})` : "el cliente"}, como usuario, sobre ${ETIQUETA_TIPO_DE_ESPACIO[espacio.tipo].toLowerCase()} «${espacio.nombre}» en ${ubicacion}.`}
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            {`Objeto. El usuario podrá ocupar la oficina para hasta ${formatCantidad(espacio.capacidad, "persona", "personas")}, en una superficie de ${formatNumero(espacio.superficieM2)} m².`}
          </li>
          <li>
            {espacio.servicios.length > 0
              ? `Servicios incluidos: ${espacio.servicios.join(", ")}.`
              : "La renta no incluye servicios adicionales."}
          </li>
          <li>
            {`Vigencia. Del ${formatFecha(contrato.inicio)} al ${formatFecha(contrato.fin)}.`}
          </li>
          <li>
            {`Renta. ${formatMoneda(contrato.rentaMensual)} más IVA al mes, que se factura cada mes en el aniversario del inicio.`}
          </li>
          <li>
            {`Depósito en garantía. ${formatCantidad(contrato.depositoMeses, "mes", "meses")} de renta: ${formatMoneda(deposito)}.`}
          </li>
          <li>
            Salas de juntas. El usuario puede reservar las salas de la sede en la app del
            cliente, sin costo adicional.
          </li>
        </ol>
        <div className="grid gap-8 pt-10 sm:grid-cols-2">
          <div className="border-t border-borde pt-2 text-center text-xs">
            {arrendador?.razonSocial ?? "Prestador del espacio"}
          </div>
          <div className="border-t border-borde pt-2 text-center text-xs">
            {arrendatario?.nombre ?? "Usuario"}
          </div>
        </div>
      </div>
    </HojaDocumento>
  );
}
