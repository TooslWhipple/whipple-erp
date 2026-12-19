import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoProductos } from "@/modulos/catalogos";
import { repoPromociones } from "@/modulos/ventas";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { catalogoDeMostrador, existenciasPorSucursal } from "./lectura";

const HOY = "2026-12-07";
const original = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => {
  prepararDatosDePrueba();
});
afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

describe("catálogo del mostrador", () => {
  it("trae solo inventariables activos, con existencia, y peso donde lo hay", async () => {
    const catalogo = await catalogoDeMostrador();
    const productos = await repoProductos.listarTodas();
    expect(catalogo.length).toBe(
      productos.filter((p) => p.inventariable && p.activo).length,
    );
    expect(catalogo.some((a) => a.existencia > 0)).toBe(true);
    const varilla = catalogo.find((a) => a.producto.descripcion.startsWith("Varilla"));
    expect(varilla?.peso?.metrosPorPieza).toBe(12);
    const cemento = catalogo.find((a) => a.producto.descripcion.startsWith("Cemento"));
    expect(cemento?.peso).toBeUndefined();
  });

  it("muestra la promoción de contado vigente solo con promociones prendida", async () => {
    await repoPromociones.crear({
      nombre: "Acero de temporada",
      descuento: 12,
      tipo: "TODOS",
      origen: "CAMPANA",
      inicio: HOY,
      departamentos: [],
      sucursales: [],
    });
    const conPromocion = await catalogoDeMostrador();
    expect(conPromocion.every((a) => (a.promocion?.descuento ?? 0) >= 12)).toBe(true);
    storeConfiguracion.setState({
      solucionesActivas: original.filter((id) => id !== "promociones"),
    });
    expect((await catalogoDeMostrador()).some((a) => a.promocion)).toBe(false);
  });

  it("con «Todas» pide elegir una sucursal", async () => {
    await conContextoDatos({ sucursalActivaId: null }, () =>
      expect(catalogoDeMostrador()).rejects.toThrow(
        "Selecciona una sucursal para vender.",
      ),
    );
  });
});

describe("existencia por sucursal", () => {
  it("da la existencia del almacén de mostrador de cada sucursal, sin filtrar por la activa", async () => {
    const [articulo] = (await catalogoDeMostrador()).filter((a) => a.existencia > 0);
    const existencias = await existenciasPorSucursal(articulo.producto.id);
    expect(existencias.map((e) => e.sucursalId)).toEqual(["suc-001", "suc-002"]);
    expect(existencias[0].cantidad).toBe(articulo.existencia);
  });
});
