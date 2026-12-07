import { describe, expect, it } from "vitest";

import { resolverRuta, todosLosPermisos } from "@/nucleo/modulos/rutas";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import { MODULOS } from "./registro";

describe("registro de módulos", () => {
  it("tiene los diez módulos con sus nombres", () => {
    expect(MODULOS.map((m) => m.nombre)).toEqual([
      "Tablero",
      "Proyectos",
      "Control de obra",
      "Finanzas",
      "Ventas",
      "Compras",
      "Inventario",
      "Contabilidad",
      "Catálogos",
      "Administración",
    ]);
    expect(MODULOS.filter((m) => m.esencial).map((m) => m.id)).toEqual([
      "tablero",
      "catalogos",
      "administracion",
    ]);
  });

  it("no hay rutas ni códigos de permiso repetidos", () => {
    const rutas = MODULOS.flatMap((m) => m.navegacion.map((item) => item.ruta));
    expect(new Set(rutas).size).toBe(rutas.length);
    const codigos = todosLosPermisos(MODULOS);
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it("todo recurso incluye la acción ver", () => {
    for (const modulo of MODULOS) {
      for (const recurso of modulo.recursos) {
        expect(recurso.acciones, `${modulo.id}.${recurso.id}`).toContain("ver");
      }
    }
  });

  it("cada pantalla exige el ver de un recurso de su módulo", () => {
    const codigos = new Set(todosLosPermisos(MODULOS));
    for (const modulo of MODULOS) {
      for (const item of modulo.navegacion) {
        expect(item.permiso.startsWith(`${modulo.id}.`)).toBe(true);
        expect(item.permiso.endsWith(".ver")).toBe(true);
        expect(codigos.has(item.permiso), item.permiso).toBe(true);
      }
    }
  });

  it("las dependencias requiere existen y no forman ciclos", () => {
    const ids = new Set(MODULOS.map((m) => m.id));
    const visitando = new Set<IdModulo>();
    const terminados = new Set<IdModulo>();
    const visitar = (id: IdModulo) => {
      if (terminados.has(id)) return;
      expect(visitando.has(id), `ciclo en ${id}`).toBe(false);
      visitando.add(id);
      const modulo = MODULOS.find((m) => m.id === id);
      for (const requerido of modulo?.requiere ?? []) {
        expect(ids.has(requerido)).toBe(true);
        visitar(requerido);
      }
      visitando.delete(id);
      terminados.add(id);
    };
    MODULOS.forEach((m) => visitar(m.id));
  });

  it("resolverRuta asigna /ventas/cotizaciones/abc a Cotizaciones", () => {
    expect(resolverRuta("/ventas/cotizaciones/abc", MODULOS)?.item.etiqueta).toBe(
      "Cotizaciones",
    );
    expect(resolverRuta("/obra/pry-0001", MODULOS)?.modulo.id).toBe("obra");
    expect(resolverRuta("/mis-licitaciones/lic-1", MODULOS)?.item.permiso).toBe(
      "obra.portal-contratista.ver",
    );
    expect(resolverRuta("/no-existe", MODULOS)).toBeUndefined();
  });
});
