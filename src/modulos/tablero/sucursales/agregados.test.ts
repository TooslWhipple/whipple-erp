import { describe, expect, it } from "vitest";

import {
  clasificarPlaza,
  combustibleAlto,
  comparativoDeSucursales,
  etiquetaDeUtilidad,
  fuentesApagadas,
  insightsDeSucursales,
  resumenDePlazas,
  textoDePlazas,
  type EntradaDeSucursal,
} from "./agregados";

const MINIMA = 180_000;

function entrada(parcial: Partial<EntradaDeSucursal> & Pick<EntradaDeSucursal, "id">) {
  return {
    nombre: parcial.id,
    venta: 1_000_000,
    costos: { personal: 400_000, traslados: 5_000, mantenimiento: 20_000 },
    plazas: [],
    ...parcial,
  } satisfies EntradaDeSucursal;
}

describe("utilidad con fuentes apagadas", () => {
  it("las fuentes apagadas son las de solución no prendida", () => {
    expect(fuentesApagadas(["personal-y-capacitacion", "planeador-de-rutas"])).toEqual([
      "mantenimiento",
    ]);
    expect(
      fuentesApagadas([
        "personal-y-capacitacion",
        "planeador-de-rutas",
        "mantenimiento-de-equipo",
      ]),
    ).toEqual([]);
  });

  it("la etiqueta dice a la vista qué costo no se descontó", () => {
    expect(etiquetaDeUtilidad([])).toBe("Utilidad");
    expect(etiquetaDeUtilidad(["personal"])).toBe("Utilidad sin personal");
    expect(etiquetaDeUtilidad(["personal"], "Utilidad del mes")).toBe(
      "Utilidad del mes sin personal",
    );
    expect(etiquetaDeUtilidad(["traslados", "personal"])).toBe(
      "Utilidad sin personal ni traslados",
    );
    expect(etiquetaDeUtilidad(["mantenimiento", "traslados", "personal"])).toBe(
      "Utilidad sin personal, traslados ni mantenimiento",
    );
  });
});

describe("clasificación de plazas", () => {
  it("con venta mínima de 180,000: 200,000 ok, 120,000 eval., 80,000 ruta o no justifica", () => {
    expect(clasificarPlaza(200_000, MINIMA, false)).toBe("OK");
    expect(clasificarPlaza(180_000, MINIMA, false)).toBe("OK");
    expect(clasificarPlaza(120_000, MINIMA, false)).toBe("EVALUAR");
    expect(clasificarPlaza(80_000, MINIMA, true)).toBe("RUTA");
    expect(clasificarPlaza(80_000, MINIMA, false)).toBe("NO_JUSTIFICA");
  });

  it("el combustible es alto sobre 1.2 % de la venta y nunca sin venta o sin traslados", () => {
    expect(combustibleAlto(13_000, 1_000_000)).toBe(true);
    expect(combustibleAlto(12_000, 1_000_000)).toBe(false);
    expect(combustibleAlto(5_000, 0)).toBe(false);
    expect(combustibleAlto(null, 1_000_000)).toBe(false);
  });

  it("el texto de plazas omite los ceros y dice «Sin plazas» si no hay", () => {
    expect(textoDePlazas(resumenDePlazas(["OK", "EVALUAR", "OK", "NO_JUSTIFICA"]))).toBe(
      "2 ok · 1 eval. · 1 no justifican",
    );
    expect(textoDePlazas(resumenDePlazas([]))).toBe("Sin plazas");
  });
});

