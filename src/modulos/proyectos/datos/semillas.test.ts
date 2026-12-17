import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { TASA_IVA } from "@/nucleo/dinero";
import { sumarMeses } from "@/nucleo/fechas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { presupuestoTotal } from "../dominio/reglas";
import type { Proyecto } from "../dominio/tipos";
import { repoProyectos } from "./repositorios";
import { semillaProyectos } from "./semillas";

const HOY = "2026-12-07";

function deSucursal(proyectos: Proyecto[], sucursalId: string): Proyecto[] {
  return proyectos.filter((proyecto) => proyecto.sucursalId === sucursalId);
}

function estados(proyectos: Proyecto[]): string[] {
  return proyectos.map((proyecto) => proyecto.estado).sort();
}

describe("semillaProyectos", () => {
  const proyectos = semillaProyectos(HOY);

  it("es determinista: la misma fecha da las mismas filas", () => {
    expect(semillaProyectos(HOY)).toEqual(proyectos);
  });

  it("siembra proy-0001 a proy-0008 con el reparto por sucursal y estado", () => {
    expect(proyectos.map((p) => p.id)).toEqual([
      "proy-0001",
      "proy-0002",
      "proy-0003",
      "proy-0004",
      "proy-0005",
      "proy-0006",
      "proy-0007",
      "proy-0008",
    ]);
    const matriz = deSucursal(proyectos, "suc-001");
    const guadalajara = deSucursal(proyectos, "suc-002");
    expect(matriz.map((p) => p.id)).toEqual([
      "proy-0001",
      "proy-0002",
      "proy-0003",
      "proy-0004",
      "proy-0005",
    ]);
    expect(estados(matriz)).toEqual([
      "EN_CURSO",
      "EN_CURSO",
      "EN_CURSO",
      "PLANEACION",
      "TERMINADO",
    ]);
    expect(estados(guadalajara)).toEqual(["EN_CURSO", "EN_CURSO", "PAUSADO"]);
  });

  it("cada proyecto es de un cliente activo existente y distinto", () => {
    const activos = new Set(
      semillaClientes(HOY)
        .filter((cliente) => cliente.activo)
        .map((cliente) => cliente.id),
    );
    expect(proyectos.every((p) => activos.has(p.clienteId))).toBe(true);
    expect(new Set(proyectos.map((p) => p.clienteId)).size).toBe(proyectos.length);
  });

  it("el responsable es de los permitidos en su sucursal", () => {
    for (const proyecto of deSucursal(proyectos, "suc-001")) {
      expect(["usr-001", "usr-007", "usr-008"]).toContain(proyecto.responsableId);
    }
    for (const proyecto of deSucursal(proyectos, "suc-002")) {
      expect(["usr-001", "usr-013"]).toContain(proyecto.responsableId);
    }
  });

  it("las claves llevan el código de la sucursal y el año de alta, consecutivas", () => {
    for (const proyecto of proyectos) {
      const codigo = proyecto.sucursalId === "suc-001" ? "MTY" : "GDL";
      expect(proyecto.clave).toMatch(
        new RegExp(`^PRY-${codigo}-${proyecto.creadoEn.slice(0, 4)}-\\d{4}$`),
      );
    }
    expect(new Set(proyectos.map((p) => p.clave)).size).toBe(proyectos.length);
    const grupos = new Map<string, number[]>();
    for (const proyecto of proyectos) {
      const serie = proyecto.clave.slice(0, -5);
      grupos.set(serie, [...(grupos.get(serie) ?? []), Number(proyecto.clave.slice(-4))]);
    }
    for (const numeros of grupos.values()) {
      expect([...numeros].sort((a, b) => a - b)).toEqual(numeros.map((_, i) => i + 1));
    }
  });

  it("las fechas son coherentes con el estado", () => {
    for (const proyecto of proyectos) {
      expect(proyecto.creadoEn.slice(0, 10) <= HOY).toBe(true);
      expect(proyecto.fechaFinEstimada !== undefined).toBe(true);
      expect((proyecto.fechaFinEstimada ?? "") > proyecto.fechaInicio).toBe(true);
      if (proyecto.estado === "EN_CURSO") {
        expect(proyecto.fechaInicio <= sumarMeses(HOY, -2)).toBe(true);
        expect(proyecto.fechaInicio >= sumarMeses(HOY, -10)).toBe(true);
      }
      if (proyecto.estado === "TERMINADO") {
        expect((proyecto.fechaFinEstimada ?? "") < HOY).toBe(true);
      }
      if (proyecto.estado === "PLANEACION") {
        expect(proyecto.fechaInicio > HOY).toBe(true);
      }
      if (proyecto.estado !== "PLANEACION") {
        expect(proyecto.creadoEn.slice(0, 10) <= proyecto.fechaInicio).toBe(true);
      }
    }
  });

  it("la venta lleva IVA al 16% y el presupuesto queda entre 70 y 90% de la venta sin IVA", () => {
    for (const proyecto of proyectos) {
      expect(proyecto.ivaVenta).toBeCloseTo(proyecto.subtotalVenta * TASA_IVA, 2);
      expect(proyecto.valorVenta).toBeCloseTo(
        proyecto.subtotalVenta + proyecto.ivaVenta,
        2,
      );
      const proporcion = presupuestoTotal(proyecto) / proyecto.subtotalVenta;
      expect(proporcion).toBeGreaterThanOrEqual(0.7);
      expect(proporcion).toBeLessThanOrEqual(0.9);
      expect(Object.values(proyecto.presupuesto).every((monto) => monto > 0)).toBe(true);
    }
  });
});

describe("repoProyectos", () => {
  it("lista solo los proyectos de la sucursal activa, o todos con «Todas»", async () => {
    prepararDatosDePrueba({ sucursalActivaId: "suc-002" });
    expect((await repoProyectos.listar()).map((p) => p.id)).toEqual([
      "proy-0006",
      "proy-0007",
      "proy-0008",
    ]);
    prepararDatosDePrueba({ sucursalActivaId: null });
    expect(await repoProyectos.listar()).toHaveLength(8);
    await expect(
      repoProyectos.actualizar("proy-0001", { nombre: "Otro" }),
    ).rejects.toThrow("Selecciona una sucursal para operar.");
  });
});
