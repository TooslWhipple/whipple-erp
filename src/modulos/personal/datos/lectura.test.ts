import { beforeEach, describe, expect, it } from "vitest";

import { restablecerDatos } from "@/nucleo/datos/almacen";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumar } from "@/nucleo/dinero";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import {
  coberturaDeCapacitacion,
  costoDePersonalPorSucursal,
  guardarParametrosDePersonal,
  repoCursos,
  repoEmpleados,
} from "../index";

async function activosDe(sucursalId?: string) {
  return (await repoEmpleados.listarTodas()).filter(
    (e) => e.activo && (sucursalId === undefined || e.sucursalId === sucursalId),
  );
}

async function obligatoriosActivos() {
  return (await repoCursos.listarTodas()).filter((c) => c.obligatorio && c.activo);
}

describe("lecturas del contrato de personal", () => {
  beforeEach(() =>
    prepararDatosDePrueba({ hoy: "2026-12-07", sucursalActivaId: "suc-002" }),
  );

  it("la cobertura trae como obligatorias los activos por seis, sin importar la sucursal activa", async () => {
    const obligatorios = await obligatoriosActivos();
    expect(obligatorios).toHaveLength(6);
    const cobertura = await coberturaDeCapacitacion();
    expect(cobertura.obligatorias).toBe((await activosDe()).length * 6);
    expect(cobertura.completas).toBeGreaterThan(0);
    expect(cobertura.completas).toBeLessThanOrEqual(cobertura.obligatorias);
  });

  it("con suc-001 solo cuenta sus empleados, y las dos sucursales suman el total", async () => {
    const [matriz, guadalajara] = IDS_SUCURSALES_DEMO;
    const deMatriz = await coberturaDeCapacitacion(matriz);
    const deGuadalajara = await coberturaDeCapacitacion(guadalajara);
    const total = await coberturaDeCapacitacion();
    expect(deMatriz.obligatorias).toBe((await activosDe(matriz)).length * 6);
    expect(deMatriz.obligatorias + deGuadalajara.obligatorias).toBe(total.obligatorias);
    expect(deMatriz.completas + deGuadalajara.completas).toBe(total.completas);
  });

  it("con una sucursal inexistente devuelve ceros", async () => {
    expect(await coberturaDeCapacitacion("suc-999")).toEqual({
      obligatorias: 0,
      completas: 0,
    });
  });

  it("el costo trae las dos sucursales con la suma de sueldos activos por 1.32, y sube con las cargas", async () => {
    const costo = await costoDePersonalPorSucursal();
    expect(Object.keys(costo).sort()).toEqual([...IDS_SUCURSALES_DEMO].sort());
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const sueldos = sumar((await activosDe(sucursalId)).map((e) => e.sueldoMensual));
      expect(costo[sucursalId]).toBeCloseTo(sueldos * 1.32, 2);
    }
    await guardarParametrosDePersonal({ cargasSociales: 0.4 });
    const conMasCargas = await costoDePersonalPorSucursal();
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      expect(conMasCargas[sucursalId]).toBeCloseTo((costo[sucursalId] / 1.32) * 1.4, 2);
    }
  });

  it("sin empleados no devuelve llaves", async () => {
    restablecerDatos("vacio");
    expect(await costoDePersonalPorSucursal()).toEqual({});
    expect(await coberturaDeCapacitacion()).toEqual({ obligatorias: 0, completas: 0 });
  });
});
