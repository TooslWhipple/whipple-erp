import { describe, expect, it } from "vitest";

import { FAMILIA_SIN_CLASIFICAR } from "@/modulos/inventario";

import {
  departamentoDeProducto,
  errorDePromocion,
  estadoDePromocion,
  estadoVisibleDePromocion,
  etiquetaDeAlcance,
  mejorPromocion,
  type ContextoDePromocion,
  type Promocion,
} from "./promociones";

const MOMENTO = "2026-12-01T09:00:00-06:00";

function unaPromocion(parcial: Partial<Promocion> = {}): Promocion {
  return {
    id: "prom-1",
    nombre: "Temporada de colados",
    descuento: 10,
    tipo: "TODOS",
    origen: "CAMPANA",
    inicio: "2026-12-01",
    fin: "2026-12-31",
    departamentos: [],
    sucursales: [],
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

const CONTADO: ContextoDePromocion = {
  fecha: "2026-12-10",
  sucursalId: "suc-001",
  tipoDeVenta: "CONTADO",
};
const PARTIDA = { departamento: "Cementantes y mezclas" };

describe("vigencia", () => {
  it("vigente en su primer y último día y vencida al siguiente", () => {
    const promocion = unaPromocion();
    expect(estadoDePromocion(promocion, "2026-11-30")).toBe("PROGRAMADA");
    expect(estadoDePromocion(promocion, "2026-12-01")).toBe("VIGENTE");
    expect(estadoDePromocion(promocion, "2026-12-31")).toBe("VIGENTE");
    expect(estadoDePromocion(promocion, "2027-01-01")).toBe("VENCIDA");
  });

  it("una que empieza y termina hoy es vigente", () => {
    expect(
      estadoDePromocion(
        unaPromocion({ inicio: "2026-12-10", fin: "2026-12-10" }),
        "2026-12-10",
      ),
    ).toBe("VIGENTE");
  });

  it("un fin dentro de 7 días es «por vencer» y sin fin no", () => {
    expect(
      estadoVisibleDePromocion(unaPromocion({ fin: "2026-12-17" }), "2026-12-10"),
    ).toBe("POR_VENCER");
    expect(estadoVisibleDePromocion(unaPromocion({ fin: undefined }), "2026-12-10")).toBe(
      "VIGENTE",
    );
    expect(
      estadoVisibleDePromocion(unaPromocion({ fin: "2026-12-31" }), "2026-12-10"),
    ).toBe("VIGENTE");
  });
});

describe("cuál aplica y cuál gana", () => {
  it("tipo TODOS aplica a contado y a crédito; CREDITO no aplica a contado", () => {
    const todos = unaPromocion();
    const credito = unaPromocion({ id: "prom-2", tipo: "CREDITO" });
    expect(mejorPromocion(PARTIDA, [todos], CONTADO)).toBe(todos);
    expect(mejorPromocion(PARTIDA, [todos], { ...CONTADO, tipoDeVenta: "CREDITO" })).toBe(
      todos,
    );
    expect(mejorPromocion(PARTIDA, [credito], CONTADO)).toBeUndefined();
  });

  it("departamentos vacíos aplican a cualquiera; una sucursal fuera del alcance no", () => {
    expect(
      mejorPromocion({ departamento: "Madera" }, [unaPromocion()], CONTADO),
    ).toBeDefined();
    const deGuadalajara = unaPromocion({ sucursales: ["suc-002"] });
    expect(mejorPromocion(PARTIDA, [deGuadalajara], CONTADO)).toBeUndefined();
  });

  it("gana la de 20% sobre la de 10%", () => {
    const diez = unaPromocion();
    const veinte = unaPromocion({ id: "prom-2", descuento: 20 });
    expect(mejorPromocion(PARTIDA, [diez, veinte], CONTADO)).toBe(veinte);
  });

  it("el empate se resuelve por el inicio más reciente y luego por el menor id", () => {
    const vieja = unaPromocion({ id: "prom-1", inicio: "2026-11-01" });
    const nueva = unaPromocion({ id: "prom-2", inicio: "2026-12-05" });
    expect(mejorPromocion(PARTIDA, [vieja, nueva], CONTADO)).toBe(nueva);
    const gemela = unaPromocion({ id: "prom-0", inicio: "2026-12-05" });
    expect(mejorPromocion(PARTIDA, [nueva, gemela], CONTADO)).toBe(gemela);
  });
});

describe("validación y etiquetas", () => {
  it("una promoción a crédito con descuento 0 es válida", () => {
    expect(errorDePromocion(unaPromocion({ tipo: "CREDITO", descuento: 0 }))).toBeNull();
  });

  it("rechaza nombre vacío, descuento de más y fin antes del inicio", () => {
    expect(errorDePromocion(unaPromocion({ nombre: " " }))).toMatch(/nombre/);
    expect(errorDePromocion(unaPromocion({ descuento: 61 }))).toMatch(/60%/);
    expect(errorDePromocion(unaPromocion({ fin: "2026-11-01" }))).toMatch(/anterior/);
  });

  it("alcance: «Todos», un nombre o «3 sucursales»", () => {
    expect(etiquetaDeAlcance([], 2, "sucursal", "sucursales")).toBe("Todos");
    expect(etiquetaDeAlcance(["Matriz"], 2, "sucursal", "sucursales")).toBe("Matriz");
    expect(etiquetaDeAlcance(["a", "b", "c"], 5, "sucursal", "sucursales")).toBe(
      "3 sucursales",
    );
  });

  it("un producto que no calza con ninguna familia cae en «sin clasificar»", () => {
    expect(departamentoDeProducto({ descripcion: "Licencia de software" })).toBe(
      FAMILIA_SIN_CLASIFICAR,
    );
    expect(departamentoDeProducto({ descripcion: "Cemento gris CPC 30R" })).toBe(
      "Cementantes y mezclas",
    );
  });
});
