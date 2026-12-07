import { describe, expect, it } from "vitest";

import type { Proyecto } from "@/modulos/proyectos";

import { crearContratoObra, crearCorte, crearEstimacion } from "../dominio/fixtures";
import { semaforoDeObra, indicadoresObra } from "../dominio/obra";
import { conteoSemaforo, filasControl, filtrarControl, kpisControl } from "./agregados";

const MOMENTO = "2026-01-01T09:00:00-06:00";

function proyecto(id: string, parcial: Partial<Proyecto> = {}): Proyecto {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    clave: `PRY-MTY-2026-${id}`,
    nombre: `Proyecto ${id}`,
    clienteId: "cli-1",
    responsableId: "usr-007",
    estado: "EN_CURSO",
    fechaInicio: "2026-01-01",
    subtotalVenta: 1_000_000,
    ivaVenta: 160_000,
    valorVenta: 1_160_000,
    presupuesto: { MATERIALES: 400_000, MANO_DE_OBRA: 300_000, OTROS: 100_000 },
    ...parcial,
  };
}

// Dos obras de 100 m³ a $1,000 del 2026-01-05 al 2026-01-25; al 2026-01-19 el plan pide 70%.
const HOY = "2026-01-19";
const contratoA = crearContratoObra({
  id: "co-a",
  proyectoId: "p-1",
  inicioPlan: "2026-01-05",
  finPlan: "2026-01-25",
});
const contratoB = crearContratoObra({
  id: "co-b",
  proyectoId: "p-2",
  inicioPlan: "2026-01-05",
  finPlan: "2026-01-25",
});
const cortes = [
  // p-1 va al día: 70 m³ validados.
  crearCorte({
    id: "a1",
    contratoObraId: "co-a",
    volumenes: [{ conceptoId: "c-1", volumen: 35 }],
  }),
  crearCorte({
    id: "a2",
    contratoObraId: "co-a",
    semana: "2026-01-12",
    volumenes: [{ conceptoId: "c-1", volumen: 35 }],
  }),
  // p-2 va atrasada: 40 m³.
  crearCorte({
    id: "b1",
    contratoObraId: "co-b",
    volumenes: [{ conceptoId: "c-1", volumen: 40 }],
  }),
];
const estimaciones = [
  crearEstimacion({ id: "e1", contratoObraId: "co-a", importeBruto: 35_000 }),
];
const proyectos = [
  proyecto("p-2"),
  proyecto("p-1"),
  proyecto("p-3", { estado: "PLANEACION" }),
];
const clientes = [{ id: "cli-1", nombre: "Cliente Uno" }];

describe("filasControl", () => {
  const filas = filasControl(
    proyectos,
    clientes,
    [contratoA, contratoB],
    cortes,
    estimaciones,
    HOY,
  );
  const de = (id: string) => filas.find((f) => f.proyecto.id === id);

  it("calcula SPI y CPI por proyecto con los contratos de cada uno", () => {
    expect(de("p-1")?.spi).toBeCloseTo(1);
    expect(de("p-1")?.cpi).toBeCloseTo(2);
    expect(de("p-2")?.spi).toBeCloseTo(40 / 70);
    expect(de("p-2")?.cpi).toBeNull();
    expect(de("p-1")).toMatchObject({
      cliente: "Cliente Uno",
      contratos: 1,
      montoContratado: 100_000,
    });
  });

  it("usa semaforoDeObra para el semáforo", () => {
    expect(de("p-1")?.semaforo).toBe(
      semaforoDeObra(indicadoresObra([contratoA], cortes, estimaciones, HOY)),
    );
    expect(de("p-1")?.semaforo).toBe("VERDE");
    expect(de("p-2")?.semaforo).toBe("ROJO");
    expect(de("p-2")?.alertas).toBeGreaterThan(0);
  });

  it("deja sin semáforo al proyecto sin contratos", () => {
    expect(de("p-3")).toMatchObject({
      contratos: 0,
      montoContratado: 0,
      semaforo: null,
      spi: null,
      cpi: null,
      avanceFisico: null,
      alertas: 0,
    });
  });

  it("ordena por clave", () => {
    expect(filas.map((f) => f.proyecto.id)).toEqual(["p-1", "p-2", "p-3"]);
  });

  it("filtra por semáforo y por estado, y cuenta por semáforo", () => {
    expect(filtrarControl(filas, "ROJO", undefined).map((f) => f.proyecto.id)).toEqual([
      "p-2",
    ]);
    expect(filtrarControl(filas, "SIN_CONTRATOS", undefined)).toHaveLength(1);
    expect(
      filtrarControl(filas, "todos", "PLANEACION").map((f) => f.proyecto.id),
    ).toEqual(["p-3"]);
    expect(conteoSemaforo(filas)).toEqual({
      todos: 3,
      VERDE: 1,
      AMARILLO: 0,
      ROJO: 1,
      SIN_CONTRATOS: 1,
    });
  });

  it("los KPIs ponderan el avance por monto y cuentan las obras en rojo", () => {
    expect(kpisControl(filas)).toEqual({
      obrasEnCurso: 2,
      montoContratado: 200_000,
      avancePonderado: (0.7 * 100_000 + 0.4 * 100_000) / 200_000,
      obrasEnRojo: 1,
    });
    expect(kpisControl([]).avancePonderado).toBeNull();
  });
});
