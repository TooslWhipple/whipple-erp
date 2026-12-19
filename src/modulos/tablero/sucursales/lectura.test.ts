import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoEmpleados } from "@/modulos/personal";
import {
  repoFacturasVenta,
  repoVentasHistoricas,
  resumenDeVentas,
} from "@/modulos/ventas";
import { diasEntre } from "@/nucleo/fechas";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoSucursales } from "@/nucleo/sesion/repositorios";

import { DIAS_DEL_COMPARATIVO, leerComparativo } from "./lectura";

const HOY = "2026-12-07";
const original = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));
afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

function sinSolucion(id: string) {
  storeConfiguracion.setState({
    solucionesActivas: original.filter((solucion) => solucion !== id),
  });
}

describe("lectura del comparativo por sucursal", () => {
  it("con los datos demo hay una fila por sucursal activa con la venta de resumenDeVentas de los últimos 30 días", async () => {
    const comparativo = await leerComparativo(HOY);
    expect(comparativo.periodo).toEqual({ desde: "2026-11-08", hasta: HOY });
    const activas = (await repoSucursales.listarTodas()).filter((s) => s.activa);
    expect(comparativo.filas.map((f) => f.id).sort()).toEqual(
      activas.map((s) => s.id).sort(),
    );
    const facturas = await repoFacturasVenta.listarTodas();
    const historicas = await repoVentasHistoricas.listarTodas();
    for (const fila of comparativo.filas) {
      const esperada = resumenDeVentas(
        facturas.filter((f) => f.sucursalId === fila.id),
        historicas.filter((h) => h.sucursalId === fila.id),
        "2026-11-08",
        HOY,
      ).total;
      expect(fila.venta, fila.id).toBe(esperada);
      expect(fila.utilidad, fila.id).toBeCloseTo(fila.venta - fila.costo, 2);
    }
    expect(comparativo.ventaMinima).toBe(180_000);
  });

  it("con personal-y-capacitacion apagada el costo de personal es null, sin insight de capacitación y sin lanzar", async () => {
    sinSolucion("personal-y-capacitacion");
    const comparativo = await leerComparativo(HOY);
    expect(comparativo.filas.length).toBeGreaterThan(0);
    for (const fila of comparativo.filas) {
      expect(fila.costos.personal, fila.id).toBeNull();
    }
    expect(comparativo.insights.some((i) => i.id.startsWith("capacitacion-"))).toBe(
      false,
    );
  });

  it("con la fuente prendida, una sucursal sin empleados activos vale 0 y no null", async () => {
    await conContextoDatos({ sucursalActivaId: "suc-002" }, async () => {
      for (const empleado of await repoEmpleados.listar()) {
        await repoEmpleados.eliminar(empleado.id);
      }
    });
    const comparativo = await leerComparativo(HOY);
    const guadalajara = comparativo.filas.find((f) => f.id === "suc-002");
    expect(guadalajara?.costos.personal).toBe(0);
    const matriz = comparativo.filas.find((f) => f.id === "suc-001");
    expect(matriz?.costos.personal).toBeGreaterThan(0);
  });

  it("con las tres fuentes de costo apagadas cada una queda en null", async () => {
    storeConfiguracion.setState({
      solucionesActivas: original.filter(
        (s) =>
          s !== "personal-y-capacitacion" &&
          s !== "planeador-de-rutas" &&
          s !== "mantenimiento-de-equipo",
      ),
    });
    const comparativo = await leerComparativo(HOY);
    for (const fila of comparativo.filas) {
      expect(fila.costos).toEqual({
        personal: null,
        traslados: null,
        mantenimiento: null,
      });
      expect(fila.costo).toBe(0);
    }
  });

  it("la ventana es de 30 días y la utilidad sale positiva en cualquier fecha de la demo", async () => {
    for (const fecha of ["2026-12-02", "2026-12-17", "2026-12-30", "2027-01-03"]) {
      await prepararDatosDePrueba({ hoy: fecha });
      const comparativo = await leerComparativo(fecha);
      expect(diasEntre(comparativo.periodo.desde, comparativo.periodo.hasta) + 1).toBe(
        DIAS_DEL_COMPARATIVO,
      );
      expect(comparativo.periodo.hasta).toBe(fecha);
      for (const fila of comparativo.filas) {
        expect(fila.utilidad, `${fecha} ${fila.id} utilidad`).toBeGreaterThan(0);
        expect(
          fila.costos.traslados ?? 0,
          `${fecha} ${fila.id} traslados`,
        ).toBeGreaterThan(0);
      }
    }
  });
});
