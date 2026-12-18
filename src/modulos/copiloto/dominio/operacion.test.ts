import { describe, expect, it } from "vitest";

import { META_GENERAL, tareasDelTablero } from "@/modulos/tablero";
import { sumarDias } from "@/nucleo/fechas";

import { HOY, alerta, filaDeEficiencia } from "./fixtures";
import {
  MAXIMO_DE_FOCOS,
  disponibilidadPorZona,
  eficienciaGeneral,
  focosRojos,
  vencenPronto,
} from "./operacion";

const MODULOS = [
  { id: "finanzas", nombre: "Finanzas" },
  { id: "obra", nombre: "Control de obra" },
] as const;

describe("focos rojos", () => {
  it("de siete tareas en dos módulos salen las cinco más vencidas, en orden y con su módulo", () => {
    const alertas = [3, 9, 1, 12, 5, 0, 7].map((dias, i) =>
      alerta({
        id: `a${dias}`,
        modulo: i % 2 === 0 ? "finanzas" : "obra",
        fecha: sumarDias(HOY, -dias),
      }),
    );
    const focos = focosRojos(tareasDelTablero(alertas, HOY, MODULOS));
    expect(focos).toHaveLength(MAXIMO_DE_FOCOS);
    expect(focos.map((f) => [f.alerta.id, f.dias, f.modulo])).toEqual([
      ["a12", 12, "Control de obra"],
      ["a9", 9, "Control de obra"],
      ["a7", 7, "Finanzas"],
      ["a5", 5, "Finanzas"],
      ["a3", 3, "Finanzas"],
    ]);
  });

  it("sin tareas no hay focos", () => {
    expect(focosRojos([])).toEqual([]);
  });
});

describe("vencen pronto", () => {
  it("cuenta hoy y mañana; ni ayer ni pasado mañana", () => {
    const alertas = [-1, 0, 1, 2].map((dias) =>
      alerta({ id: `d${dias}`, fecha: sumarDias(HOY, dias) }),
    );
    expect(vencenPronto(alertas, HOY).map((a) => a.id)).toEqual(["d0", "d1"]);
  });
});

describe("disponibilidad por zona", () => {
  it("cuenta disponibles, operando y en taller, con las zonas en orden alfabético", () => {
    expect(
      disponibilidadPorZona([
        { zona: "Sur", estatus: "OPERANDO" },
        { zona: "Norte", estatus: "DISPONIBLE" },
        { zona: "Norte", estatus: "EN_TALLER" },
        { zona: "Norte", estatus: "DISPONIBLE" },
      ]),
    ).toEqual([
      { zona: "Norte", disponibles: 2, operando: 0, enTaller: 1, total: 3 },
      { zona: "Sur", disponibles: 0, operando: 1, enTaller: 0, total: 1 },
    ]);
  });
});

describe("eficiencia general", () => {
  it("lee la penúltima semana de la fila general y la región más baja", () => {
    const eficiencia = eficienciaGeneral([
      filaDeEficiencia("Norte", [1, 0.9, 0.1]),
      filaDeEficiencia("Sur", [1, 0.6, 1]),
      filaDeEficiencia("GENERAL", [1, 0.75, 0.5]),
    ]);
    expect(eficiencia).toMatchObject({
      semana: sumarDias(HOY, -7),
      porcentaje: 0.75,
      peorRegion: { etiqueta: "Sur", porcentaje: 0.6 },
    });
    expect(eficiencia?.diferencia).toBeCloseTo(0.75 - META_GENERAL);
  });

  it("una región sin etapas programadas no compite y, sin ninguna, sale sin región", () => {
    const general = filaDeEficiencia("GENERAL", [0.8, 0.5]);
    expect(
      eficienciaGeneral([
        filaDeEficiencia("Norte", [null, 0]),
        filaDeEficiencia("Sur", [0.8, 1]),
        general,
      ])?.peorRegion?.etiqueta,
    ).toBe("Sur");
    expect(
      eficienciaGeneral([filaDeEficiencia("Norte", [null, 0]), general])?.peorRegion,
    ).toBeUndefined();
  });

  it("sin filas, sin fila general o con ella en null no hay dato", () => {
    expect(eficienciaGeneral([])).toBeUndefined();
    expect(eficienciaGeneral([filaDeEficiencia("Norte", [0.5, 0.5])])).toBeUndefined();
    expect(eficienciaGeneral([filaDeEficiencia("GENERAL", [null, 1])])).toBeUndefined();
  });
});
