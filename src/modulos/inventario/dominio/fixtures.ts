import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";

import { PASO_REPOSICION, TIPO_AUTORIZACION_REPOSICION } from "./reposicion";
import type {
  DanoDeMercancia,
  MovimientoDeCascos,
  MovimientoInventario,
  SolicitudDeReposicion,
} from "./tipos";

/** Constructores de datos mínimos para las pruebas del módulo de inventario. */

const MOMENTO = "2026-12-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Daño de 3 piezas a costo 100, recién registrado y pendiente de evaluar. */
export function unDano(parcial: Partial<DanoDeMercancia> = {}): DanoDeMercancia {
  return {
    ...BASE,
    id: "dan-1",
    folio: "DAN-2026-0001",
    productoId: "prod-1",
    almacenId: "alm-1",
    cantidad: 3,
    tipoDano: "ROTO",
    descripcion: "Llegó roto",
    fecha: "2026-12-01",
    costoUnitario: 100,
    disposicion: "PENDIENTE_DE_EVALUAR",
    estatus: "POR_REALIZAR",
    registradoPor: "usr-1",
    adjuntos: [],
    ...parcial,
  };
}

/** Salida manual (consumo a proyecto) de 10 piezas en el almacén `alm-1`. */
export function unMovimiento(
  parcial: Partial<MovimientoInventario> = {},
): MovimientoInventario {
  return {
    ...BASE,
    id: "minv-1",
    tipo: "SALIDA",
    origen: "MANUAL",
    productoId: "prod-1",
    almacenId: "alm-1",
    fecha: "2026-12-01",
    cantidad: 10,
    costoUnitario: 100,
    referencia: "SAL-2026-0001",
    proyectoId: "proy-1",
    registradoPor: "usr-1",
    ...parcial,
  };
}

/** Solicitud de reposición `rep-1` de la matriz, con una partida de 10 a 100. */
export function unaSolicitud(
  parcial: Partial<SolicitudDeReposicion> = {},
): SolicitudDeReposicion {
  return {
    ...BASE,
    id: "rep-1",
    folio: "REP-2026-0001",
    almacenId: "alm-1",
    fecha: "2026-12-01",
    partidas: [{ productoId: "prod-1", cantidad: 10, costoUnitario: 100 }],
    solicitadaPor: "usr-1",
    ...parcial,
  };
}

/** Autorización PENDIENTE de la orden sugerida `rep-1`. */
export function unaAutorizacion(parcial: Partial<Autorizacion> = {}): Autorizacion {
  return {
    ...BASE,
    id: "aut-1",
    folio: "AUT-2026-0001",
    tipo: TIPO_AUTORIZACION_REPOSICION,
    titulo: "Orden sugerida",
    detalle: "",
    importe: 1_000,
    origen: {
      id: "rep-1",
      ruta: "/inventario/cobertura?reposicion=rep-1",
      etiqueta: "REP",
    },
    solicitadaPor: "usr-1",
    motivo: "Prueba",
    pasos: [{ ...PASO_REPOSICION }],
    estado: "PENDIENTE",
    ...parcial,
  };
}

/** Salida de un casco Tipo 42 al cliente `cli-1` en la matriz. */
export function unMovimientoDeCascos(
  parcial: Partial<MovimientoDeCascos> = {},
): MovimientoDeCascos {
  return {
    ...BASE,
    id: "csc-1",
    clienteId: "cli-1",
    tipo: "TIPO_42",
    sentido: "SALIDA",
    cantidad: 1,
    fecha: "2026-12-01",
    referencia: "Pedido 1",
    registradoPor: "usr-1",
    ...parcial,
  };
}
