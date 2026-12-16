import { describe, expect, it } from "vitest";

import { ErrorDeNegocio } from "@/nucleo/tipos";

import { etiquetasDeRecepcion, validarEtiquetas } from "./etiquetas";
import { unaOrden } from "./fixtures-abasto";

const base = unaOrden();
const orden = {
  ...base,
  partidas: [...base.partidas, { ...base.partidas[0], id: "p2", productoId: "prod-2" }],
};
const recepcion = {
  fecha: "2026-12-07",
  lineas: [
    { partidaId: "p1", cantidad: 4 },
    { partidaId: "p2", cantidad: 6 },
  ],
};
const datos = {
  orden,
  recepcion,
  folioRecepcion: "OC-2026-0001-R1",
  proveedor: "Aceros del Norte",
  claves: new Map([["prod-1", "VAR-38"]]),
};

describe("etiquetas de una recepción", () => {
  it("2 partidas con 2 y 3 etiquetas dan 5 etiquetas con códigos distintos", () => {
    const etiquetas = etiquetasDeRecepcion(datos, [
      { partidaId: "p1", cantidad: 2 },
      { partidaId: "p2", cantidad: 3 },
    ]);
    expect(etiquetas).toHaveLength(5);
    expect(new Set(etiquetas.map((e) => e.codigo)).size).toBe(5);
    expect(etiquetas[0]).toMatchObject({
      codigo: "OC-2026-0001-p1-1",
      clave: "VAR-38",
      folioRecepcion: "OC-2026-0001-R1",
      numero: 1,
      deTotal: 2,
    });
  });

  it("100 etiquetas en una partida se rechazan, igual que una partida ajena a la recepción", () => {
    expect(() =>
      validarEtiquetas(recepcion, [{ partidaId: "p1", cantidad: 100 }]),
    ).toThrow(ErrorDeNegocio);
    expect(() => validarEtiquetas(recepcion, [{ partidaId: "p9", cantidad: 1 }])).toThrow(
      ErrorDeNegocio,
    );
  });
});
