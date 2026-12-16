import type { TonoChip } from "@/components/shared";
import { redondearCantidad } from "@/modulos/inventario";
import { sumar } from "@/nucleo/dinero";
import { normalizarBusqueda } from "@/nucleo/formato";
import {
  ErrorDeNegocio,
  type EntidadDeSucursal,
  type FechaISO,
  type MomentoISO,
} from "@/nucleo/tipos";

import { validarGastos, type CosteoDeRecepcion, type GastoDeCosteo } from "./costeo";
import type { LineaRecepcion, OrdenCompra, Recepcion } from "./tipos";

/*
 * Recepción de mercancía con estatus (captura `p10-2`, decisión 9 del
 * sub-plan 10b): el estatus vive en un expediente aparte, ligado a la orden y,
 * ya capturada, a su recepción. Una recepción sin expediente (las sembradas y
 * las del diálogo de la orden) es `CAPTURADO`.
 */

export type EstatusDeRecepcion = "PRECAPTURADO" | "CAPTURADO" | "COSTEADO";

/** En el orden del flujo: no se salta ni se regresa ningún paso. */
const ESTATUS_DE_RECEPCION: readonly EstatusDeRecepcion[] = [
  "PRECAPTURADO",
  "CAPTURADO",
  "COSTEADO",
];

export const ETIQUETA_ESTATUS_RECEPCION: Record<EstatusDeRecepcion, string> = {
  PRECAPTURADO: "Precapturado",
  CAPTURADO: "Capturado",
  COSTEADO: "Costeado",
};

/** Verde, azul y morado, como la captura. */
export const TONO_ESTATUS_RECEPCION: Record<EstatusDeRecepcion, TonoChip> = {
  PRECAPTURADO: "verde",
  CAPTURADO: "azul",
  COSTEADO: "morado",
};

/** El expediente de una recepción: precaptura, captura y costeo. */
export interface ExpedienteDeRecepcion extends EntidadDeSucursal {
  ordenId: string;
  almacenId: string;
  /** La recepción creada al capturar; una precaptura no la tiene. */
  recepcionId?: string;
  estatus: EstatusDeRecepcion;
  /** Lo que anotó el almacén al precapturar (no mueve inventario). */
  lineas: LineaRecepcion[];
  notas?: string;
  precapturadoEn?: MomentoISO;
  precapturadoPor?: string;
  capturadoEn?: MomentoISO;
  costeadoEn?: MomentoISO;
  costeadoPor?: string;
  gastos: GastoDeCosteo[];
  costeo?: CosteoDeRecepcion;
}

/** El expediente de una recepción, si lo tiene. */
export function expedienteDeRecepcion(
  recepcionId: string,
  expedientes: readonly ExpedienteDeRecepcion[],
): ExpedienteDeRecepcion | undefined {
  return expedientes.find((e) => e.recepcionId === recepcionId);
}

/** El estatus de una recepción: el de su expediente o, sin él, `CAPTURADO`. */
export function estatusDeRecepcion(
  recepcion: Pick<Recepcion, "id">,
  expedientes: readonly ExpedienteDeRecepcion[],
): EstatusDeRecepcion {
  return expedienteDeRecepcion(recepcion.id, expedientes)?.estatus ?? "CAPTURADO";
}

/**
 * Valida el paso de un estatus al siguiente: solo en orden, sin saltos ni
 * vueltas; costear exige `CAPTURADO` y gastos válidos. Devuelve el destino.
 */
export function transicionDeRecepcion(
  actual: EstatusDeRecepcion,
  destino: EstatusDeRecepcion,
  gastos: readonly GastoDeCosteo[] = [],
): EstatusDeRecepcion {
  const desde = ESTATUS_DE_RECEPCION.indexOf(actual);
  const hasta = ESTATUS_DE_RECEPCION.indexOf(destino);
  if (destino === "COSTEADO" && actual === "COSTEADO") {
    throw new ErrorDeNegocio("La recepción ya está costeada: no se vuelve a costear.");
  }
  if (hasta !== desde + 1) {
    throw new ErrorDeNegocio(
      `Una recepción ${ETIQUETA_ESTATUS_RECEPCION[actual].toLowerCase()} no pasa a ${ETIQUETA_ESTATUS_RECEPCION[destino].toLowerCase()}.`,
    );
  }
  if (destino === "COSTEADO") {
    validarGastos(gastos);
  }
  return destino;
}

/** Recepciones de una orden por fecha, luego por `creadoEn` y luego por id. */
function recepcionesDeOrden(
  ordenId: string,
  recepciones: readonly Recepcion[],
): Recepcion[] {
  return recepciones
    .filter((r) => r.ordenId === ordenId)
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.creadoEn.localeCompare(b.creadoEn) ||
        a.id.localeCompare(b.id),
    );
}

/** Folio derivado de una recepción: `<folio de la orden>-R<n>`, en orden de llegada. */
export function folioDeRecepcion(
  orden: Pick<OrdenCompra, "id" | "folio">,
  recepciones: readonly Recepcion[],
  recepcionId: string,
): string {
  const indice = recepcionesDeOrden(orden.id, recepciones).findIndex(
    (r) => r.id === recepcionId,
  );
  return `${orden.folio}-R${indice + 1}`;
}

