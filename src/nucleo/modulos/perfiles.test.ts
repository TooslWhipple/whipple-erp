import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";

import { PERFILES, alEncender, modulosDePerfil, puedeApagarse } from "./perfiles";
import type { IdModulo } from "./tipos";

const MODULOS_COMPLETOS = MODULOS.map((m) => m.id);

describe("perfiles", () => {
  it("constructora tiene todos; comercializadora y servicios quitan lo suyo", () => {
    expect(modulosDePerfil("constructora")).toEqual(MODULOS_COMPLETOS);
    expect(modulosDePerfil("comercializadora")).not.toContain("proyectos");
    expect(modulosDePerfil("comercializadora")).not.toContain("obra");
    expect(modulosDePerfil("servicios")).toEqual([
      "tablero",
      "finanzas",
      "ventas",
      "contabilidad",
      "catalogos",
      "administracion",
    ]);
  });

  it("todo perfil respeta las dependencias de sus módulos", () => {
    for (const perfil of PERFILES) {
      for (const id of perfil.modulos) {
        const modulo = MODULOS.find((m) => m.id === id);
        for (const requerido of modulo?.requiere ?? []) {
          expect(perfil.modulos, `${perfil.id}: ${id} requiere ${requerido}`).toContain(
            requerido,
          );
        }
      }
    }
  });

  it("puedeApagarse niega los esenciales y los que otro activo requiere", () => {
    expect(puedeApagarse("catalogos", MODULOS_COMPLETOS, MODULOS)).toMatchObject({
      puede: false,
    });
    const finanzas = puedeApagarse("finanzas", MODULOS_COMPLETOS, MODULOS);
    expect(finanzas.puede).toBe(false);
    if (!finanzas.puede) {
      expect(finanzas.motivo).toContain("Control de obra");
    }
    expect(puedeApagarse("obra", MODULOS_COMPLETOS, MODULOS)).toEqual({ puede: true });
    const sinDependientes: IdModulo[] = [
      "tablero",
      "finanzas",
      "catalogos",
      "administracion",
    ];
    expect(puedeApagarse("finanzas", sinDependientes, MODULOS)).toEqual({ puede: true });
  });

  it("alEncender enciende también lo que requiere, en orden del registro", () => {
    const base: IdModulo[] = ["tablero", "catalogos", "administracion"];
    expect(alEncender("obra", base, MODULOS)).toEqual([
      "tablero",
      "proyectos",
      "obra",
      "finanzas",
      "catalogos",
      "administracion",
    ]);
    expect(alEncender("compras", base, MODULOS)).toEqual([
      "tablero",
      "finanzas",
      "compras",
      "inventario",
      "catalogos",
      "administracion",
    ]);
  });
});
