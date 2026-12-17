import { repoProductos } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import {
  autorizacionVigente,
  pasoActual,
  repoAutorizaciones,
  solicitarAutorizacion,
  type Autorizacion,
} from "@/nucleo/autorizaciones";
import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  TIPO_AUTORIZACION_COTIZADOR,
  aprobacionCubre,
  descuentoEnPesos,
  resumenDePartidas,
  type FichaDeAutocotizacion,
  type ResumenDelCotizador,
} from "../dominio/cotizador";
import type { Cotizacion } from "../dominio/tipos";
import { repoAutocotizaciones } from "./repositorios-aprobaciones";
import { repoCotizaciones } from "./repositorios";

/*
 * Candado de aprobación del cotizador (decisión 5): vive en el servicio, no en
 * la pantalla. No importa `servicios.ts`, para que `enviarCotizacion` pueda
 * importarlo sin cerrar un ciclo.
 */

/** Ruta del cotizador con una cotización abierta: el origen de su autorización. */
export function rutaDeAutocotizacion(cotizacionId: string): string {
  return `/ventas/cotizador?id=${cotizacionId}`;
}

/** La ficha del cotizador de una cotización, si la tiene (de cualquier sucursal). */
export async function fichaDeCotizacion(
  cotizacionId: string,
): Promise<FichaDeAutocotizacion | undefined> {
  return (await repoAutocotizaciones.listarTodas()).find(
    (ficha) => ficha.cotizacionId === cotizacionId,
  );
}

/** Lo que exige hoy una cotización con ficha y la autorización que la ampara. */
export interface AprobacionDeCotizacion {
  resumen: ResumenDelCotizador;
  descuento: number;
  autorizacion?: Autorizacion;
  cubre: boolean;
}

/**
 * Recalcula con las partidas reales de la cotización y los costos de este
 * momento: si alguien bajó un precio desde Cotizaciones, la exigencia lo ve.
 */
export async function aprobacionDeCotizacion(
  cotizacion: Cotizacion,
  ficha: FichaDeAutocotizacion,
): Promise<AprobacionDeCotizacion> {
  const [productos, autorizaciones] = await Promise.all([
    repoProductos.listarTodas(),
    repoAutorizaciones.listarTodas(),
  ]);
  const resumen = resumenDePartidas(
    cotizacion.partidas,
    productos,
    ficha.tipoCambio,
    cotizacion.tasaIva,
  );
  const descuento = descuentoEnPesos(resumen);
  const autorizacion = autorizacionVigente(
    TIPO_AUTORIZACION_COTIZADOR,
    cotizacion.id,
    autorizaciones,
  );
  return {
    resumen,
    descuento,
    autorizacion,
    cubre:
      resumen.pasos.length === 0 ||
      aprobacionCubre(autorizacion, resumen.pasos, descuento),
  };
}

/** Una autocotización de la sucursal visible, con su ficha y lo que hoy exige. */
export interface AutocotizacionGuardada {
  cotizacion: Cotizacion;
  ficha: FichaDeAutocotizacion;
  aprobacion: AprobacionDeCotizacion;
}

/** Lo que el cotizador abre con `?id=`: `null` si no existe, no es visible o no se armó en el cotizador. */
export async function autocotizacionGuardada(
  cotizacionId: string,
): Promise<AutocotizacionGuardada | null> {
  const [cotizacion, ficha] = await Promise.all([
    repoCotizaciones.obtener(cotizacionId),
    fichaDeCotizacion(cotizacionId),
  ]);
  if (!cotizacion || !ficha) return null;
  return {
    cotizacion,
    ficha,
    aprobacion: await aprobacionDeCotizacion(cotizacion, ficha),
  };
}

