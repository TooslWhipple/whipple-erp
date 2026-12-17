import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { cargarColecciones, cargarDatosDeReporte } from "./cargar-datos";

describe("carga de datos de reporte sin React", () => {
  beforeEach(() => prepararDatosDePrueba());

  it('con necesita: ["cobrar"] solo esa colección trae filas y las demás vienen vacías', async () => {
    const colecciones = await cargarColecciones(["cobrar"]);
    expect(colecciones.cobrar.length).toBeGreaterThan(0);
    const otras = Object.entries(colecciones).filter(([clave]) => clave !== "cobrar");
    expect(otras).toHaveLength(14);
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
});
