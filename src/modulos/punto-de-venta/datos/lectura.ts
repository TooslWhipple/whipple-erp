import { repoProductos, type Producto } from "@/modulos/catalogos";
import { enTransitoPorProducto, repoOrdenesCompra } from "@/modulos/compras";
import {
  claveDeTransito,
  coberturaPorSucursal,
  existenciaDe,
  repoAlmacenes,
  repoMovimientosInventario,
} from "@/modulos/inventario";
import { repoPromociones, type Promocion } from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  combinarTransito,
  enTransitoDeTraspasos,
  sugerenciasDeBalanceo,
  type SugerenciaDeBalanceo,
} from "../dominio/balanceo";

import type { ExistenciaDeSucursal } from "../dominio/busqueda";
import type { PesoDeProducto } from "../dominio/tipos";
import { almacenDeMostrador, promocionDeProducto } from "../dominio/venta";
import { repoPesos, repoTraspasos } from "./repositorios";

/*
 * Lecturas del punto de venta (sub-plan 14): el catálogo del mostrador con su
 * existencia, la existencia de cada tienda y las sugerencias de balanceo. Sin
 * escrituras.
 */

export interface ArticuloDeMostrador {
  producto: Producto;
  /** En el almacén de mostrador de la sucursal activa. */
  existencia: number;
  peso?: PesoDeProducto;
  /** La que gana hoy en una venta de contado, si `promociones` está prendida. */
  promocion?: Promocion;
}

/**
 * Inventariables activos con su existencia en el almacén de mostrador de la
 * sucursal activa, su peso y su promoción de contado vigente.
 */
export async function catalogoDeMostrador(): Promise<ArticuloDeMostrador[]> {
  const { sucursalActivaId, hoy } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio("Selecciona una sucursal para vender.");
  }
  const [productos, almacenes, movimientos, pesos, conPromociones] = await Promise.all([
    repoProductos.listarTodas(),
    repoAlmacenes.listar(),
    repoMovimientosInventario.listarTodas(),
    repoPesos.listarTodas(),
    solucionPrendida("promociones"),
  ]);
  const promociones = conPromociones ? await repoPromociones.listarTodas() : [];
  const almacen = almacenDeMostrador(almacenes, sucursalActivaId);
  const pesoPorProducto = new Map(pesos.map((peso) => [peso.productoId, peso]));
  return productos
    .filter((producto) => producto.inventariable && producto.activo)
    .map((producto) => {
      const peso = pesoPorProducto.get(producto.id);
      const promocion = promocionDeProducto(producto, promociones, {
        fecha: hoy,
        sucursalId: sucursalActivaId,
        tipoDeVenta: "CONTADO",
      });
      return {
        producto,
        existencia: almacen
          ? existenciaDe(movimientos, producto.id, almacen.id).cantidad
          : 0,
        ...(peso ? { peso } : {}),
        ...(promocion ? { promocion } : {}),
      };
    });
}

/** La existencia del producto en el almacén de mostrador de cada sucursal (todas, sin filtro). */
export async function existenciasPorSucursal(
  productoId: string,
): Promise<ExistenciaDeSucursal[]> {
  const [sucursales, almacenes, movimientos] = await Promise.all([
    repoSucursales.listarTodas(),
    repoAlmacenes.listarTodas(),
    repoMovimientosInventario.listarTodas(),
  ]);
  return sucursales.flatMap((sucursal) => {
    const almacen = almacenDeMostrador(almacenes, sucursal.id);
    return almacen
      ? [
          {
            sucursalId: sucursal.id,
            productoId,
            cantidad: existenciaDe(movimientos, productoId, almacen.id).cantidad,
          },
        ]
      : [];
  });
}

/**
 * Las sugerencias de balanceo de hoy en toda la empresa: cobertura por
 * sucursal con el tránsito de compras y de traspasos, topadas con la
 * existencia del almacén de mostrador de cada sucursal.
 */
export async function sugerenciasActuales(
  hoy: FechaISO,
): Promise<SugerenciaDeBalanceo[]> {
  const [movimientos, productos, ordenes, traspasos, sucursales, almacenes] =
    await Promise.all([
      repoMovimientosInventario.listarTodas(),
      repoProductos.listarTodas(),
      repoOrdenesCompra.listarTodas(),
      repoTraspasos.listarTodas(),
      repoSucursales.listarTodas(),
      repoAlmacenes.listarTodas(),
    ]);
  const transito = combinarTransito(
    enTransitoPorProducto(ordenes),
    enTransitoDeTraspasos(traspasos),
  );
  const cobertura = coberturaPorSucursal(movimientos, productos, hoy, transito);
  const existenciaDeMostrador = new Map<string, number>();
  for (const sucursal of sucursales) {
    const almacen = almacenDeMostrador(almacenes, sucursal.id);
    if (!almacen) continue;
    for (const fila of cobertura.filter((f) => f.sucursalId === sucursal.id)) {
      existenciaDeMostrador.set(
        claveDeTransito(sucursal.id, fila.productoId),
        existenciaDe(movimientos, fila.productoId, almacen.id).cantidad,
      );
    }
  }
  return sugerenciasDeBalanceo(cobertura, existenciaDeMostrador);
}