/** Por qué la autorización no ampara el envío, en palabras del vendedor. */
function motivoDelCandado(aprobacion: AprobacionDeCotizacion, folio: string): string {
  const { autorizacion } = aprobacion;
  const quienes = aprobacion.resumen.pasos.map((p) => p.etiqueta).join(" y ");
  switch (autorizacion?.estado) {
    case "PENDIENTE":
      return `La cotización ${folio} espera la autorización de ${pasoActual(autorizacion)?.etiqueta ?? quienes} (${autorizacion.folio}).`;
    case "RECHAZADA": {
      const rechazo = autorizacion.pasos.find((p) => p.decision === "RECHAZAR");
      return `Rechazaron el descuento de la cotización ${folio}${rechazo?.comentario ? `: ${rechazo.comentario}` : "."} Ajusta el descuento o vuelve a solicitarla.`;
    }
    case "AUTORIZADA":
      return `El descuento de la cotización ${folio} subió a ${formatMoneda(aprobacion.descuento)} después de autorizarse: vuelve a solicitar la autorización.`;
    default:
      return `La cotización ${folio} lleva ${formatPorcentaje(aprobacion.resumen.ahorroContraLista)} de descuento contra lista y un margen de ${formatPorcentaje(aprobacion.resumen.margen)}: necesita la autorización de ${quienes}. Solicítala desde el cotizador.`;
  }
}

/**
 * Se engancha en `enviarCotizacion`: con el cotizador prendido, una cotización
 * con ficha cuyas partidas de hoy exigen aprobación solo se envía si la
 * autorización vigente la cubre. Sin ficha o con la solución apagada, no-op.
 */
export async function exigirAprobacionDeCotizacion(cotizacionId: string): Promise<void> {
  if (!(await solucionPrendida("cotizador"))) return;
  const ficha = await fichaDeCotizacion(cotizacionId);
  if (!ficha) return;
  const cotizacion = (await repoCotizaciones.listarTodas()).find(
    (c) => c.id === cotizacionId,
  );
  if (!cotizacion) return;
  const aprobacion = await aprobacionDeCotizacion(cotizacion, ficha);
  if (!aprobacion.cubre) {
    throw new ErrorDeNegocio(motivoDelCandado(aprobacion, cotizacion.folio));
  }
}

/**
 * Pide la autorización del descuento de una cotización del cotizador, con los
 * pasos que hoy exige y el descuento en pesos como importe.
 */
export async function solicitarAprobacionDeCotizacion(
  cotizacionId: string,
  motivo: string,
): Promise<Autorizacion> {
  const ficha = await fichaDeCotizacion(cotizacionId);
  const cotizacion = await repoCotizaciones.obtener(cotizacionId);
  if (!ficha || !cotizacion) {
    throw new ErrorDeNegocio(
      "Solo se pide autorización de una cotización guardada en el cotizador, en su sucursal.",
    );
  }
  if (cotizacion.estado !== "BORRADOR") {
    throw new ErrorDeNegocio("La cotización ya se envió: no necesita autorización.");
  }
  const aprobacion = await aprobacionDeCotizacion(cotizacion, ficha);
  if (aprobacion.resumen.pasos.length === 0) {
    throw new ErrorDeNegocio("La cotización no necesita autorización: envíala.");
  }
  if (aprobacion.cubre) {
    throw new ErrorDeNegocio("La autorización vigente ya cubre este descuento.");
  }
  const autorizacion = await solicitarAutorizacion({
    tipo: TIPO_AUTORIZACION_COTIZADOR,
    titulo: `Descuento de la cotización ${cotizacion.folio}`,
    detalle: `${formatPorcentaje(aprobacion.resumen.ahorroContraLista)} contra lista y margen de ${formatPorcentaje(aprobacion.resumen.margen)}.`,
    importe: aprobacion.descuento,
    motivo,
    origen: {
      id: cotizacion.id,
      ruta: rutaDeAutocotizacion(cotizacion.id),
      etiqueta: cotizacion.folio,
    },
    pasos: aprobacion.resumen.pasos,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoCotizaciones.coleccion,
    etiqueta: "Cotizaciones",
    entidadId: cotizacion.id,
    descripcion: `Cotización ${cotizacion.folio}: descuento enviado a autorizar (${autorizacion.folio})`,
  });
  return autorizacion;
}
