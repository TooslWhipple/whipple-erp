import { describe, expect, it } from "vitest";

import { SOLUCIONES, type IdSolucion } from "@/nucleo/modulos/soluciones";

import { vistaCatalogo } from "./agregados";

const DIEZ: IdSolucion[] = [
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

const ACTIVAS: IdSolucion[] = [
  "tablero-ejecutivo",
  "buzon-sat",
  "administracion-y-roles",
];

function vista(filtros = {}, verOrigen = false) {
  return vistaCatalogo({
    soluciones: SOLUCIONES,
    disponibles: DIEZ,
    activas: ACTIVAS,
    filtros,
    verOrigen,
  });
}

describe("vista del catálogo de soluciones", () => {
  it("los indicadores cuentan el catálogo completo", () => {
    expect(vista().indicadores).toEqual({
      soluciones: 88,
      industrias: 13,
      disponibles: 10,
      enConstruccion: 78,
    });
    expect(vista({ industria: "Ganadería" }).indicadores.soluciones).toBe(88);
  });

  it("una columna por área, en el orden de AREAS", () => {
    const columnas = vista().columnas;
    expect(columnas).toHaveLength(13);
    expect(columnas[0].area).toBe("Proyectos y obra");
    expect(columnas.at(-1)?.area).toBe("Plataforma");
    expect(columnas.flatMap((c) => c.tarjetas)).toHaveLength(88);
  });

  it("Mi paquete lista las activas en el orden del catálogo", () => {
    expect(vista().miPaquete.map((t) => t.id)).toEqual(ACTIVAS);
  });

  it("el filtro por industria reduce las columnas", () => {
    const columnas = vista({ industria: "Ganadería" }).columnas;
    expect(columnas.length).toBeLessThan(13);
    expect(columnas.length).toBeGreaterThan(0);
    for (const columna of columnas) {
      expect(columna.tarjetas.every((t) => t.industria === "Ganadería")).toBe(true);
    }
  });

  it("filtra por tipo y por estado", () => {
    const base = vista({ tipo: "BASE" }).columnas.flatMap((c) => c.tarjetas);
    expect(base.map((t) => t.id).sort()).toEqual([...DIEZ].sort());
    const enConstruccion = vista({ estado: "EN_CONSTRUCCION" }).columnas.flatMap(
      (c) => c.tarjetas,
    );
    expect(enConstruccion).toHaveLength(78);
    expect(enConstruccion.every((t) => !t.disponible)).toBe(true);
  });

  it("sin verOrigen no trae el origen; con él, sí", () => {
    const sin = vista().columnas.flatMap((c) => c.tarjetas);
    expect(sin.every((t) => !("origen" in t))).toBe(true);
    const con = vista({}, true).columnas.flatMap((c) => c.tarjetas);
    expect(con.find((t) => t.id === "buzon-sat")?.origen).toBe("Whipple ERP");
  });

  it("las industrias del filtro van en orden alfabético", () => {
    const industrias = vista().industrias;
    expect(industrias).toHaveLength(13);
    expect(industrias[0]).toBe("Acero y materiales");
  });
});
