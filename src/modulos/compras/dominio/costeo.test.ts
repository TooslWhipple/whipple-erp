import { describe, expect, it } from "vitest";

import { sumar } from "@/nucleo/dinero";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { costeoDeRecepcion, prorratearGastos, validarGastos } from "./costeo";
import { unaOrden } from "./fixtures-abasto";

describe("prorrateo de gastos", () => {
  it("100 sobre dos líneas de 300 y 700 dan 30 y 70", () => {
    expect(prorratearGastos([300, 700], 100)).toEqual([30, 70]);
  });

  it("100 sobre tres líneas iguales dan 33.33, 33.33 y 33.34 y suman 100", () => {
    const reparto = prorratearGastos([50, 50, 50], 100);
    expect(reparto).toEqual([33.33, 33.33, 33.34]);
    expect(sumar(reparto)).toBe(100);
  });

  it("sin costo en ninguna línea el reparto es parejo", () => {
    expect(prorratearGastos([0, 0], 10)).toEqual([5, 5]);
    expect(sumar(prorratearGastos([0, 0, 0], 10))).toBe(10);
  });
});

describe("costeo de una recepción", () => {
  it("una línea de 3 piezas a 100 con 30 de gasto queda en costo final unitario 110", () => {
    const costeo = costeoDeRecepcion(
      unaOrden(),
      { lineas: [{ partidaId: "p1", cantidad: 3 }] },
      [{ concepto: "FLETE", importe: 30 }],
    );
    expect(costeo.lineas).toEqual([
      {
        partidaId: "p1",
        descripcion: "Varilla corrugada",
        cantidad: 3,
        costoOrden: 100,
        gasto: 30,
        costoFinal: 110,
      },
    ]);
    expect(costeo).toMatchObject({
      subtotalOrden: 300,
      totalGastos: 30,
      totalFinal: 330,
    });
  });

  it("un gasto de cero o negativo se rechaza, igual que un costeo sin gastos", () => {
    expect(() => validarGastos([{ concepto: "FLETE", importe: 0 }])).toThrow(
      ErrorDeNegocio,
    );
    expect(() => validarGastos([{ concepto: "SEGURO", importe: -5 }])).toThrow(
      ErrorDeNegocio,
    );
    expect(() => validarGastos([])).toThrow(ErrorDeNegocio);
  });
});