/** Una fila de la lista de recepciones: una recepción o una precaptura. */
export interface FilaRecepcion {
  /** Id de la recepción, o del expediente si es una precaptura. */
  id: string;
  recepcion?: Recepcion;
  expediente?: ExpedienteDeRecepcion;
  orden: OrdenCompra;
  /** Folio derivado; una precaptura no tiene. */
  folio?: string;
  almacen: string;
  fecha: FechaISO;
  proveedor: string;
  piezas: number;
  /** Lo recibido o precapturado al costo de la orden, sin IVA. */
  importe: number;
  estatus: EstatusDeRecepcion;
}

function piezasEImporte(
  orden: Pick<OrdenCompra, "partidas">,
  lineas: readonly LineaRecepcion[],
): { piezas: number; importe: number } {
  const costo = new Map(orden.partidas.map((p) => [p.id, p.costoUnitario]));
  return {
    piezas: redondearCantidad(lineas.reduce((s, l) => s + l.cantidad, 0)),
    importe: sumar(lineas.map((l) => l.cantidad * (costo.get(l.partidaId) ?? 0))),
  };
}

/**
 * Una fila por recepción y por precaptura, de la más reciente a la más
 * vieja. Las de órdenes que no están en la lista se omiten.
 */
export function filasDeRecepciones(
  ordenes: readonly OrdenCompra[],
  recepciones: readonly Recepcion[],
  expedientes: readonly ExpedienteDeRecepcion[],
  nombres: {
    proveedores: ReadonlyMap<string, string>;
    almacenes: ReadonlyMap<string, string>;
  },
): FilaRecepcion[] {
  const porId = new Map(ordenes.map((o) => [o.id, o]));
  const filas: FilaRecepcion[] = [];
  for (const recepcion of recepciones) {
    const orden = porId.get(recepcion.ordenId);
    if (!orden) continue;
    const expediente = expedienteDeRecepcion(recepcion.id, expedientes);
    filas.push({
      id: recepcion.id,
      recepcion,
      ...(expediente ? { expediente } : {}),
      orden,
      folio: folioDeRecepcion(orden, recepciones, recepcion.id),
      almacen: nombres.almacenes.get(recepcion.almacenId) ?? recepcion.almacenId,
      fecha: recepcion.fecha,
      proveedor: nombres.proveedores.get(orden.proveedorId) ?? orden.proveedorId,
      ...piezasEImporte(orden, recepcion.lineas),
      estatus: estatusDeRecepcion(recepcion, expedientes),
    });
  }
  for (const expediente of expedientes) {
    const orden = porId.get(expediente.ordenId);
    if (!orden || expediente.estatus !== "PRECAPTURADO") continue;
    filas.push({
      id: expediente.id,
      expediente,
      orden,
      almacen: nombres.almacenes.get(expediente.almacenId) ?? expediente.almacenId,
      fecha: (expediente.precapturadoEn ?? expediente.creadoEn).slice(0, 10),
      proveedor: nombres.proveedores.get(orden.proveedorId) ?? orden.proveedorId,
      ...piezasEImporte(orden, expediente.lineas),
      estatus: "PRECAPTURADO",
    });
  }
  return filas.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
}

export type PestanaRecepcion = "TODOS" | EstatusDeRecepcion;

export const PESTANAS_RECEPCION: readonly PestanaRecepcion[] = [
  "TODOS",
  ...ESTATUS_DE_RECEPCION,
];

export const ETIQUETA_PESTANA_RECEPCION: Record<PestanaRecepcion, string> = {
  TODOS: "Todos",
  PRECAPTURADO: "Precapturados",
  CAPTURADO: "Capturados",
  COSTEADO: "Costeados",
};

/** Cuántas filas hay en cada pestaña. */
export function contarPorPestana(
  filas: readonly Pick<FilaRecepcion, "estatus">[],
): Record<PestanaRecepcion, number> {
  const conteo: Record<PestanaRecepcion, number> = {
    TODOS: filas.length,
    PRECAPTURADO: 0,
    CAPTURADO: 0,
    COSTEADO: 0,
  };
  for (const fila of filas) conteo[fila.estatus] += 1;
  return conteo;
}

/** Las filas de la pestaña que coinciden con la búsqueda (folio, orden, proveedor o almacén). */
export function filtrarRecepciones(
  filas: readonly FilaRecepcion[],
  pestana: PestanaRecepcion,
  busqueda: string,
): FilaRecepcion[] {
  const texto = normalizarBusqueda(busqueda);
  return filas.filter(
    (fila) =>
      (pestana === "TODOS" || fila.estatus === pestana) &&
      (!texto ||
        [fila.folio ?? "", fila.orden.folio, fila.proveedor, fila.almacen].some((campo) =>
          normalizarBusqueda(campo).includes(texto),
        )),
  );
}