describe("comparativo por sucursal", () => {
  it("la utilidad es venta menos costo y el costo/venta su cociente", () => {
    const [fila] = comparativoDeSucursales([entrada({ id: "suc-001" })], MINIMA);
    expect(fila.costo).toBe(425_000);
    expect(fila.utilidad).toBe(575_000);
    expect(fila.costoSobreVenta).toBeCloseTo(0.425);
  });

  it("una fuente nula no suma y queda sin dato en el desglose", () => {
    const [fila] = comparativoDeSucursales(
      [
        entrada({
          id: "suc-001",
          costos: { personal: null, traslados: 5_000, mantenimiento: 20_000 },
        }),
      ],
      MINIMA,
    );
    expect(fila.costo).toBe(25_000);
    expect(fila.costos.personal).toBeNull();
  });

  it("con venta cero el costo/venta es nulo, no infinito", () => {
    const [fila] = comparativoDeSucursales(
      [entrada({ id: "suc-001", venta: 0 })],
      MINIMA,
    );
    expect(fila.costoSobreVenta).toBeNull();
    expect(fila.utilidad).toBe(-425_000);
  });

  it("ordena de menor a mayor utilidad, con desempate por nombre", () => {
    const filas = comparativoDeSucursales(
      [
        entrada({ id: "a", nombre: "Zeta", venta: 2_000_000 }),
        entrada({ id: "b", nombre: "Beta", venta: 500_000 }),
        entrada({ id: "c", nombre: "Alfa", venta: 500_000 }),
      ],
      MINIMA,
    );
    expect(filas.map((f) => f.nombre)).toEqual(["Alfa", "Beta", "Zeta"]);
  });

  it("clasifica las plazas con el combustible de su sucursal", () => {
    const [fila] = comparativoDeSucursales(
      [
        entrada({
          id: "suc-001",
          costos: { personal: 0, traslados: 50_000, mantenimiento: 0 },
          plazas: [
            { vendedorId: "v1", nombre: "Uno", venta: 200_000 },
            { vendedorId: "v2", nombre: "Dos", venta: 80_000 },
          ],
        }),
      ],
      MINIMA,
    );
    expect(fila.plazas.map((p) => p.clase)).toEqual(["OK", "RUTA"]);
    expect(textoDePlazas(fila.resumenDePlazas)).toBe("1 ok · 1 ruta");
  });
});

describe("insights", () => {
  const conPlazasDebiles = entrada({
    id: "suc-002",
    nombre: "Guadalajara",
    plazas: [{ vendedorId: "v1", nombre: "Uno", venta: 50_000 }],
  });
  const conCombustible = entrada({
    id: "suc-001",
    nombre: "Monterrey",
    costos: { personal: 0, traslados: 20_000, mantenimiento: 0 },
  });

  it("cada insight sale solo si se cumple su condición", () => {
    const filas = comparativoDeSucursales([conPlazasDebiles, conCombustible], MINIMA);
    const insights = insightsDeSucursales({
      filas,
      cobertura: {
        "suc-001": { obligatorias: 10, completas: 7 },
        "suc-002": { obligatorias: 5, completas: 5 },
      },
    });
    expect(insights.map((i) => i.id)).toEqual([
      "plazas-suc-002",
      "combustible-suc-001",
      "capacitacion-suc-001",
    ]);
    expect(insights.map((i) => i.ruta)).toEqual([
      "/ventas/vendedores",
      "/logistica/planeador",
      "/personal/capacitacion",
    ]);
    expect(insights[2].texto).toContain("7 de 10 capacitaciones obligatorias completas");
  });

  it("sin cobertura (personal apagado) ni condiciones, no hay insights", () => {
    const filas = comparativoDeSucursales([entrada({ id: "suc-001" })], MINIMA);
    expect(insightsDeSucursales({ filas, cobertura: null })).toEqual([]);
  });

  it("con la plaza ya en ruta por combustible alto no sale el de plazas que no justifican", () => {
    const filas = comparativoDeSucursales(
      [
        entrada({
          id: "suc-001",
          costos: { personal: 0, traslados: 20_000, mantenimiento: 0 },
          plazas: [{ vendedorId: "v1", nombre: "Uno", venta: 50_000 }],
        }),
      ],
      MINIMA,
    );
    expect(insightsDeSucursales({ filas, cobertura: null }).map((i) => i.id)).toEqual([
      "combustible-suc-001",
    ]);
  });
});
