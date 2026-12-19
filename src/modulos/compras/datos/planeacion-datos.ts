import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import {
  coberturaPorSucursal,
  repoAlmacenes,
  repoMovimientosInventario,
  repoReposiciones,
  solicitarReposicion,
  type Almacen,
  type SolicitudDeReposicion,
} from "@/modulos/inventario";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  partidasDeOrdenSugerida,
  planeacionDeProveedores,
  solicitudesAbiertas,
  type Planeacion,
} from "../dominio/mrp";
import { enTransitoPorProducto } from "../dominio/transito";
import { repoOrdenesCompra } from "./repositorios";
import { repoSeguimientosDePedido } from "./repositorios-abasto";

/*
 * Datos de la Planeación MRP (decisiones 14 y 15 del sub-plan 10b): la
 * cobertura de inventario de la sucursal activa, con el tránsito de compras,
 * contra el tiempo de entrega de cada proveedor. La orden sugerida termina en
 * la solicitud de reposición del 10, con su autorización: nada se ordena aquí.
 */

const MENSAJE_SIN_SUCURSAL = "Elige una sucursal para ver su planeación.";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

/** La planeación de la sucursal activa; con «Todas» se rechaza. */
export async function cargarPlaneacion(hoy: FechaISO): Promise<Planeacion> {
  const sucursalId = sucursalActiva();
  const [movimientos, productos, ordenes, seguimientos] = await Promise.all([
    repoMovimientosInventario.listar(),
    repoProductos.listarTodas(),
    repoOrdenesCompra.listar(),
    repoSeguimientosDePedido.listar(),
  ]);
  const filas = coberturaPorSucursal(
    movimientos,
    productos,
    hoy,
    enTransitoPorProducto(ordenes),
  ).filter((fila) => fila.sucursalId === sucursalId);
  return planeacionDeProveedores(filas, ordenes, seguimientos, hoy);
}

/** El almacén general de la sucursal: el primero activo sin proyecto. */
function almacenGeneralDe(almacenes: readonly Almacen[]): Almacen | undefined {
  return almacenes.find((a) => a.activo && !a.proyectoId);
}

/**
 * «Solicitar autorización» de la orden sugerida de un proveedor (decisión
 * 15): sus productos críticos y en riesgo, al almacén general de la sucursal,
 * con la solicitud de reposición del 10. Se rechaza si ya hay una solicitud
 * abierta con alguno de esos productos en ese almacén.
 */
export async function solicitarOrdenSugerida(
  proveedorId: string,
): Promise<SolicitudDeReposicion> {
  sucursalActiva();
  const { hoy } = contextoDatos();
  const [planeacion, productos, proveedor, almacenes] = await Promise.all([
    cargarPlaneacion(hoy),
    repoProductos.listarTodas(),
    repoProveedores.obtener(proveedorId),
    repoAlmacenes.listar(),
  ]);
  const nombre = proveedor?.nombre ?? proveedorId;
  const tarjeta = planeacion.tarjetas.find((t) => t.proveedorId === proveedorId);
  const partidas = tarjeta
    ? partidasDeOrdenSugerida(tarjeta, new Map(productos.map((p) => [p.id, p.costo])))
    : [];
  if (partidas.length === 0) {
    throw new ErrorDeNegocio(
      `${nombre} no tiene productos críticos ni en riesgo: no hay nada que sugerir.`,
    );
  }
  const almacen = almacenGeneralDe(almacenes);
  if (!almacen) {
    throw new ErrorDeNegocio("La sucursal no tiene un almacén general activo.");
  }
  const productosSugeridos = new Set(partidas.map((p) => p.productoId));
  const abiertas = solicitudesAbiertas(
    await repoReposiciones.listar(),
    await repoAutorizaciones.listarTodas(),
  ).filter(
    ({ solicitud }) =>
      solicitud.almacenId === almacen.id &&
      solicitud.partidas.some((p) => productosSugeridos.has(p.productoId)),
  );
  if (abiertas.length > 0) {
    throw new ErrorDeNegocio(
      `Ya hay una solicitud abierta con alguno de estos productos (${abiertas.map((a) => a.solicitud.folio).join(", ")}): resuélvela en Inventario visual.`,
    );
  }
  return solicitarReposicion({
    almacenId: almacen.id,
    partidas,
    motivo: `Planeación MRP: orden sugerida a ${nombre} por ${partidas.length} ${partidas.length === 1 ? "producto crítico o en riesgo" : "productos críticos o en riesgo"}.`,
  });
}
