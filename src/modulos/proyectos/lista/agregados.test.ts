import { describe, expect, it } from "vitest";

import type { Proyecto } from "../dominio/tipos";
import { conteoPorEstado, filtrarProyectos, kpisProyectos } from "./agregados";

function proyecto(cambios: Partial<Proyecto> & Pick<Proyecto, "id">): Proyecto {
  return {
    sucursalId: "suc-001",
    clave: "PRY-MTY-2026-0001",
    nombre: "Proyecto",
    clienteId: "cli-0001",
    responsableId: "usr-007",
    estado: "EN_CURSO",
    fechaInicio: "2026-03-01",
    subtotalVenta: 1_000_000,
    ivaVenta: 160_000,
    valorVenta: 1_160_000,
    presupuesto: { MATERIALES: 500_000, MANO_DE_OBRA: 250_000, OTROS: 50_000 },
    creadoEn: "2026-02-10T09:00:00",
    actualizadoEn: "2026-02-10T09:00:00",
    ...cambios,
  };
}

const PROYECTOS = [
  proyecto({ id: "proy-0001" }),
  proyecto({
    id: "proy-0002",
    subtotalVenta: 2_000_000,
    presupuesto: { MATERIALES: 800_000, MANO_DE_OBRA: 600_000, OTROS: 100_000 },
  }),
  proyecto({ id: "proy-0003", estado: "TERMINADO", subtotalVenta: 9_000_000 }),
  proyecto({ id: "proy-0004", estado: "PLANEACION" }),
];

describe("filtrarProyectos", () => {
  it("filtra por estado", () => {
    expect(filtrarProyectos(PROYECTOS, "TERMINADO").map((p) => p.id)).toEqual([
      "proy-0003",
    ]);
    expect(filtrarProyectos(PROYECTOS, "todos")).toHaveLength(4);
  });
});

describe("conteoPorEstado", () => {
  it("cuenta cada estado y el total", () => {
    expect(conteoPorEstado(PROYECTOS)).toEqual({
      todos: 4,
      PLANEACION: 1,
      EN_CURSO: 2,
      PAUSADO: 0,
      TERMINADO: 1,
      CANCELADO: 0,
    });
  });
});

describe("kpisProyectos", () => {
  it("resume los proyectos en curso", () => {
    expect(kpisProyectos(PROYECTOS)).toEqual({
      enCurso: 2,
      valorContratado: 3_000_000,
      presupuestoEnCurso: 2_300_000,
      margenPromedio: (0.2 + 0.25) / 2,
    });
  });

  it("sin proyectos en curso no hay margen promedio", () => {
    expect(kpisProyectos([]).margenPromedio).toBeNull();
  });
});
