import type { Autorizacion } from "@/nucleo/autorizaciones";

import { REGLA_INPC } from "../../dominio/fixtures";
import { PASOS_EXCEPCION, TIPO_EXCEPCION } from "./excepcion";
import type { CotizacionRenta } from "./tipos";

/** Constructores de datos mínimos para las pruebas de comercialización. */

const MOMENTO = "2026-12-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/**
 * Cotización enviada del local `loc-1` de las pruebas de inmuebles (mínimo
 * $9,000) para el cliente `cli-0001`: renta $9,500 a 12 meses, vigente hasta
 * el 2026-12-16 y con el apartado hasta el 2026-12-04 a las 9:00.
 */
export function crearCotizacion(parcial: Partial<CotizacionRenta> = {}): CotizacionRenta {
  return {
    ...BASE,
    id: "cre-1",
    folio: "CRE-2026-0001",
    localId: "loc-1",
    destinatario: { tipo: "CLIENTE", clienteId: "cli-0001" },
    giro: "alimentos",
    nombreComercial: "Café de prueba",
    rentaMensual: 9_500,
    plazoMeses: 12,
    depositoMeses: 1,
    mesesGracia: 0,
    inicioContrato: "2027-01-01",
    reglaPactada: REGLA_INPC,
    emitidaEl: "2026-12-01",
    vigenteHasta: "2026-12-16",
    apartadoHasta: "2026-12-04T09:00:00-06:00",
    vendedorId: "usr-010",
    estado: "ENVIADA",
    ofertas: [
      {
        momento: MOMENTO,
        vendedorId: "usr-010",
        rentaMensual: 9_500,
        plazoMeses: 12,
        mesesGracia: 0,
      },
    ],
    expediente: [],
    ...parcial,
  };
}

/** Excepción de precio de la cotización `cre-1`, pendiente, por $8,500. */
export function crearExcepcion(parcial: Partial<Autorizacion> = {}): Autorizacion {
  return {
    ...BASE,
    id: "aut-1",
    folio: "AUT-2026-0001",
    tipo: TIPO_EXCEPCION,
    titulo: "Excepción de prueba",
    detalle: "Detalle",
    importe: 8_500,
    origen: {
      id: "cre-1",
      ruta: "/inmuebles/cotizaciones/CRE-2026-0001",
      etiqueta: "CRE-2026-0001",
    },
    solicitadaPor: "usr-010",
    motivo: "Cliente ancla",
    pasos: PASOS_EXCEPCION.map((paso) => ({ ...paso })),
    estado: "PENDIENTE",
    ...parcial,
  };
}
