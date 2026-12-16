import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { renderPlantilla } from "@/nucleo/mensajeria";
import type { Entidad, EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { Cotizacion } from "./tipos";

/*
 * Avisos por WhatsApp (decisiones 10 a 12 del sub-plan 08 del catálogo 88;
 * captura p20-1). Un aviso es un borrador que sale de una plantilla con los
 * datos del documento y que el usuario revisa y envía: nada sale solo y no se
 * llama a ningún modelo. Las plantillas y sus variables son diseño propio, por
 * validar con Allan.
 */

export type EventoDeAviso =
  | "PEDIDO_CREADO"
  | "PEDIDO_FACTURADO"
  | "PEDIDO_CANCELADO"
  | "COTIZACION"
  | "SEGUIMIENTO";

export type EstadoDeAviso = "BORRADOR" | "ENVIADO" | "DESCARTADO";

export interface AvisoWhatsapp extends EntidadDeSucursal {
  evento: EventoDeAviso;
  estado: EstadoDeAviso;
  origen: { tipo: "PEDIDO" | "COTIZACION" | "CLIENTE"; id: string; folio?: string };
  clienteId?: string;
  destinatario: string;
  telefono?: string;
  cuerpo: string;
  vendedorId: string;
  mensajeId?: string;
  enviadoEn?: MomentoISO;
}

export interface PlantillaDeAviso extends Entidad {
  evento: EventoDeAviso;
  nombre: string;
  cuerpo: string;
}

export const EVENTOS_DE_AVISO: readonly EventoDeAviso[] = [
  "PEDIDO_CREADO",
  "PEDIDO_FACTURADO",
  "PEDIDO_CANCELADO",
  "COTIZACION",
  "SEGUIMIENTO",
];

export const ETIQUETA_EVENTO_DE_AVISO: Record<EventoDeAviso, string> = {
  PEDIDO_CREADO: "Pedido creado",
  PEDIDO_FACTURADO: "Pedido facturado",
  PEDIDO_CANCELADO: "Pedido cancelado",
  COTIZACION: "Cotización",
  SEGUIMIENTO: "Seguimiento",
};

export const ETIQUETA_ESTADO_DE_AVISO: Record<EstadoDeAviso, string> = {
  BORRADOR: "Por enviar",
  ENVIADO: "Enviado",
  DESCARTADO: "Descartado",
};

const VARIABLES_BASE = ["cliente", "vendedor"] as const;
const VARIABLES_DE_PEDIDO = [
  ...VARIABLES_BASE,
  "folio",
  "total",
  "entrega",
  "factura",
] as const;

/** Las variables `{{nombre}}` que admite la plantilla de cada evento. */
export const VARIABLES_DE_AVISO: Record<EventoDeAviso, readonly string[]> = {
  PEDIDO_CREADO: VARIABLES_DE_PEDIDO,
  PEDIDO_FACTURADO: VARIABLES_DE_PEDIDO,
  PEDIDO_CANCELADO: VARIABLES_DE_PEDIDO,
  COTIZACION: [...VARIABLES_BASE, "folio", "total", "vigencia"],
  SEGUIMIENTO: VARIABLES_BASE,
};

/** Las cinco plantillas con que arranca la demo (y el modo «vacío»): una por evento. */
export const PLANTILLAS_POR_OMISION: readonly Pick<
  PlantillaDeAviso,
  "evento" | "nombre" | "cuerpo"
>[] = [
  {
    evento: "PEDIDO_CREADO",
    nombre: "Confirmación de pedido",
    cuerpo:
      "Hola {{cliente}}, recibimos su pedido {{folio}} por {{total}}. La entrega está programada para el {{entrega}}. Cualquier duda, aquí estoy. {{vendedor}}",
  },
  {
    evento: "PEDIDO_FACTURADO",
    nombre: "Pedido facturado",
    cuerpo:
      "Hola {{cliente}}, su pedido {{folio}} ya quedó facturado con la factura {{factura}} por {{total}}. Le comparto los datos para su pago cuando lo necesite. {{vendedor}}",
  },
  {
    evento: "PEDIDO_CANCELADO",
    nombre: "Pedido cancelado",
    cuerpo:
      "Hola {{cliente}}, le confirmo que el pedido {{folio}} por {{total}} quedó cancelado. Si desea retomarlo, con gusto lo preparo de nuevo. {{vendedor}}",
  },
  {
    evento: "COTIZACION",
    nombre: "Envío de cotización",
    cuerpo:
      "Hola {{cliente}}, le comparto la cotización {{folio}} por {{total}}, vigente hasta el {{vigencia}}. ¿Le parece si la revisamos juntos? {{vendedor}}",
  },
  {
    evento: "SEGUIMIENTO",
    nombre: "Seguimiento al cliente",
    cuerpo:
      "Hola {{cliente}}, ¿cómo va todo? Quería saber si necesita algo para sus próximos proyectos; con gusto le preparo una propuesta. {{vendedor}}",
  },
];

/** Datos de un documento con que se llena un aviso. */
export interface DatosDeAviso {
  cliente: string;
  vendedor: string;
  folio?: string;
  total?: number;
  vigencia?: FechaISO;
  entrega?: FechaISO;
  factura?: string;
}

/** A quién se saluda en el aviso: la persona de contacto o, sin ella, el cliente. */
export function nombreDeSaludo(cliente: { nombre: string; contacto?: string }): string {
  return cliente.contacto?.trim() || cliente.nombre;
}

/**
 * Los valores de las variables de un evento: solo las suyas. Un pedido sin
 * fecha de entrega dice «por confirmar» y sin factura, «en proceso».
 */
export function valoresDeAviso(
  evento: EventoDeAviso,
  datos: DatosDeAviso,
): Record<string, string> {
  const todos: Record<string, string | undefined> = {
    cliente: datos.cliente,
    vendedor: datos.vendedor,
    folio: datos.folio,
    total: datos.total === undefined ? undefined : formatMoneda(datos.total),
    vigencia: datos.vigencia === undefined ? undefined : formatFecha(datos.vigencia),
    entrega: datos.entrega === undefined ? "por confirmar" : formatFecha(datos.entrega),
    factura: datos.factura ?? "en proceso",
  };
  return Object.fromEntries(
    VARIABLES_DE_AVISO[evento].flatMap((nombre) => {
      const valor = todos[nombre];
      return valor === undefined ? [] : [[nombre, valor]];
    }),
  );
}

/** El texto del aviso: la plantilla con los datos del documento. */
export function cuerpoDeAviso(
  plantilla: Pick<PlantillaDeAviso, "evento" | "cuerpo">,
  datos: DatosDeAviso,
): string {
  return renderPlantilla(plantilla.cuerpo, valoresDeAviso(plantilla.evento, datos)).texto;
}

/** Las variables de un texto que la plantilla de ese evento no admite. */
export function variablesNoPermitidas(evento: EventoDeAviso, cuerpo: string): string[] {
  const usadas = renderPlantilla(cuerpo, {}).faltantes;
  return usadas.filter((nombre) => !VARIABLES_DE_AVISO[evento].includes(nombre));
}

/** Una cotización se puede avisar si está enviada o aceptada y sigue vigente. */
export function cotizacionAvisable(
  cotizacion: Pick<Cotizacion, "estado" | "vigencia">,
  hoy: FechaISO,
): boolean {
  return (
    (cotizacion.estado === "ENVIADA" || cotizacion.estado === "ACEPTADA") &&
    cotizacion.vigencia >= hoy
  );
}

/** El borrador sin enviar del mismo evento y documento, si lo hay. */
export function borradorAbiertoDe<
  T extends Pick<AvisoWhatsapp, "estado" | "evento" | "origen">,
>(avisos: readonly T[], evento: EventoDeAviso, origenId: string): T | undefined {
  return avisos.find(
    (aviso) =>
      aviso.estado === "BORRADOR" &&
      aviso.evento === evento &&
      aviso.origen.id === origenId,
  );
}

/** ¿Ya hay un borrador sin enviar del mismo evento y documento? */
export function hayBorradorAbierto(
  avisos: readonly Pick<AvisoWhatsapp, "estado" | "evento" | "origen">[],
  evento: EventoDeAviso,
  origenId: string,
): boolean {
  return borradorAbiertoDe(avisos, evento, origenId) !== undefined;
}

/** Por qué un aviso no se puede enviar, o `null` si es un borrador listo. */
export function motivoSinEnvio(
  aviso: Pick<AvisoWhatsapp, "estado" | "cuerpo" | "telefono">,
): string | null {
  if (aviso.estado === "ENVIADO") {
    return "El aviso ya se envió.";
  }
  if (aviso.estado === "DESCARTADO") {
    return "El aviso se descartó.";
  }
  if (aviso.cuerpo.trim() === "") {
    return "Escribe el texto del aviso.";
  }
  if (!aviso.telefono?.trim()) {
    return "Teléfono no capturado: agrégalo al cliente para enviarle el aviso.";
  }
  const sinReemplazar = renderPlantilla(aviso.cuerpo, {}).faltantes;
  if (sinReemplazar.length > 0) {
    return `Quedaron variables sin reemplazar: ${sinReemplazar.join(", ")}.`;
  }
  return null;
}
