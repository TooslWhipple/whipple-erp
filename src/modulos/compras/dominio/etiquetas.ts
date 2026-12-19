import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import type { OrdenCompra, Recepcion } from "./tipos";

/*
 * Etiquetas de una recepción (decisión 11 del sub-plan 10b): una por unidad
 * de empaque que indica el usuario en cada partida, con un código de texto
 * `<folio de la orden>-<partida>-<n>`. La impresora es simulada.
 */

export const MINIMO_ETIQUETAS = 1;
export const MAXIMO_ETIQUETAS = 99;

/** Cuántas etiquetas imprimir de una partida de la recepción. */
export interface LineaDeEtiquetas {
  partidaId: string;
  cantidad: number;
}

/** Una etiqueta lista para imprimir. */
export interface EtiquetaDeRecepcion {
  codigo: string;
  producto: string;
  clave?: string;
  folioRecepcion: string;
  folioOrden: string;
  proveedor: string;
  fecha: FechaISO;
  /** «2 de 3» dentro de su partida. */
  numero: number;
  deTotal: number;
}

/** De 1 a 99 etiquetas enteras por partida, y solo partidas que trae la recepción. */
export function validarEtiquetas(
  recepcion: Pick<Recepcion, "lineas">,
  lineas: readonly LineaDeEtiquetas[],
): LineaDeEtiquetas[] {
  if (lineas.length === 0) {
    throw new ErrorDeNegocio(
      "Indica cuántas etiquetas imprimir de al menos una partida.",
    );
  }
  const recibidas = new Set(
    recepcion.lineas.filter((l) => l.cantidad > 0).map((l) => l.partidaId),
  );
  return lineas.map((linea) => {
    if (!recibidas.has(linea.partidaId)) {
      throw new ErrorDeNegocio("Solo se imprimen etiquetas de partidas de la recepción.");
    }
    if (
      !Number.isInteger(linea.cantidad) ||
      linea.cantidad < MINIMO_ETIQUETAS ||
      linea.cantidad > MAXIMO_ETIQUETAS
    ) {
      throw new ErrorDeNegocio(
        `Las etiquetas de cada partida van de ${MINIMO_ETIQUETAS} a ${MAXIMO_ETIQUETAS}.`,
      );
    }
    return { partidaId: linea.partidaId, cantidad: linea.cantidad };
  });
}

/** Las etiquetas de la recepción, en el orden de las partidas, con códigos distintos. */
export function etiquetasDeRecepcion(
  datos: {
    orden: Pick<OrdenCompra, "folio" | "partidas">;
    recepcion: Pick<Recepcion, "fecha" | "lineas">;
    folioRecepcion: string;
    proveedor: string;
    /** Clave de catálogo de cada producto. */
    claves: ReadonlyMap<string, string>;
  },
  lineas: readonly LineaDeEtiquetas[],
): EtiquetaDeRecepcion[] {
  const validas = validarEtiquetas(datos.recepcion, lineas);
  return validas.flatMap((linea) => {
    const partida = datos.orden.partidas.find((p) => p.id === linea.partidaId);
    if (!partida) {
      throw new ErrorDeNegocio("La recepción trae una partida que no es de la orden.");
    }
    const clave = partida.productoId ? datos.claves.get(partida.productoId) : undefined;
    return Array.from({ length: linea.cantidad }, (_, i) => ({
      codigo: `${datos.orden.folio}-${partida.id}-${i + 1}`,
      producto: partida.descripcion,
      ...(clave === undefined ? {} : { clave }),
      folioRecepcion: datos.folioRecepcion,
      folioOrden: datos.orden.folio,
      proveedor: datos.proveedor,
      fecha: datos.recepcion.fecha,
      numero: i + 1,
      deTotal: linea.cantidad,
    }));
  });
}
