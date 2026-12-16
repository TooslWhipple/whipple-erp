import { describe, expect, expectTypeOf, it } from "vitest";

import { MODULOS_ORIGINALES } from "@/modulos/pruebas";
import { MODULOS } from "@/modulos/registro";

import {
  AREAS,
  SOLUCIONES,
  solucionDe,
  solucionesDeModulo,
  solucionesDisponibles,
  type IdSolucion,
} from "./soluciones";
import type { IdModulo } from "./tipos";

const BASES = [
  "tablero-ejecutivo",
  "proyectos-y-presupuesto",
  "control-de-obra",
  "cuentas-por-cobrar-y-pagar",
  "buzon-sat",
  "ventas-y-crm",
  "compras",
  "inventario-y-almacenes",
  "contabilidad",
  "administracion-y-roles",
];

const MODULOS_VALIDOS: readonly IdModulo[] = [
  "tablero",
  "proyectos",
  "obra",
  "finanzas",
  "ventas",
  "compras",
  "inventario",
  "contabilidad",
  "catalogos",
  "administracion",
  "bandeja",
  "mapas",
  "inmuebles",
  "mantenimiento",
  "logistica",
  "punto-de-venta",
  "comercio-exterior",
  "personal",
  "copiloto",
  "portales",
  "ganaderia",
  "espacios",
];

describe("catálogo de soluciones", () => {
  it("tiene 88 soluciones con ids únicos", () => {
    expect(SOLUCIONES).toHaveLength(88);
    const ids = SOLUCIONES.map((s) => s.id);
    expect(new Set(ids).size).toBe(88);
  });

  it("cuenta 10 BASE, 43 NUCLEO y 35 PLUGIN", () => {
    const porTipo = (tipo: string) => SOLUCIONES.filter((s) => s.tipo === tipo).length;
    expect(porTipo("BASE")).toBe(10);
    expect(porTipo("NUCLEO")).toBe(43);
    expect(porTipo("PLUGIN")).toBe(35);
    expect(SOLUCIONES.filter((s) => s.tipo === "BASE").map((s) => s.id)).toEqual(BASES);
  });

  it("cada solución apunta a un módulo y a un área válidos", () => {
    for (const solucion of SOLUCIONES) {
      expect(MODULOS_VALIDOS, solucion.id).toContain(solucion.modulo);
      expect(AREAS, solucion.id).toContain(solucion.area);
    }
    expect(new Set(SOLUCIONES.map((s) => s.area)).size).toBe(AREAS.length);
  });

  it("IdSolucion es una unión literal, no string", () => {
    expectTypeOf<IdSolucion>().not.toEqualTypeOf<string>();
    expectTypeOf<"buzon-sat">().toExtend<IdSolucion>();
  });

  it("solucionDe y solucionesDeModulo leen el catálogo", () => {
    expect(solucionDe("buzon-sat").nombre).toBe("Buzón SAT");
    expect(
      solucionesDeModulo("finanzas")
        .slice(0, 2)
        .map((s) => s.id),
    ).toEqual(["cuentas-por-cobrar-y-pagar", "buzon-sat"]);
  });

  it("los diez manifiestos originales ofrecen exactamente las diez base", () => {
    expect(solucionesDisponibles(MODULOS_ORIGINALES)).toEqual(BASES);
  });

  it("el registro incluye las diez base", () => {
    const disponibles = solucionesDisponibles(MODULOS);
    for (const id of BASES) {
      expect(disponibles).toContain(id);
    }
  });
});
