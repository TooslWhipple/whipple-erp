import {
  repoCategorias,
  repoClientes,
  repoProductos,
  repoProveedores,
} from "@/modulos/catalogos";
import { repoOrdenesCompra } from "@/modulos/compras";
import { repoCuentasPorCobrar, repoCuentasPorPagar, repoPagos } from "@/modulos/finanzas";
import { repoContratos, repoLocales, repoPlazas } from "@/modulos/inmuebles";
import { repoAlmacenes, repoMovimientosInventario } from "@/modulos/inventario";
import { repoContratosObra, repoCortes, repoEstimaciones } from "@/modulos/obra";
import { repoProyectos } from "@/modulos/proyectos";
import { repoFacturasVenta, repoPedidos, repoVentasHistoricas } from "@/modulos/ventas";
import type { Repositorio } from "@/nucleo/datos/repositorio";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import type { ClaveColeccion, ColeccionesReporte, DatosReporte } from "./tipos";

/*
 * Carga de los datos de un reporte sin React (decisión 14 del sub-plan 17 del
 * catálogo 88): la usan `useDatosReporte` y la tarea de los reportes
 * programados, que no puede llamar un hook. Lee con `listar`: la sucursal
 * activa, o la de la corrida dentro del programador.
 */

/** Lee las colecciones que pide el reporte; las demás van vacías. */
export async function cargarColecciones(
  necesita: readonly ClaveColeccion[],
): Promise<ColeccionesReporte> {
  const leer = <T extends Entidad>(
    clave: ClaveColeccion,
    repo: Repositorio<T>,
  ): Promise<T[]> => (necesita.includes(clave) ? repo.listar() : Promise.resolve([]));
  const [
    cobrar,
    pagar,
    pagos,
    proyectos,
    categorias,
    contratos,
    cortes,
    estimaciones,
    facturas,
    historicas,
    pedidos,
    ordenes,
    movimientos,
    productos,
    almacenes,
    plazas,
    locales,
    contratosDeRenta,
  ] = await Promise.all([
    leer("cobrar", repoCuentasPorCobrar),
    leer("pagar", repoCuentasPorPagar),
    leer("pagos", repoPagos),
    leer("proyectos", repoProyectos),
    leer("categorias", repoCategorias),
    leer("contratos", repoContratosObra),
    leer("cortes", repoCortes),
    leer("estimaciones", repoEstimaciones),
    leer("facturas", repoFacturasVenta),
    leer("historicas", repoVentasHistoricas),
    leer("pedidos", repoPedidos),
    leer("ordenes", repoOrdenesCompra),
    leer("movimientos", repoMovimientosInventario),
    leer("productos", repoProductos),
    leer("almacenes", repoAlmacenes),
    leer("plazas", repoPlazas),
    leer("locales", repoLocales),
    leer("contratosDeRenta", repoContratos),
  ]);
  return {
    cobrar,
    pagar,
    pagos,
    proyectos,
    categorias,
    contratos,
    cortes,
    estimaciones,
    facturas,
    historicas,
    pedidos,
    ordenes,
    movimientos,
    productos,
    almacenes,
    plazas,
    locales,
    contratosDeRenta,
  };
}

/** El `DatosReporte` completo: las colecciones que pide, los nombres y la fecha. */
export async function cargarDatosDeReporte(
  necesita: readonly ClaveColeccion[],
  hoy: FechaISO,
): Promise<DatosReporte> {
  const [colecciones, clientes, proveedores, usuarios] = await Promise.all([
    cargarColecciones(necesita),
    repoClientes.listar(),
    repoProveedores.listar(),
    repoUsuarios.listar(),
  ]);
  return { ...colecciones, clientes, proveedores, usuarios, hoy };
}
