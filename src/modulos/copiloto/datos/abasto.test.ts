import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { repoEmbarques } from "@/modulos/comercio-exterior";
import { repoOrdenesCompra } from "@/modulos/compras";
import { repoCuentasPorCobrar, repoLineasDeCredito } from "@/modulos/finanzas";
import { repoMovimientosInventario } from "@/modulos/inventario";
import { repoPedidos } from "@/modulos/ventas";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

import { productosBajoObjetivo } from "../dominio/abasto";
import { HOY } from "../dominio/fixtures";
import { cargarContextoDeAbasto } from "./abasto";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

function apagar(...ids: IdSolucion[]) {
  storeConfiguracion.setState({
    solucionesActivas: solucionesOriginales.filter((id) => !ids.includes(id)),
  });
}

beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));
afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

async function tamanos(): Promise<number[]> {
  const colecciones = await Promise.all([
    repoProductos.listarTodas(),
    repoClientes.listarTodas(),
    repoMovimientosInventario.listarTodas(),
    repoOrdenesCompra.listarTodas(),
    repoEmbarques.listarTodas(),
    repoPedidos.listarTodas(),
    repoAutorizaciones.listarTodas(),
    repoCuentasPorCobrar.listarTodas(),
    repoLineasDeCredito.listarTodas(),
  ]);
  return colecciones.map((filas) => filas.length);
}

describe("cargarContextoDeAbasto", () => {
  it("con las semillas trae cobertura, embarques y pedidos, y hay productos bajo el objetivo", async () => {
    const contexto = await cargarContextoDeAbasto();
    expect(contexto.hoy).toBe(HOY);
    expect(contexto.faltantes).toEqual([]);
    expect(contexto.embarques?.length).toBeGreaterThan(0);
    expect(contexto.pedidos?.pedidos.length).toBeGreaterThan(0);
    expect(contexto.pedidos?.autorizaciones).toBeDefined();
    expect(contexto.pedidos?.semaforos).toBeDefined();
    expect(productosBajoObjetivo(contexto.coberturas ?? [])).not.toEqual([]);
  });

  it("no cambia el tamaño de ninguna colección", async () => {
    const antes = await tamanos();
    await cargarContextoDeAbasto();
    expect(await tamanos()).toEqual(antes);
  });

  it("anota lo apagado, y sin Inventario visual los pedidos conservan su existencia", async () => {
    apagar("inventario-visual", "embarques");
    const contexto = await cargarContextoDeAbasto();
    expect(contexto.coberturas).toBeUndefined();
    expect(contexto.embarques).toBeUndefined();
    expect(contexto.faltantes).toEqual(["inventario-visual", "embarques"]);
    expect(contexto.pedidos?.existencias.size).toBeGreaterThan(0);
  });

  it("sin autorizaciones ni crédito esos motivos no se evalúan y no son faltantes", async () => {
    apagar("autorizaciones", "credito-y-estado-de-cuenta");
    const contexto = await cargarContextoDeAbasto();
    expect(contexto.pedidos?.autorizaciones).toBeUndefined();
    expect(contexto.pedidos?.semaforos).toBeUndefined();
    expect(contexto.faltantes).toEqual([]);
  });
});
