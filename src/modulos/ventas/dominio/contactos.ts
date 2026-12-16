import { diasEntre } from "@/nucleo/fechas";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import type { AvisoWhatsapp } from "./avisos";
import type { Prospecto, TipoActividad } from "./tipos";

/*
 * Contactos con el cliente (decisión 5 del sub-plan 08 del catálogo 88): una
 * llamada, un WhatsApp, una visita o un correo a un cliente, con su nota y su
 * vendedor. Son de la empresa, como el cliente. El último contacto de un
 * cliente es la fecha más reciente entre sus contactos, la actividad de los
 * prospectos ligados a él y los avisos suyos ya enviados (un aviso enviado
 * cuenta por sí mismo: no se escribe un contacto aparte).
 */

export interface ContactoDeCliente extends Entidad {
  clienteId: string;
  fecha: FechaISO;
  tipo: TipoActividad;
  nota: string;
  vendedorId: string;
}

/** Tope de días sin contacto con un cliente que compra (como `DIAS_FRIO` de los prospectos). */
export const DIAS_TOPE_SIN_CONTACTO = 30;

/** Las tres fuentes de contacto con un cliente. */
export interface FuentesDeContacto {
  contactos: readonly Pick<ContactoDeCliente, "clienteId" | "fecha">[];
  prospectos: readonly Pick<Prospecto, "clienteId" | "actividad">[];
  avisos: readonly Pick<AvisoWhatsapp, "clienteId" | "estado" | "enviadoEn">[];
}

/** Fechas de contacto de un cliente: sus contactos, la actividad de sus prospectos y sus avisos enviados. */
export function fechasDeContacto(
  clienteId: string,
  { contactos, prospectos, avisos }: FuentesDeContacto,
): FechaISO[] {
  return [
    ...contactos.filter((c) => c.clienteId === clienteId).map((c) => c.fecha),
    ...prospectos
      .filter((p) => p.clienteId === clienteId)
      .flatMap((p) => p.actividad.map((actividad) => actividad.fecha)),
    ...avisos.flatMap((aviso) =>
      aviso.clienteId === clienteId &&
      aviso.estado === "ENVIADO" &&
      aviso.enviadoEn !== undefined
        ? [aviso.enviadoEn.slice(0, 10)]
        : [],
    ),
  ];
}

/** La fecha más reciente, o `null` si nunca hubo contacto. */
export function ultimoContactoDeCliente(fechas: readonly FechaISO[]): FechaISO | null {
  return fechas.reduce<FechaISO | null>(
    (max, fecha) => (max === null || fecha > max ? fecha : max),
    null,
  );
}

/** Días desde el último contacto; `null` si nunca hubo. */
export function diasSinContactoDeCliente(
  ultimo: FechaISO | null,
  hoy: FechaISO,
): number | null {
  return ultimo === null ? null : Math.max(0, diasEntre(ultimo, hoy));
}
