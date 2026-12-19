import { describe, expect, it } from "vitest";

import { ErrorDeNegocio } from "@/nucleo/tipos";

import { unaOrden } from "./fixtures-abasto";
import {
  contarPorPestana,
  estatusDeRecepcion,
  filasDeRecepciones,
  filtrarRecepciones,
  folioDeRecepcion,
  transicionDeRecepcion,
  type ExpedienteDeRecepcion,
} from "./recepciones";
import type { Recepcion } from "./tipos";

const MOMENTO = "2026-12-01T09:00:00-06:00";

function unaRecepcion(parcial: Partial<Recepcion> = {}): Recepcion {
  return {
    id: "rec-1",
    ordenId: "ord-1",
    almacenId: "alm-1",
    fecha: "2026-12-03",
    lineas: [{ partidaId: "p1", cantidad: 4 }],
    recibidoPor: "usr-1",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

function unExpediente(
  parcial: Partial<ExpedienteDeRecepcion> = {},
): ExpedienteDeRecepcion {
  return {
    id: "exp-1",
    ordenId: "ord-1",
    almacenId: "alm-1",
    estatus: "PRECAPTURADO",
    lineas: [{ partidaId: "p1", cantidad: 2 }],
    precapturadoEn: "2026-12-05T09:00:00-06:00",
    gastos: [],
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

const NOMBRES = {
  proveedores: new Map([["prov-1", "Aceros del Norte"]]),
  almacenes: new Map([["alm-1", "ALM-01 · General"]]),
};

describe("estatus de una recepción", () => {
  it("una recepción sin expediente es CAPTURADO", () => {
    expect(estatusDeRecepcion(unaRecepcion(), [])).toBe("CAPTURADO");
    expect(
      estatusDeRecepcion(unaRecepcion(), [
        unExpediente({ recepcionId: "rec-1", estatus: "COSTEADO" }),
      ]),
    ).toBe("COSTEADO");
  });

  it("pasar de PRECAPTURADO a COSTEADO se rechaza y costear una precaptura también", () => {
    const gastos = [{ concepto: "FLETE" as const, importe: 100 }];
    expect(() => transicionDeRecepcion("PRECAPTURADO", "COSTEADO", gastos)).toThrow(
      ErrorDeNegocio,
    );
    expect(() => transicionDeRecepcion("CAPTURADO", "PRECAPTURADO")).toThrow(
      ErrorDeNegocio,
    );
    expect(() => transicionDeRecepcion("COSTEADO", "COSTEADO", gastos)).toThrow(
      ErrorDeNegocio,
    );
    expect(() => transicionDeRecepcion("CAPTURADO", "COSTEADO", [])).toThrow(
      ErrorDeNegocio,
    );
    expect(transicionDeRecepcion("CAPTURADO", "COSTEADO", gastos)).toBe("COSTEADO");
    expect(transicionDeRecepcion("PRECAPTURADO", "CAPTURADO")).toBe("CAPTURADO");
  });
});

describe("folio derivado", () => {
  it("la segunda recepción termina en -R2 y las del mismo día se numeran por creadoEn", () => {
    const recepciones = [
      unaRecepcion({ id: "rec-9", fecha: "2026-12-05" }),
      unaRecepcion({ id: "rec-2", fecha: "2026-12-03", creadoEn: "2026-12-03T15:00:00" }),
      unaRecepcion({ id: "rec-3", fecha: "2026-12-03", creadoEn: "2026-12-03T08:00:00" }),
    ];
    const orden = unaOrden();
    expect(folioDeRecepcion(orden, recepciones, "rec-3")).toBe("OC-2026-0001-R1");
    expect(folioDeRecepcion(orden, recepciones, "rec-2")).toBe("OC-2026-0001-R2");
    expect(folioDeRecepcion(orden, recepciones, "rec-9")).toBe("OC-2026-0001-R3");
  });
});

describe("lista de recepciones", () => {
  const orden = unaOrden({
    partidas: [{ ...unaOrden().partidas[0], cantidadRecibida: 4 }],
  });
  const otra = unaOrden({ id: "ord-2", folio: "OC-2026-0002", proveedorId: "prov-2" });
  const filas = filasDeRecepciones(
    [orden, otra],
    [
      unaRecepcion(),
      unaRecepcion({
        id: "rec-2",
        ordenId: "ord-2",
        lineas: [{ partidaId: "p1", cantidad: 1 }],
      }),
    ],
    [
      unExpediente(),
      unExpediente({
        id: "exp-2",
        ordenId: "ord-2",
        recepcionId: "rec-2",
        estatus: "COSTEADO",
      }),
    ],
    NOMBRES,
  );

  it("una precaptura aparece como fila sin recepción y las pestañas suman el total", () => {
    const precaptura = filas.find((f) => f.id === "exp-1");
    expect(precaptura).toMatchObject({
      estatus: "PRECAPTURADO",
      piezas: 2,
      importe: 200,
    });
    expect(precaptura?.recepcion).toBeUndefined();
    const conteo = contarPorPestana(filas);
    expect(conteo.PRECAPTURADO + conteo.CAPTURADO + conteo.COSTEADO).toBe(conteo.TODOS);
    expect(conteo).toEqual({ TODOS: 3, PRECAPTURADO: 1, CAPTURADO: 1, COSTEADO: 1 });
  });

  it("filtra por pestaña y por proveedor o folio de la orden", () => {
    expect(filtrarRecepciones(filas, "COSTEADO", "").map((f) => f.id)).toEqual(["rec-2"]);
    expect(
      filtrarRecepciones(filas, "TODOS", "aceros")
        .map((f) => f.id)
        .sort(),
    ).toEqual(["exp-1", "rec-1"]);
    expect(filtrarRecepciones(filas, "TODOS", "0002").map((f) => f.id)).toEqual([
      "rec-2",
    ]);
  });
});
