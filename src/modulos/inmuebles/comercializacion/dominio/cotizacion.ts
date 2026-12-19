import type { TonoChip } from "@/components/shared";
import type { Cliente, TipoPersona } from "@/modulos/catalogos";
import { rentaVsMinimo, type ContratoRenta, type Local } from "@/modulos/inmuebles";
import { pasoActual, type Autorizacion } from "@/nucleo/autorizaciones";
import {
  formatFecha,
  formatMoneda,
  formatMomento,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import type {
  Candado,
  CotizacionRenta,
  DestinatarioCotizacion,
  DocumentoExpediente,
  EstadoCotizacion,
  OfertaRenta,
  TerminosRenta,
  TipoDocumentoExpediente,
} from "./tipos";

/** Folio de las cotizaciones de renta: distinto del `COT` de ventas. */
export const PREFIJO_FOLIO_COTIZACION = "CRE";

/** Días que vale una cotización desde que se envía. */
export const DIAS_VIGENCIA = 15;
/** Horas que se aparta el local al enviar la cotización (regla propia, decisión 7). */
export const HORAS_APARTADO = 72;

/** Plazo de una renta en meses (regla propia: finco admite hasta 120). */
export const PLAZO_MINIMO = 1;
export const PLAZO_MAXIMO = 60;

/** Depósito en garantía, en meses de renta. */
export const DEPOSITO_MINIMO = 0;
export const DEPOSITO_MAXIMO = 12;
export const DEPOSITO_POR_OMISION = 1;
export const GRACIA_POR_OMISION = 0;

export const ESTADOS_COTIZACION: readonly EstadoCotizacion[] = [
  "BORRADOR",
  "ENVIADA",
  "CONTRATO_GENERADO",
  "CANCELADA",
];

export const ETIQUETA_ESTADO_COTIZACION: Record<EstadoCotizacion, string> = {
  BORRADOR: "Borrador",
  ENVIADA: "Enviada",
  CONTRATO_GENERADO: "Contrato generado",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_COTIZACION: Record<EstadoCotizacion, TonoChip> = {
  BORRADOR: "neutro",
  ENVIADA: "azul",
  CONTRATO_GENERADO: "verde",
  CANCELADA: "rojo",
};

/** Una cotización que aún se puede editar, enviar o cancelar. */
export function cotizacionAbierta(cotizacion: Pick<CotizacionRenta, "estado">): boolean {
  return cotizacion.estado === "BORRADOR" || cotizacion.estado === "ENVIADA";
}

/* --------------------------------------------------------------- Expediente */

export const ETIQUETA_DOCUMENTO: Record<TipoDocumentoExpediente, string> = {
  IDENTIFICACION: "Identificación oficial",
  CONSTANCIA_FISCAL: "Constancia de situación fiscal",
  COMPROBANTE_DOMICILIO: "Comprobante de domicilio",
  ACTA_CONSTITUTIVA: "Acta constitutiva",
  PODER_REPRESENTANTE: "Poder del representante legal",
};

const DOCUMENTOS_PERSONA_FISICA: readonly TipoDocumentoExpediente[] = [
  "IDENTIFICACION",
  "CONSTANCIA_FISCAL",
  "COMPROBANTE_DOMICILIO",
];

/** Documentos que exige el expediente según el tipo de persona, en orden de captura. */
export const DOCUMENTOS_REQUERIDOS: Readonly<
  Record<TipoPersona, readonly TipoDocumentoExpediente[]>
> = {
  FISICA: DOCUMENTOS_PERSONA_FISICA,
  MORAL: [...DOCUMENTOS_PERSONA_FISICA, "ACTA_CONSTITUTIVA", "PODER_REPRESENTANTE"],
};

/** Documentos requeridos que aún no se entregan, en el orden de `DOCUMENTOS_REQUERIDOS`. */
export function documentosFaltantes(
  tipoPersona: TipoPersona,
  expediente: readonly DocumentoExpediente[],
): TipoDocumentoExpediente[] {
  return DOCUMENTOS_REQUERIDOS[tipoPersona].filter(
    (tipo) => !expediente.some((documento) => documento.tipo === tipo),
  );
}

/* -------------------------------------------------------------- Arrendatario */

/** Tipo de persona del destinatario; un cliente que ya no existe es un error de datos. */
export function tipoPersonaDe(
  destinatario: DestinatarioCotizacion,
  clientes: readonly Pick<Cliente, "id" | "tipoPersona">[],
): TipoPersona {
  if (destinatario.tipo === "PROSPECTO") return destinatario.prospecto.tipoPersona;
  const cliente = clientes.find((c) => c.id === destinatario.clienteId);
  if (!cliente) {
    throw new Error(`El cliente ${destinatario.clienteId} de la cotización no existe.`);
  }
  return cliente.tipoPersona;
}

/** Nombre del cliente o del prospecto; `undefined` si el cliente ya no está en el catálogo. */
export function nombreDestinatario(
  destinatario: DestinatarioCotizacion,
  clientes: readonly Pick<Cliente, "id" | "nombre">[],
): string | undefined {
  return destinatario.tipo === "PROSPECTO"
    ? destinatario.prospecto.nombre
    : clientes.find((c) => c.id === destinatario.clienteId)?.nombre;
}

/* ----------------------------------------------------------------- Apartado */

const PATRON_DESFASE = /([+-])(\d{2}):(\d{2})$/;

function dosDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Suma horas a un momento ISO y lo devuelve con el mismo desfase horario
 * (`Z` si no trae uno): "2026-12-13T10:00:00-06:00" + 72 = "2026-12-16T10:00:00-06:00".
 */
export function sumarHoras(momento: MomentoISO, horas: number): MomentoISO {
  const desfase = PATRON_DESFASE.exec(momento);
  const minutosDesfase = desfase
    ? (desfase[1] === "-" ? -1 : 1) * (Number(desfase[2]) * 60 + Number(desfase[3]))
    : 0;
  const local = new Date(
    Date.parse(momento) + horas * 3_600_000 + minutosDesfase * 60_000,
  );
  return (
    `${local.getUTCFullYear()}-${dosDigitos(local.getUTCMonth() + 1)}-${dosDigitos(local.getUTCDate())}` +
    `T${dosDigitos(local.getUTCHours())}:${dosDigitos(local.getUTCMinutes())}:${dosDigitos(local.getUTCSeconds())}` +
    (desfase ? desfase[0] : "Z")
  );
}

/** El apartado de una cotización enviada sigue en pie: vence justo a las 72 horas. */
export function apartadoVigente(
  cotizacion: Pick<CotizacionRenta, "estado" | "apartadoHasta">,
  ahora: MomentoISO,
): boolean {
  return (
    cotizacion.estado === "ENVIADA" &&
    cotizacion.apartadoHasta !== undefined &&
    Date.parse(ahora) < Date.parse(cotizacion.apartadoHasta)
  );
}

/** Cotización enviada cuyo apartado ya venció y aún no se libera. */
export function apartadoVencido(
  cotizacion: Pick<CotizacionRenta, "estado" | "apartadoHasta">,
  ahora: MomentoISO,
): boolean {
  return (
    cotizacion.estado === "ENVIADA" &&
    cotizacion.apartadoHasta !== undefined &&
    !apartadoVigente(cotizacion, ahora)
  );
}

/* ------------------------------------------------------------------ Reenvío */

/** Por dónde se reenvía una cotización (simulado). */
export type CanalReenvio = "WHATSAPP" | "CORREO";

export const ETIQUETA_CANAL_REENVIO: Record<CanalReenvio, string> = {
  WHATSAPP: "WhatsApp",
  CORREO: "Correo",
};

/** Lo que dice el mensaje de reenvío: la cotización, su local y su destinatario. */
export interface DatosDeReenvio {
  cotizacion: Pick<
    CotizacionRenta,
    "folio" | "rentaMensual" | "plazoMeses" | "vigenteHasta" | "apartadoHasta"
  >;
  destinatario: string;
  local: string;
  plaza: string;
}

/**
 * El mensaje con el que se reenvía una cotización: corto por WhatsApp y con
 * saludo y asunto por correo. Recuerda la renta, el plazo, la vigencia y hasta
 * cuándo sigue apartado el local.
 */
export function mensajeDeReenvio(
  { cotizacion, destinatario, local, plaza }: DatosDeReenvio,
  canal: CanalReenvio,
): string {
  const apartado = cotizacion.apartadoHasta
    ? ` El local sigue apartado hasta el ${formatMomento(cotizacion.apartadoHasta)}.`
    : "";
  const cuerpo =
    `te reenviamos la cotización ${cotizacion.folio} del local ${local} en ${plaza}: ` +
    `${formatMoneda(cotizacion.rentaMensual)} mensuales más IVA a ${cotizacion.plazoMeses} meses, ` +
    `vigente hasta el ${formatFecha(cotizacion.vigenteHasta)}.${apartado}`;
  if (canal === "WHATSAPP") {
    return `Hola, ${destinatario}: ${cuerpo} ¿Agendamos la firma?`;
  }
  return (
    `Asunto: Cotización ${cotizacion.folio} · Local ${local}\n\n` +
    `Estimado(a) ${destinatario}:\n\n` +
    `${cuerpo.charAt(0).toUpperCase()}${cuerpo.slice(1)}\n\n` +
    "Quedamos atentos para agendar la firma del contrato."
  );
}

/** Otra cotización del local, distinta de `salvoId`, que lo tiene apartado ahora. */
export function otraCotizacionApartando(
  localId: string,
  cotizaciones: readonly CotizacionRenta[],
  ahora: MomentoISO,
  salvoId?: string,
): CotizacionRenta | undefined {
  return cotizaciones.find(
    (c) => c.localId === localId && c.id !== salvoId && apartadoVigente(c, ahora),
  );
}

/** Un contrato del local en alguno de los estados dados. */
export function contratoDelLocalEn(
  localId: string,
  contratos: readonly ContratoRenta[],
  estados: readonly ContratoRenta["estado"][],
): ContratoRenta | undefined {
  return contratos.find((c) => c.localId === localId && estados.includes(c.estado));
}

/** Un local se puede cotizar o apartar si está disponible o ya en cotización. */
export function localCotizable(local: Pick<Local, "estatus">): boolean {
  return local.estatus === "DISPONIBLE" || local.estatus === "EN_COTIZACION";
}

/**
 * Un local en cotización se libera (vuelve a disponible) solo si nadie más lo
 * retiene: ni otra cotización con apartado vigente ni un contrato en firma
 * (decisión 7).
 */
export function localLiberable(
  local: Pick<Local, "id" | "estatus">,
  cotizaciones: readonly CotizacionRenta[],
  contratos: readonly ContratoRenta[],
  ahora: MomentoISO,
  salvoId?: string,
): boolean {
  return (
    local.estatus === "EN_COTIZACION" &&
    otraCotizacionApartando(local.id, cotizaciones, ahora, salvoId) === undefined &&
    contratoDelLocalEn(local.id, contratos, ["EN_FIRMA"]) === undefined
  );
}

/** La cotización enviada ya pasó su vigencia. */
export function vigenciaVencida(
  cotizacion: Pick<CotizacionRenta, "vigenteHasta">,
  hoy: FechaISO,
): boolean {
  return cotizacion.vigenteHasta < hoy;
}

/* ------------------------------------------------------------------ Ofertas */

type TerminosOfrecidos = Pick<OfertaRenta, "rentaMensual" | "plazoMeses" | "mesesGracia">;

/** ¿Cambió algún término que se ofrece (renta, plazo o gracia)? */
export function hayOfertaNueva(
  antes: TerminosOfrecidos,
  despues: TerminosOfrecidos,
): boolean {
  return (
    antes.rentaMensual !== despues.rentaMensual ||
    antes.plazoMeses !== despues.plazoMeses ||
    antes.mesesGracia !== despues.mesesGracia
  );
}

/** Oferta con los términos dados, firmada por un vendedor. */
export function ofertaDe(
  terminos: TerminosOfrecidos,
  vendedorId: string,
  momento: MomentoISO,
): OfertaRenta {
  return {
    momento,
    vendedorId,
    rentaMensual: terminos.rentaMensual,
    plazoMeses: terminos.plazoMeses,
    mesesGracia: terminos.mesesGracia,
  };
}

/** Diferencia de renta contra la oferta anterior; `null` en la primera. */
export function diferenciaContraAnterior(
  ofertas: readonly OfertaRenta[],
  indice: number,
): number | null {
  return indice > 0
    ? ofertas[indice].rentaMensual - ofertas[indice - 1].rentaMensual
    : null;
}

/* ------------------------------------------------------- Resumen económico */

export interface ResumenEconomico {
  /** Renta por todo el plazo, antes de actualizaciones anuales. */
  valorTotal: number;
  /** Depósito más la primera renta (cero si hay gracia). */
  primerPago: number;
  /** Renta menos mínimo (negativa bajo el mínimo). */
  diferenciaMinimo: number;
  /** Diferencia como % del mínimo. */
  diferenciaPct: number;
  /** Diferencia contra el mínimo acumulada en todo el plazo. */
  diferenciaPlazo: number;
}

export function resumenEconomico(
  terminos: TerminosRenta,
  minimo: number,
): ResumenEconomico {
  const { rentaMensual, plazoMeses, depositoMeses, mesesGracia } = terminos;
  const { diferencia, diferenciaPct } = rentaVsMinimo(rentaMensual, minimo);
  return {
    valorTotal: rentaMensual * plazoMeses,
    primerPago: (mesesGracia > 0 ? 0 : rentaMensual) + rentaMensual * depositoMeses,
    diferenciaMinimo: diferencia,
    diferenciaPct,
    diferenciaPlazo: diferencia * plazoMeses,
  };
}

/* --------------------------------------------------------- Excepción de precio */

/** Título de la solicitud: local, arrendatario y cuánto queda bajo el mínimo (decisión 8). */
export function tituloExcepcion(
  codigoLocal: string,
  arrendatario: string,
  renta: number,
  minimo: number,
): string {
  return `Local ${codigoLocal} · ${arrendatario} · ${formatMoneda(minimo - renta)} bajo el mínimo`;
}

export function detalleExcepcion(
  renta: number,
  minimo: number,
  plazoMeses: number,
): string {
  const { diferenciaPct } = rentaVsMinimo(renta, minimo);
  return `Renta de ${formatMoneda(renta)} contra un mínimo de ${formatMoneda(minimo)} (${formatPorcentaje(diferenciaPct / 100)}), por ${plazoMeses} meses.`;
}

/** Dónde va una excepción: espera a Dirección, espera a quien la aplica, o ya se resolvió. */
export type SituacionExcepcion =
  "POR_AUTORIZAR" | "POR_APLICAR" | "APLICADA" | "RECHAZADA" | "CANCELADA";

export function situacionExcepcion(autorizacion: Autorizacion): SituacionExcepcion {
  switch (autorizacion.estado) {
    case "PENDIENTE":
      return pasoActual(autorizacion) === autorizacion.pasos[0]
        ? "POR_AUTORIZAR"
        : "POR_APLICAR";
    case "AUTORIZADA":
      return "APLICADA";
    case "RECHAZADA":
      return "RECHAZADA";
    case "CANCELADA":
      return "CANCELADA";
  }
}

export const ETIQUETA_SITUACION_EXCEPCION: Record<SituacionExcepcion, string> = {
  POR_AUTORIZAR: "Espera a Dirección",
  POR_APLICAR: "Espera su aplicación",
  APLICADA: "Aplicada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
};

export const TONO_SITUACION_EXCEPCION: Record<SituacionExcepcion, TonoChip> = {
  POR_AUTORIZAR: "ambar",
  POR_APLICAR: "morado",
  APLICADA: "verde",
  RECHAZADA: "rojo",
  CANCELADA: "neutro",
};

/* ------------------------------------------------------------------- Pasos */

export type EstadoPaso = "HECHO" | "ACTUAL" | "PENDIENTE";

export interface PasoCotizacion {
  numero: number;
  titulo: string;
  nota: string;
  estado: EstadoPaso;
}

/** Los cinco pasos del proceso, derivados del estado real de la cotización y su contrato. */
export function derivarPasos(entrada: {
  arrendatario: string;
  cotizacion: Pick<CotizacionRenta, "folio" | "estado">;
  candados: readonly Candado[];
  excepcionPendiente: boolean;
  contrato?: Pick<ContratoRenta, "folio" | "estado">;
}): PasoCotizacion[] {
  const { cotizacion, candados, excepcionPendiente, contrato } = entrada;
  const fallas = candados.filter((c) => c.estado === "FALLA").length;
  const firmado = contrato?.estado === "VIGENTE" || contrato?.estado === "TERMINADO";
  const actual = firmado
    ? 6
    : contrato
      ? 5
      : cotizacion.estado === "CANCELADA"
        ? 0
        : cotizacion.estado === "BORRADOR"
          ? 2
          : excepcionPendiente || fallas > 0
            ? 3
            : 4;
  const notaCandados = excepcionPendiente
    ? "En espera de la excepción de precio"
    : fallas > 0
      ? `${fallas} ${fallas === 1 ? "pendiente" : "pendientes"}`
      : "Todos cumplen";
  const base: Omit<PasoCotizacion, "estado">[] = [
    { numero: 1, titulo: "Arrendatario", nota: entrada.arrendatario },
    {
      numero: 2,
      titulo: "Cotización oficial",
      nota:
        cotizacion.estado === "BORRADOR"
          ? `${cotizacion.folio} sin enviar`
          : cotizacion.folio,
    },
    { numero: 3, titulo: "Validación de candados", nota: notaCandados },
    {
      numero: 4,
      titulo: "Contrato",
      nota: contrato
        ? contrato.folio
        : actual === 4
          ? "Listo para generar"
          : "Por generar",
    },
    {
      numero: 5,
      titulo: "Firma",
      nota: firmado
        ? "Firmado"
        : contrato?.estado === "EN_FIRMA"
          ? "En firma"
          : "Pendiente",
    },
  ];
  return base.map((paso) => ({
    ...paso,
    estado:
      paso.numero < actual ? "HECHO" : paso.numero === actual ? "ACTUAL" : "PENDIENTE",
  }));
}

/* ------------------------------------------------------- Quién ve qué (d. 10) */

/** Quien tiene alguno de estos permisos ve todas las cotizaciones; los demás, solo las suyas. */
export const PERMISOS_VER_TODAS: readonly string[] = [
  "inmuebles.contratos.generar",
  "inmuebles.excepciones.aplicar",
  "inmuebles.excepciones.autorizar",
];

export function veTodasLasCotizaciones(
  tienePermiso: (codigo: string) => boolean,
): boolean {
  return PERMISOS_VER_TODAS.some(tienePermiso);
}

/** Las cotizaciones que le tocan a un usuario; sin usuario no se ve ninguna. */
export function cotizacionesVisibles<T extends Pick<CotizacionRenta, "vendedorId">>(
  cotizaciones: readonly T[],
  usuarioId: string | undefined,
  veTodas: boolean,
): T[] {
  if (veTodas) return [...cotizaciones];
  return usuarioId === undefined
    ? []
    : cotizaciones.filter((c) => c.vendedorId === usuarioId);
}
