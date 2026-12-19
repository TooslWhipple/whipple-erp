import type {
  CompromisoDeCapital,
  DatosDelPortalInversionista,
  Fondo,
  Inversionista,
  MovimientoDeCapital,
  ReporteDeFondo,
} from "./tipos";

/*
 * Constructores de datos mínimos para las pruebas del portal de
 * inversionistas (sub-plan 20). El módulo no importa fixtures de otro módulo
 * (C1.4).
 */

const MOMENTO = "2026-12-01T09:00:00-06:00";
const BASE = { creadoEn: MOMENTO, actualizadoEn: MOMENTO };

export const INVERSIONISTA = "inv-1";
export const FONDO = "fon-1";

export function unInversionista(parcial: Partial<Inversionista> = {}): Inversionista {
  return {
    ...BASE,
    id: INVERSIONISTA,
    nombre: "Patricia Elizondo Garza",
    correo: "patricia@demo.test",
    activo: true,
    ...parcial,
  };
}

export function unFondo(parcial: Partial<Fondo> = {}): Fondo {
  return {
    ...BASE,
    id: FONDO,
    nombre: "Fondo de prueba",
    estrategia: "Plazas comerciales",
    fechaDeInicio: "2025-01-01",
    capitalObjetivo: 5_000_000,
    ...parcial,
  };
}

export function unCompromiso(
  parcial: Partial<CompromisoDeCapital> = {},
): CompromisoDeCapital {
  return {
    ...BASE,
    id: "cpc-1",
    inversionistaId: INVERSIONISTA,
    fondoId: FONDO,
    montoComprometido: 1_000_000,
    fecha: "2025-01-01",
    ...parcial,
  };
}

export function unMovimiento(
  parcial: Partial<MovimientoDeCapital> = {},
): MovimientoDeCapital {
  return {
    ...BASE,
    id: "mvc-1",
    inversionistaId: INVERSIONISTA,
    fondoId: FONDO,
    tipo: "APORTACION",
    monto: 100_000,
    fecha: "2025-02-10",
    concepto: "Llamada de capital",
    ...parcial,
  };
}

export function unReporte(parcial: Partial<ReporteDeFondo> = {}): ReporteDeFondo {
  return {
    ...BASE,
    id: "rfo-1",
    fondoId: FONDO,
    trimestre: "2025-T1",
    fechaDeCorte: "2025-03-31",
    valorNeto: 1_000_000,
    comentario: "Sin novedades",
    ...parcial,
  };
}

/** Datos de un inversionista en un fondo; lo que no se pasa queda vacío. */
export function unosDatos(
  parcial: Partial<DatosDelPortalInversionista> = {},
): DatosDelPortalInversionista {
  return {
    inversionista: unInversionista(),
    fondos: [unFondo()],
    compromisos: [],
    movimientos: [],
    reportes: [],
    aportadoDelFondo: {},
    ...parcial,
  };
}
