import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import {
  repoOrdenesCompra,
  repoSeguimientosDePedido,
  scorecardsDeProveedores,
  seguimientoDe,
  type DatosDeSeguimiento,
  type OrdenCompra,
} from "@/modulos/compras";
import {
  repoCuentasPorPagar,
  repoDocumentosDeProveedor,
  repoPagos,
} from "@/modulos/finanzas";
import { PESTANAS_DANO, repoDanos, type PestanaDano } from "@/modulos/inventario";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { catalogoDeProveedor } from "../dominio/catalogo";
import { filasDeDanos, resumenDeDanos } from "../dominio/danos";
import { estadoDeCuentaDeProveedor } from "../dominio/estado-de-cuenta";
import {
  cobrosDeProveedor,
  facturacionPorPedido,
  facturasDeProveedor,
} from "../dominio/facturas";
import {
  cobrosProximos,
  entregasProgramadas,
  resumenDelInicio,
  scorecardPropio,
} from "../dominio/inicio";
import { detalleDePedido, pedidosDeProveedor } from "../dominio/pedidos";
import type {
  DatosDelPortal,
  DetalleDePedido,
  FilaDeDano,
  OpcionesDelPortal,
} from "../dominio/tipos";

/*
 * Lectura del portal de proveedores (decisión 4 del sub-plan 10c): todo con
 * `listarTodas`, porque las órdenes del proveedor pueden vivir en otra
 * sucursal que la de su usuario, y recortado al proveedor antes de llegar a
 * las pantallas. Una solución apagada ni se lee: sus campos quedan sin valor.
 */

/** El seguimiento del 10b de una orden no cancelada; sin la solución, ninguno. */
function seguimientoDeOrden(
  orden: OrdenCompra,
  seguimientos: readonly DatosDeSeguimiento[] | undefined,
): DatosDeSeguimiento | undefined {
  return seguimientos && !orden.cancelada
    ? seguimientoDe(orden, seguimientos)
    : undefined;
}

export async function leerDatosDelPortal(
  proveedorId: string,
  hoy: FechaISO,
  opciones: OpcionesDelPortal,
): Promise<DatosDelPortal> {
  const [proveedor, todasLasOrdenes, cuentasTodas, pagos, productos] = await Promise.all([
    repoProveedores.obtener(proveedorId),
    repoOrdenesCompra.listarTodas(),
    repoCuentasPorPagar.listarTodas(),
    repoPagos.listarTodas(),
    repoProductos.listarTodas(),
  ]);
  if (!proveedor) {
    throw new ErrorDeNegocio("Tu proveedor ya no está en el catálogo de la empresa.");
  }
  const [seguimientos, danos, documentos, scorecards] = await Promise.all([
    opciones.pedidosYBackorder ? repoSeguimientosDePedido.listarTodas() : undefined,
    opciones.mercanciaDanada ? repoDanos.listarTodas() : undefined,
    opciones.discrepanciasDeFacturas
      ? repoDocumentosDeProveedor.listarTodas()
      : undefined,
    opciones.scorecardDeProveedores ? scorecardsDeProveedores(hoy) : undefined,
  ]);

  const ordenes = pedidosDeProveedor(todasLasOrdenes, proveedorId);
  const cuentas = cuentasTodas.filter((c) => c.proveedorId === proveedorId);
  const pedidos = ordenes.flatMap((orden): DetalleDePedido[] => {
    const detalle = detalleDePedido(
      orden,
      proveedorId,
      cuentas,
      seguimientoDeOrden(orden, seguimientos),
      hoy,
    );
    return detalle ? [detalle] : [];
  });
  const facturas = facturasDeProveedor(cuentas, ordenes, proveedorId, hoy);
  const cobros = cobrosDeProveedor(pagos, cuentas, proveedorId);
  const scorecard = scorecards ? scorecardPropio(scorecards, proveedorId) : undefined;

  return {
    proveedor: { id: proveedor.id, nombre: proveedor.nombre },
    pedidos,
    catalogo: catalogoDeProveedor(ordenes, productos, proveedorId),
    facturas,
    cobros,
    ...(documentos
      ? { facturacion: facturacionPorPedido(ordenes, documentos, proveedorId) }
      : {}),
    ...(danos
      ? {
          danos: Object.fromEntries(
            PESTANAS_DANO.map((pestana) => [
              pestana,
              filasDeDanos(danos, productos, proveedorId, pestana),
            ]),
          ) as Record<PestanaDano, FilaDeDano[]>,
          resumenDeDanos: resumenDeDanos(danos, proveedorId),
        }
      : {}),
    estadoDeCuenta: estadoDeCuentaDeProveedor(facturas, cobros, danos, proveedorId),
    inicio: resumenDelInicio(ordenes, facturas, danos, proveedorId),
    entregas: entregasProgramadas(pedidos, hoy),
    cobrosProximos: cobrosProximos(facturas),
    ...(scorecard ? { scorecard } : {}),
  };
}
