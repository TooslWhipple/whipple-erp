import { describe, expect, it } from "vitest";

import { FAMILIA_SIN_CLASIFICAR } from "@/modulos/inventario";

import { etiquetaDeAlcance, type Promocion } from "../dominio/promociones";
import { DEPARTAMENTOS, TODAS, chipDeEstado, filtrarPromociones } from "./agregados";

const MOMENTO = "2026-12-01T09:00:00-06:00";
const HOY = "2026-12-10";

function unaPromocion(parcial: Partial<Promocion>): Promocion {
  return {
    id: "prom-1",
    nombre: "Promo",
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

describe("agregados de promociones", () => {
  it("etiqueta y tono por estado", () => {
    expect(chipDeEstado(unaPromocion({ inicio: "2026-12-20" }), HOY)).toEqual({
      etiqueta: "Programada",
      tono: "azul",
    });
    expect(chipDeEstado(unaPromocion({}), HOY)).toEqual({
      etiqueta: "Vigente",
      tono: "verde",
    });
    expect(chipDeEstado(unaPromocion({ fin: "2026-12-15" }), HOY)).toEqual({
      etiqueta: "Por vencer en 7 días",
      tono: "ambar",
    });
    expect(chipDeEstado(unaPromocion({ fin: "2026-12-05" }), HOY)).toEqual({
      etiqueta: "Vencida",
      tono: "neutro",
    });
  });

  it("etiqueta de alcance: «Todos» y «3 sucursales»", () => {
    expect(etiquetaDeAlcance([], 2, "sucursal", "sucursales")).toBe("Todos");
    expect(etiquetaDeAlcance(["a", "b", "c"], 4, "sucursal", "sucursales")).toBe(
      "3 sucursales",
    );
  });

  it("los departamentos incluyen «Otros» y los filtros tratan el alcance vacío como todos", () => {
    expect(DEPARTAMENTOS).toContain(FAMILIA_SIN_CLASIFICAR);
    const global = unaPromocion({ id: "g" });
    const deGuadalajara = unaPromocion({ id: "gdl", sucursales: ["suc-002"] });
    const deMadera = unaPromocion({ id: "m", departamentos: ["Madera"] });
    const todas = [global, deGuadalajara, deMadera];
    expect(
      filtrarPromociones(todas, { sucursalId: "suc-001", departamento: TODAS }).map(
        (p) => p.id,
      ),
    ).toEqual(["g", "m"]);
    expect(
      filtrarPromociones(todas, { sucursalId: TODAS, departamento: "Eléctrico" }).map(
        (p) => p.id,
      ),
    ).toEqual(["g", "gdl"]);
  });
});
