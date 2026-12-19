import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { repoLotesDeSincronizacion } from "./datos/repositorios";
import { guardarConfiguracion } from "./datos/servicios";
import { tareaSincronizacionErpExterno, tareasDeIntegraciones } from "./tareas";

const HOY = "2026-12-07";
const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => prepararDatosDePrueba());
afterEach(() => {
  vi.restoreAllMocks();
  storeConfiguracion.setState({ solucionesActivas: solucionesOriginales });
});

async function lotesAutomaticosDeHoy() {
  return (await repoLotesDeSincronizacion.listarTodas()).filter(
    (lote) => lote.automatico && lote.fecha === HOY,
  );
}

async function encender(entidadesActivas: ("POLIZAS" | "CLIENTES" | "PROVEEDORES")[]) {
  await guardarConfiguracion({
    destino: "ODOO",
    entidadesActivas,
    automatica: true,
  });
}

describe("tarea de sincronización con ERP externo", () => {
  it("se declara con su clave y su solución, y es la única del aporte", () => {
    expect(tareaSincronizacionErpExterno).toMatchObject({
      clave: "administracion.sincronizacion-erp-externo",
      etiqueta: "Sincronización con ERP externo",
      modulo: "administracion",
      solucion: "sincronizacion-erp-externo",
    });
    expect(tareasDeIntegraciones()).toEqual([tareaSincronizacionErpExterno]);
  });

  it("apagada no crea lotes", async () => {
    expect(await tareaSincronizacionErpExterno.ejecutar(HOY)).toBe(
      "Sincronización automática apagada",
    );
    expect(await lotesAutomaticosDeHoy()).toEqual([]);
  });

  it("encendida con pólizas y clientes crea dos lotes automáticos", async () => {
    await encender(["POLIZAS", "CLIENTES"]);
    const resumen = await tareaSincronizacionErpExterno.ejecutar(HOY);
    expect(resumen).toMatch(/^2 lotes enviados con \d+ registros$/);
    const lotes = await lotesAutomaticosDeHoy();
    expect(lotes.map((lote) => lote.entidad).sort()).toEqual(["CLIENTES", "POLIZAS"]);
    expect(lotes.find((lote) => lote.entidad === "POLIZAS")).toMatchObject({
      sucursalId: "suc-001",
      periodo: "2026-12",
      usuarioId: "sistema",
    });
  });

  it("en la segunda sucursal repite las pólizas con su sucursal y no los clientes", async () => {
    await encender(["POLIZAS", "CLIENTES"]);
    await tareaSincronizacionErpExterno.ejecutar(HOY);
    const resumen = await conContextoDatos({ sucursalActivaId: "suc-002" }, () =>
      tareaSincronizacionErpExterno.ejecutar(HOY),
    );
    expect(resumen).toContain("1 lote enviado");
    expect(resumen).toContain("Clientes (ya se enviaron hoy)");
    const lotes = await lotesAutomaticosDeHoy();
    expect(lotes.filter((lote) => lote.entidad === "CLIENTES")).toHaveLength(1);
    expect(
      lotes.filter((lote) => lote.entidad === "POLIZAS").map((lote) => lote.sucursalId),
    ).toEqual(["suc-001", "suc-002"]);
  });

  it("con Contabilidad apagada omite las pólizas sin error y lo dice", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter((id) => id !== "contabilidad"),
    });
    await encender(["POLIZAS", "PROVEEDORES"]);
    const resumen = await tareaSincronizacionErpExterno.ejecutar(HOY);
    expect(resumen).toContain("Pólizas (Contabilidad apagada)");
    expect(resumen).not.toContain("Fallidas");
    expect((await lotesAutomaticosDeHoy()).map((lote) => lote.entidad)).toEqual([
      "PROVEEDORES",
    ]);
  });

  it("un error que no es de negocio se relanza y no se vuelve «Fallidas»", async () => {
    await encender(["CLIENTES"]);
    vi.spyOn(repoLotesDeSincronizacion, "crear").mockRejectedValue(
      new TypeError("defecto"),
    );
    await expect(tareaSincronizacionErpExterno.ejecutar(HOY)).rejects.toThrow(TypeError);
  });
});
