import { describe, expect, it } from "vitest";

import { unaOrden, unSeguimiento } from "../dominio/fixtures-abasto";
import { piezasEnBackorder } from "../dominio/pedidos";
import { actividadReciente, filasDePedidos, indicadoresDePedidos } from "./agregados";

const HOY = "2026-12-07";
const NOMBRES = {
  proveedores: new Map([["prov-1", "Aceros del Norte"]]),
  almacenes: new Map([["alm-1", "ALM-01 · General"]]),
};

const parcial = unaOrden({
  id: "ord-1",
  partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 4 }],
});
const atrasada = unaOrden({ id: "ord-2", folio: "OC-2026-0002" });
const sinSeguimiento = unaOrden({
  id: "ord-3",
  folio: "OC-2026-0003",
  fechaEntrega: "2026-12-20",
});
const recibida = unaOrden({
  id: "ord-4",
  partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
});
const ordenes = [parcial, atrasada, sinSeguimiento, recibida];
const seguimientos = [
  unSeguimiento({
    ordenId: "ord-1",
    bitacora: [{ momento: "2026-12-06T09:00:00", fuente: "MANUAL", texto: "Sale hoy" }],
  }),
  unSeguimiento({
    id: "seg-2",
    ordenId: "ord-2",
    fechaComprometida: "2026-12-10",
    eta: "2026-12-14",
    bitacora: [
      { momento: "2026-12-01T09:00:00", fuente: "CORREO_PROVEEDOR", texto: "Confirmado" },
      { momento: "2026-12-07T08:00:00", fuente: "API_PAQUETERIA", texto: "Se retrasa" },
    ],
  }),
];

describe("pedidos y backorder", () => {
  const filas = filasDePedidos(ordenes, seguimientos, NOMBRES, HOY);

  it("la franja suma las piezas pendientes de las órdenes abiertas", () => {
    expect(piezasEnBackorder(ordenes)).toEqual({ partidas: 3, piezas: 26 });
    expect(filas.reduce((s, f) => s + f.piezas, 0)).toBe(26);
  });

  it("una ETA posterior a la comprometida cuenta como retraso y la lista va del más retrasado al menos", () => {
    expect(filas.map((f) => [f.orden.id, f.retraso])).toEqual([
      ["ord-2", 4],
      ["ord-1", 0],
      ["ord-3", 0],
    ]);
    expect(indicadoresDePedidos(filas, HOY)).toEqual({
      abiertos: 3,
      conRetraso: 1,
      sinAviso: 1,
    });
  });

  it("una orden sin seguimiento aparece con el de omisión", () => {
    const fila = filas.find((f) => f.orden.id === "ord-3");
    expect(fila?.seguimiento).toMatchObject({
      etapa: "CONFIRMADO",
      fechaComprometida: "2026-12-20",
      bitacora: [],
    });
    expect(fila?.proveedor).toBe("Aceros del Norte");
  });

  it("la actividad reciente mezcla las bitácoras de la más nueva a la más vieja", () => {
    expect(actividadReciente(filas).map((e) => [e.folio, e.evento.texto])).toEqual([
      ["OC-2026-0002", "Se retrasa"],
      ["OC-2026-0001", "Sale hoy"],
      ["OC-2026-0002", "Confirmado"],
    ]);
  });
});
