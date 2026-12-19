import { describe, expect, it } from "vitest";

import { semillaProyectos } from "@/modulos/proyectos";

import { PROYECTOS_SIN_UBICAR, semillaUbicaciones } from "./semillas";

const HOY = "2026-12-07";

describe("semillaUbicaciones", () => {
  const ubicaciones = semillaUbicaciones(HOY);
  const proyectos = semillaProyectos(HOY);
  const obras = ubicaciones.filter((u) => u.tipo === "OBRA");

  it("es determinista y cabe en el tope de filas", () => {
    expect(semillaUbicaciones(HOY)).toEqual(ubicaciones);
    expect(ubicaciones.length).toBeLessThan(300);
    expect(new Set(ubicaciones.map((u) => u.id)).size).toBe(ubicaciones.length);
  });

  it("deja sin ubicar dos proyectos, uno de cada sucursal", () => {
    const ubicados = new Set(obras.map((o) => o.proyectoId));
    const sinUbicar = proyectos.filter((p) => !ubicados.has(p.id));
    expect(sinUbicar.map((p) => p.id)).toEqual([...PROYECTOS_SIN_UBICAR]);
    expect(new Set(sinUbicar.map((p) => p.sucursalId))).toEqual(
      new Set(["suc-001", "suc-002"]),
    );
  });

  it("cada obra está en la sucursal de su proyecto", () => {
    const sucursalDe = new Map(proyectos.map((p) => [p.id, p.sucursalId]));
    expect(obras).toHaveLength(6);
    for (const obra of obras) {
      expect(obra.sucursalId).toBe(sucursalDe.get(obra.proyectoId ?? ""));
    }
  });

  it("trae una base por sucursal y una oficina en la matriz", () => {
    const bases = ubicaciones.filter((u) => u.tipo === "BASE");
    expect(bases.map((b) => b.sucursalId).sort()).toEqual(["suc-001", "suc-002"]);
    const oficinas = ubicaciones.filter((u) => u.tipo === "OFICINA");
    expect(oficinas.map((o) => o.sucursalId)).toEqual(["suc-001"]);
    expect(ubicaciones.filter((u) => u.tipo !== "OBRA").every((u) => !u.proyectoId)).toBe(
      true,
    );
  });

  it("las zonas no se repiten entre sucursales y todas tienen al menos una obra", () => {
    const sucursalesDeZona = new Map<string, Set<string>>();
    for (const u of ubicaciones) {
      sucursalesDeZona.set(
        u.zona,
        (sucursalesDeZona.get(u.zona) ?? new Set()).add(u.sucursalId),
      );
    }
    for (const sucursales of sucursalesDeZona.values()) {
      expect(sucursales.size).toBe(1);
    }
    const zonasConObra = new Set(obras.map((o) => o.zona));
    expect([...sucursalesDeZona.keys()].every((zona) => zonasConObra.has(zona))).toBe(
      true,
    );
  });
});
