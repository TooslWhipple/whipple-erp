import { describe, expect, it } from "vitest";

import type { DocumentoDeProveedor } from "@/modulos/finanzas";

import { costeoDeRecepcion } from "../dominio/costeo";
import { unaOrden } from "../dominio/fixtures-abasto";
import {
  contarPorPestana,
  filasDeRecepciones,
  filtrarRecepciones,
  type ExpedienteDeRecepcion,
} from "../dominio/recepciones";
import type { Recepcion } from "../dominio/tipos";
import { facturacionDeOrden, lineasDeDetalle } from "./agregados";

const MOMENTO = "2026-12-03T10:00:00";

const recibida = unaOrden({
  partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 10 }],
});
const otra = unaOrden({ id: "ord-2", folio: "OC-2026-0002", proveedorId: "prov-2" });

function recepcion(id: string, ordenId: string): Recepcion {
  return {
    id,
    ordenId,
    almacenId: "alm-1",
    fecha: "2026-12-03",
    lineas: [{ partidaId: "p1", cantidad: 10 }],
    recibidoPor: "usr-1",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const gastos = [{ concepto: "FLETE" as const, importe: 50 }];
const costeado: ExpedienteDeRecepcion = {
  id: "exp-1",
  ordenId: "ord-1",
  almacenId: "alm-1",
  recepcionId: "rec-1",
  estatus: "COSTEADO",
  lineas: [{ partidaId: "p1", cantidad: 10 }],
  gastos,
  costeo: costeoDeRecepcion(recibida, recepcion("rec-1", "ord-1"), gastos),
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

const filas = filasDeRecepciones(
  [recibida, otra],
  [recepcion("rec-1", "ord-1"), recepcion("rec-2", "ord-2")],
  [costeado],
  {
    proveedores: new Map([
      ["prov-1", "Aceros del Norte"],
      ["prov-2", "Cementos del Golfo"],
    ]),
    almacenes: new Map(),
  },
);

function documento(total: number): DocumentoDeProveedor {
  return {
    id: "doc-1",
    ordenId: "ord-1",
    proveedorId: "prov-1",
    tipo: "FACTURA",
    folio: "F-1",
    fecha: "2026-12-04",
    total,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("recepción de mercancía", () => {
  it("las pestañas suman el total y una recepción sin expediente sale CAPTURADO", () => {
    const conteo = contarPorPestana(filas);
    expect(conteo.TODOS).toBe(conteo.PRECAPTURADO + conteo.CAPTURADO + conteo.COSTEADO);
    expect(filas.find((f) => f.id === "rec-2")?.estatus).toBe("CAPTURADO");
  });

  it("la búsqueda por proveedor o por folio de orden deja solo las filas que corresponden", () => {
    expect(filtrarRecepciones(filas, "TODOS", "cementos").map((f) => f.id)).toEqual([
      "rec-2",
    ]);
    expect(filtrarRecepciones(filas, "TODOS", "OC-2026-0001").map((f) => f.id)).toEqual([
      "rec-1",
    ]);
  });

  it("el detalle de una recepción costeada trae un costo final mayor o igual al de la orden", () => {
    const fila = filas.find((f) => f.id === "rec-1");
    if (!fila) throw new Error("Sin fila.");
    const lineas = lineasDeDetalle(fila);
    expect(lineas).toHaveLength(1);
    expect(lineas[0].costoFinal).toBeGreaterThanOrEqual(lineas[0].costoOrden);
    expect(lineas[0]).toMatchObject({ gasto: 50, costoFinal: 105 });
    const sinCosteo = filas.find((f) => f.id === "rec-2");
    expect(sinCosteo && lineasDeDetalle(sinCosteo)[0].gasto).toBeUndefined();
  });

  it("1 000 recibidos sin IVA (1 160 con IVA): factura de 1 160 conciliada, de 1 300 pendiente y sin documentos", () => {
    expect(facturacionDeOrden(recibida, [documento(1160)]).estado).toBe("CONCILIADA");
    expect(facturacionDeOrden(recibida, [documento(1300)]).estado).toBe("PENDIENTE");
    expect(facturacionDeOrden(recibida, []).estado).toBe("SIN_DOCUMENTOS");
  });
});
