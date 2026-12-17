import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID } from "./demo";
import { repoCostos } from "./repositorios";
import { guardarLineaDeCosto, type EntradaLineaDeCosto } from "./servicios-costos";

const HOY = "2026-12-07";

const ENTRADA: EntradaLineaDeCosto = {
  embarqueId: EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
  concepto: "MANIOBRAS",
  moneda: "MXN",
  tipoCambio: 1,
  presupuesto: 8_000,
};

describe("captura de costos logísticos", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("guardar dos veces el mismo concepto actualiza la misma línea", async () => {
    const lineasDe = async () =>
      (await repoCostos.listarTodas()).filter(
        (l) => l.embarqueId === ENTRADA.embarqueId && l.concepto === ENTRADA.concepto,
      );
    const primera = await guardarLineaDeCosto(ENTRADA);
    const segunda = await guardarLineaDeCosto({
      ...ENTRADA,
      presupuesto: 9_000,
      real: 9_500,
    });
    expect(segunda.id).toBe(primera.id);
    expect(await lineasDe()).toHaveLength(1);
    expect(segunda.presupuesto).toBe(9_000);
    expect(segunda.real).toBe(9_500);
    expect(segunda.fechaReal).toBe(HOY);
    expect(segunda.sucursalId).toBe("suc-001");
  });

  it("quitar el real borra también su fecha", async () => {
    await guardarLineaDeCosto({ ...ENTRADA, real: 7_000 });
    const sinReal = await guardarLineaDeCosto(ENTRADA);
    expect(sinReal.real).toBeUndefined();
    expect(sinReal.fechaReal).toBeUndefined();
  });

  it("un costo negativo o un tipo de cambio en cero se rechaza", async () => {
    await expect(guardarLineaDeCosto({ ...ENTRADA, real: -1 })).rejects.toThrow(
      "El costo real no puede ser negativo.",
    );
    await expect(
      guardarLineaDeCosto({ ...ENTRADA, moneda: "USD", tipoCambio: 0 }),
    ).rejects.toThrow("El tipo de cambio debe ser mayor que cero.");
    await expect(guardarLineaDeCosto({ ...ENTRADA, tipoCambio: 18.5 })).rejects.toThrow(
      "Una línea en pesos lleva tipo de cambio 1.",
    );
  });
});
