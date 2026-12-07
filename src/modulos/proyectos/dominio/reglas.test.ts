import { describe, expect, it } from "vitest";

import {
  fechasCoherentes,
  importesDeVenta,
  margenEsperado,
  presupuestoTotal,
  rentabilidadEsperada,
  repartoPresupuesto,
  siguienteClaveProyecto,
  valorContratado,
} from "./reglas";
import type { Proyecto } from "./tipos";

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
    presupuesto: { MATERIALES: 400_000.1, MANO_DE_OBRA: 300_000.2, OTROS: 100_000 },
    creadoEn: "2026-02-10T09:00:00",
    actualizadoEn: "2026-02-10T09:00:00",
    ...cambios,
  };
}

describe("presupuestoTotal", () => {
  it("suma las tres clasificaciones", () => {
    expect(presupuestoTotal(proyecto({ id: "proy-0001" }))).toBe(800_000.3);
  });
});

describe("rentabilidad y margen esperados", () => {
  it("se calculan sobre la venta sin IVA", () => {
    const p = proyecto({ id: "proy-0001" });
    expect(rentabilidadEsperada(p)).toBe(199_999.7);
    expect(margenEsperado(p)).toBeCloseTo(0.1999997);
  });

  it("el margen es cero sin venta", () => {
    expect(margenEsperado(proyecto({ id: "proy-0001", subtotalVenta: 0 }))).toBe(0);
  });
});

describe("valorContratado", () => {
  it("suma la venta sin IVA de los proyectos en curso", () => {
    expect(
      valorContratado([
        proyecto({ id: "proy-0001", subtotalVenta: 1_500_000.25 }),
        proyecto({ id: "proy-0002", subtotalVenta: 2_000_000.5 }),
        proyecto({ id: "proy-0003", estado: "TERMINADO", subtotalVenta: 9_000_000 }),
        proyecto({ id: "proy-0004", estado: "PLANEACION", subtotalVenta: 4_000_000 }),
      ]),
    ).toBe(3_500_000.75);
  });
});

describe("importesDeVenta", () => {
  it("calcula el IVA al 16% y el total", () => {
    expect(importesDeVenta(1_234_567.89)).toEqual({
      subtotalVenta: 1_234_567.89,
      ivaVenta: 197_530.86,
      valorVenta: 1_432_098.75,
    });
  });
});

describe("repartoPresupuesto", () => {
  it("da la parte de cada clasificación, y cero sin presupuesto", () => {
    const reparto = repartoPresupuesto({
      presupuesto: { MATERIALES: 600, MANO_DE_OBRA: 300, OTROS: 100 },
    });
    expect(reparto.map((r) => r.fraccion)).toEqual([0.6, 0.3, 0.1]);
    expect(
      repartoPresupuesto({
        presupuesto: { MATERIALES: 0, MANO_DE_OBRA: 0, OTROS: 0 },
      }).every((r) => r.fraccion === 0),
    ).toBe(true);
  });
});

describe("fechasCoherentes", () => {
  it("rechaza un fin anterior al inicio", () => {
    expect(fechasCoherentes("2026-05-10", "2026-05-09")).toBe(false);
  });

  it("acepta el mismo día, un fin posterior o ningún fin", () => {
    expect(fechasCoherentes("2026-05-10", "2026-05-10")).toBe(true);
    expect(fechasCoherentes("2026-05-10", "2027-01-31")).toBe(true);
    expect(fechasCoherentes("2026-05-10")).toBe(true);
  });
});

describe("siguienteClaveProyecto", () => {
  it("es consecutiva por sucursal y año", () => {
    expect(
      siguienteClaveProyecto("MTY", ["PRY-MTY-2026-0002", "PRY-GDL-2026-0007"], 2026),
    ).toBe("PRY-MTY-2026-0003");
  });

  it("empieza en 0001 en un año o sucursal sin claves", () => {
    expect(siguienteClaveProyecto("MTY", ["PRY-MTY-2026-0002"], 2027)).toBe(
      "PRY-MTY-2027-0001",
    );
    expect(siguienteClaveProyecto("GDL", ["PRY-MTY-2026-0002"], 2026)).toBe(
      "PRY-GDL-2026-0001",
    );
  });
});
