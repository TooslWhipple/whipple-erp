import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { OrdenCompra, Recepcion, Requisicion } from "../dominio/tipos";
import {
  semillaOrdenesCompra,
  semillaRecepciones,
  semillaRequisiciones,
} from "./semillas";

/* Todo lo de compras es por sucursal. */

export const repoRequisiciones: Repositorio<Requisicion> = crearRepositorio<Requisicion>({
  coleccion: "compras.requisiciones",
  etiqueta: "Requisiciones",
  prefijoId: "req",
  porSucursal: true,
  semilla: semillaRequisiciones,
  describir: (requisicion) => requisicion.folio,
});

/**
 * Prefijo `ord`, distinto de `oc`: las órdenes sembradas usan ids `oc-<id de
 * cuenta>` y el consecutivo de las nuevas no debe chocar con ellas.
 */
export const repoOrdenesCompra: Repositorio<OrdenCompra> = crearRepositorio<OrdenCompra>({
  coleccion: "compras.ordenes",
  etiqueta: "Órdenes de compra",
  prefijoId: "ord",
  porSucursal: true,
  semilla: semillaOrdenesCompra,
  describir: (orden) => orden.folio,
});

export const repoRecepciones: Repositorio<Recepcion> = crearRepositorio<Recepcion>({
  coleccion: "compras.recepciones",
  etiqueta: "Recepciones de compra",
  prefijoId: "rec",
  porSucursal: true,
  semilla: semillaRecepciones,
  describir: (recepcion) => `Recepción de la orden ${recepcion.ordenId}`,
});
