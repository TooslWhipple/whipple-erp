"use client";

import { useMemo } from "react";

import {
  repoCategorias,
  repoClientes,
  repoProductos,
  repoProveedores,
} from "@/modulos/catalogos";
import { repoOrdenesCompra } from "@/modulos/compras";
import { repoCuentasPorCobrar, repoCuentasPorPagar, repoPagos } from "@/modulos/finanzas";
import { repoAlmacenes, repoMovimientosInventario } from "@/modulos/inventario";
import { repoContratosObra, repoCortes, repoEstimaciones } from "@/modulos/obra";
import { repoProyectos } from "@/modulos/proyectos";
import { repoFacturasVenta, repoPedidos, repoVentasHistoricas } from "@/modulos/ventas";
import { useConsulta, useLista } from "@/nucleo/datos/hooks";
import type { Repositorio } from "@/nucleo/datos/repositorio";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import type {
  ClaveColeccion,
  ColeccionesReporte,
  DatosReporte,
  DefinicionReporte,
} from "./tipos";

/** Lee las colecciones que pide el reporte; las demás van vacías. */
async function cargarColecciones(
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
  };
}

/**
 * Datos de un reporte: los nombres (clientes, proveedores, usuarios) con
 * `useLista` y las colecciones que declara con una sola `useConsulta`, cuya
 * clave lleva el reporte y la sucursal activa.
 */
export function useDatosReporte(
  reporte: DefinicionReporte,
  sucursalActivaId: string | null,
  hoy: FechaISO,
): { datos: DatosReporte | undefined; cargando: boolean; error: Error | null } {
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const usuarios = useLista(repoUsuarios);
  const colecciones = useConsulta(["reporte", reporte.id, sucursalActivaId], () =>
    cargarColecciones(reporte.necesita),
  );
  const consultas = [clientes, proveedores, usuarios, colecciones];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const listo = !cargando && error === null;
  const datos = useMemo(
    (): DatosReporte | undefined =>
      listo && colecciones.datos !== undefined
        ? {
            ...colecciones.datos,
            clientes: clientes.datos,
            proveedores: proveedores.datos,
            usuarios: usuarios.datos,
            hoy,
          }
        : undefined,
    [listo, colecciones.datos, clientes.datos, proveedores.datos, usuarios.datos, hoy],
  );
  return { datos, cargando, error };
}
