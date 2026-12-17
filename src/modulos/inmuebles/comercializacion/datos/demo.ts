import type { SemillaAutorizacion } from "@/nucleo/autorizaciones";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { Giro } from "../../dominio/tipos";
import { campanasDemoDe } from "../../operacion/datos/campanas-demo";
import { PASOS_EXCEPCION, TIPO_EXCEPCION } from "../dominio/excepcion";
import type { ProspectoRenta } from "../dominio/tipos";

/*
 * Datos planos de las excepciones de precio de demostración (decisión 17). El
 * aporte importa este archivo para declarar sus autorizaciones, así que solo
 * importa tipos y fechas: nada de semillas, repositorios ni servicios. La
 * semilla de cotizaciones toma de aquí id, folio, local y términos de las dos
 * cotizaciones bajo el mínimo, y una prueba comprueba que coincidan.
 */

/** Sucursal de las dos excepciones de demostración (Matriz Monterrey). */
export const SUCURSAL_DEMO = "suc-001";
/** Resolutores de la excepción ya aplicada: dos personas, porque nadie resuelve dos pasos. */
export const RESOLUTOR_DIRECCION = "usr-001";
export const RESOLUTOR_APLICACION = "usr-003";

/** Una cotización bajo el mínimo con su excepción de demostración. */
export interface ExcepcionDemo {
  cotizacionId: string;
  /** El `NNNN` del folio `CRE-<año de hoy>-NNNN`. */
  numeroFolio: number;
  localId: string;
  vendedorId: string;
  prospecto: ProspectoRenta;
  giro: Giro;
  nombreComercial: string;
  rentaMensual: number;
  plazoMeses: number;
  /** Título y detalle de la solicitud tal como los arma el servicio. */
  titulo: string;
  detalle: string;
  motivo: string;
  estado: "PENDIENTE" | "AUTORIZADA";
  /** Días antes de hoy en que se envió y se solicitó la excepción. */
  diasDesdeSolicitud: number;
}

/** Las dos campañas de la Matriz a las que llegaron los prospectos de demostración. */
const [CAMPANA_REDES, CAMPANA_REFERIDOS] = campanasDemoDe(SUCURSAL_DEMO);

/** La primera ya está autorizada y aplicada; la segunda espera a Dirección. */
export const EXCEPCIONES_DEMO: readonly ExcepcionDemo[] = [
  {
    cotizacionId: "cre-0008",
    numeroFolio: 1,
    localId: "loc-0004",
    vendedorId: "usr-010",
    prospecto: {
      nombre: "Café Raíz de Montaña, S.A. de C.V.",
      rfc: "CRM190514AB3",
      tipoPersona: "MORAL",
      contacto: "81 4120 3388",
      origen: "REDES",
      campanaId: CAMPANA_REDES,
    },
    giro: "alimentos",
    nombreComercial: "Café Raíz",
    rentaMensual: 35_000,
    plazoMeses: 36,
    titulo: "Local A-04 · Café Raíz de Montaña, S.A. de C.V. · $2,765.00 bajo el mínimo",
    detalle: "Renta de $35,000.00 contra un mínimo de $37,765.00 (-7.3%), por 36 meses.",
    motivo:
      "Cadena regional con tres sucursales; firma a 36 meses y abre en la temporada navideña.",
    estado: "AUTORIZADA",
    diasDesdeSolicitud: 5,
  },
  {
    cotizacionId: "cre-0009",
    numeroFolio: 2,
    localId: "loc-0132",
    vendedorId: "usr-011",
    prospecto: {
      nombre: "Mariana Treviño Leal",
      rfc: "TELM900312QW5",
      tipoPersona: "FISICA",
      contacto: "mariana.trevino@correo.ejemplo.mx",
      origen: "REFERIDO",
      campanaId: CAMPANA_REFERIDOS,
    },
    giro: "bienestar",
    nombreComercial: "Estudio Lumbre",
    rentaMensual: 25_500,
    plazoMeses: 18,
    titulo: "Local L-08 · Mariana Treviño Leal · $1,815.00 bajo el mínimo",
    detalle: "Renta de $25,500.00 contra un mínimo de $27,315.00 (-6.6%), por 18 meses.",
    motivo:
      "El local lleva más de un año libre y la prospecta paga seis meses por adelantado.",
    estado: "PENDIENTE",
    diasDesdeSolicitud: 1,
  },
];

/** Folio `CRE-<año de hoy>-NNNN` de una cotización de demostración. */
export function folioDemo(
  excepcion: Pick<ExcepcionDemo, "numeroFolio">,
  hoy: FechaISO,
): string {
  return `CRE-${anioDe(hoy)}-${String(excepcion.numeroFolio).padStart(4, "0")}`;
}

/** Momento a las `hora` de `dias` días antes de hoy, en la hora del centro. */
export function momentoDemo(hoy: FechaISO, dias: number, hora: string): MomentoISO {
  return `${sumarDias(hoy, -dias)}T${hora}-06:00`;
}

/** Las autorizaciones de las dos excepciones (el núcleo les pone id y folio). */
export function autorizacionesDemo(hoy: FechaISO): SemillaAutorizacion[] {
  return EXCEPCIONES_DEMO.map((excepcion) => {
    const folio = folioDemo(excepcion, hoy);
    const autorizada = excepcion.estado === "AUTORIZADA";
    const dias = excepcion.diasDesdeSolicitud;
    const [direccion, aplicacion] = PASOS_EXCEPCION;
    return {
      sucursalId: SUCURSAL_DEMO,
      tipo: TIPO_EXCEPCION,
      titulo: excepcion.titulo,
      detalle: excepcion.detalle,
      importe: excepcion.rentaMensual,
      origen: {
        id: excepcion.cotizacionId,
        ruta: `/inmuebles/cotizaciones/${folio}`,
        etiqueta: folio,
      },
      solicitadaPor: excepcion.vendedorId,
      motivo: excepcion.motivo,
      pasos: autorizada
        ? [
            {
              ...direccion,
              decision: "AUTORIZAR",
              resueltoPor: RESOLUTOR_DIRECCION,
              resueltoEn: momentoDemo(hoy, dias - 1, "12:30:00"),
              comentario: "Autorizada por la ocupación de la plaza.",
            },
            {
              ...aplicacion,
              decision: "AUTORIZAR",
              resueltoPor: RESOLUTOR_APLICACION,
              resueltoEn: momentoDemo(hoy, dias - 2, "09:15:00"),
              comentario: "Aplicada al local.",
            },
          ]
        : PASOS_EXCEPCION.map((paso) => ({ ...paso })),
      estado: excepcion.estado,
    };
  });
}
