import { beforeEach, describe, expect, it } from "vitest";

import { contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { MAX_BARRAS } from "./calculos";
import { cargarColecciones, cargarDatosDeReporte } from "./cargar-datos";
import { REPORTES } from "./definiciones";

describe("carga de datos de reporte sin React", () => {
  beforeEach(() => prepararDatosDePrueba());

  it('con necesita: ["cobrar"] solo esa colección trae filas y las demás vienen vacías', async () => {
    const colecciones = await cargarColecciones(["cobrar"]);
    expect(colecciones.cobrar.length).toBeGreaterThan(0);
    const otras = Object.entries(colecciones).filter(([clave]) => clave !== "cobrar");
    expect(otras).toHaveLength(17);
    for (const [clave, filas] of otras) {
      expect(filas, clave).toEqual([]);
    }
  });

  it("cargarDatosDeReporte trae los nombres y la fecha pedida", async () => {
    const datos = await cargarDatosDeReporte(["facturas", "historicas"], "2026-11-30");
    expect(datos.hoy).toBe("2026-11-30");
    expect(datos.clientes.length).toBeGreaterThan(0);
    expect(datos.proveedores.length).toBeGreaterThan(0);
    expect(datos.usuarios.length).toBeGreaterThan(0);
    expect(datos.facturas.length).toBeGreaterThan(0);
    expect(datos.pagos).toEqual([]);
  });

  it("la ocupación semanal de plazas carga plazas, locales y contratos, y da filas con datos de la demo", async () => {
    const reporte = REPORTES.find((r) => r.id === "ocupacion-semanal-plazas");
    if (!reporte) throw new Error("Falta el reporte de ocupación semanal de plazas");
    const datos = await cargarDatosDeReporte(reporte.necesita, contextoDatos().hoy);
    expect(datos.plazas.length).toBeGreaterThan(0);
    expect(datos.locales.length).toBeGreaterThan(0);
    expect(datos.contratosDeRenta.length).toBeGreaterThan(0);
    expect(datos.productos).toEqual([]);
    // Sin cartera de rentas: la recibe quien ve el Tablero de plaza, aunque no vea la cobranza.
    expect(datos.cobrar).toEqual([]);
    const resultado = reporte.calcular(datos, { desde: datos.hoy, hasta: datos.hoy });
    const enOperacion = datos.plazas.filter((p) => p.estatus === "EN_OPERACION");
    expect(resultado.tabla.filas).toHaveLength(enOperacion.length);
    expect(resultado.tabla.filas.every((f) => typeof f.ocupacion === "number")).toBe(
      true,
    );
    expect(resultado.tabla.filas.some((f) => Number(f.vacantes) > 0)).toBe(true);
    const valor = (etiqueta: string) =>
      resultado.indicadores.find((i) => i.etiqueta === etiqueta)?.valor ?? -1;
    expect(valor("Ocupación general")).toBeGreaterThan(0);
    expect(valor("Ocupación general")).toBeLessThanOrEqual(1);
    expect(valor("Contratos por vencer")).toBeGreaterThan(0);
    expect(resultado.indicadores.map((i) => i.etiqueta)).toEqual([
      "Ocupación general",
      "Locales vacantes",
      "Contratos por vencer",
    ]);
    expect(resultado.grafica.datos).toHaveLength(
      Math.min(enOperacion.length, MAX_BARRAS),
    );
  });
});
