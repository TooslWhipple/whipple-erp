import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  repoFacturasVenta,
  repoVentasHistoricas,
  resumenDeVentas,
} from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { SEMANAS_DEL_DIARIO } from "./diario";
import { leerEntradaDelDiario } from "./lectura-del-diario";

const HOY = "2026-12-07";
const original = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: "suc-001" }));
afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

function sinSoluciones(ids: readonly string[]) {
  storeConfiguracion.setState({
    solucionesActivas: original.filter((solucion) => !ids.includes(solucion)),
  });
}

describe("lectura del reporte diario", () => {
  it("con los datos demo trae las dos semanas y las ocho semanas de venta de la sucursal activa", async () => {
    const entrada = await leerEntradaDelDiario(HOY);
    const facturas = (await repoFacturasVenta.listarTodas()).filter(
      (f) => f.sucursalId === "suc-001",
    );
    const historicas = (await repoVentasHistoricas.listarTodas()).filter(
      (h) => h.sucursalId === "suc-001",
    );
    expect(entrada.ventas?.ultimaSemana).toBe(
      resumenDeVentas(facturas, historicas, "2026-12-01", HOY).total,
    );
    expect(entrada.semanas).toHaveLength(SEMANAS_DEL_DIARIO);
    expect(entrada.semanas?.at(-1)?.semana).toBe(HOY);
    expect(entrada.semanas?.[0].semana).toBe("2026-10-19");
    expect(entrada.cotizacionesAbiertas).not.toBeNull();
    expect(entrada.cartera?.saldo).toBeGreaterThan(0);
    expect(entrada.entregas).not.toBeNull();
  });

  it("con app-de-reparto apagada las entregas son null y no lanza", async () => {
    sinSoluciones(["app-de-reparto"]);
    const entrada = await leerEntradaDelDiario(HOY);
    expect(entrada.entregas).toBeNull();
    expect(entrada.ventas).not.toBeNull();
  });

  it("sin ventas-y-crm ni cartera, sus fuentes quedan en null sin lanzar", async () => {
    sinSoluciones(["ventas-y-crm", "cuentas-por-cobrar-y-pagar"]);
    const entrada = await leerEntradaDelDiario(HOY);
    expect(entrada.ventas).toBeNull();
    expect(entrada.semanas).toBeNull();
    expect(entrada.cotizacionesAbiertas).toBeNull();
    expect(entrada.cartera).toBeNull();
  });
});
