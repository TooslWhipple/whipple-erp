import { repoProductos } from "@/modulos/catalogos";
import { crearOrden, repoOrdenesCompra, type OrdenCompra } from "@/modulos/compras";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { sumarDias } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoReposiciones } from "../datos/repositorios";
import { ligarOrdenDeReposicion } from "../datos/servicios-abasto";
import { errorParaOrdenar } from "../dominio/reposicion";

/*
 * Orden de compra desde una solicitud de reposición autorizada (decisión 12).
 * Vive fuera del índice de inventario porque importa compras, que ya importa
 * inventario (C7): la carga la pantalla de Inventario visual.
 */

/** Días entre la orden y la entrega que se propone al proveedor. */
const DIAS_DE_ENTREGA = 14;

/**
 * Crea la orden de compra de una solicitud autorizada y sin orden, con sus
 * partidas al costo de la solicitud, en su almacén y con entrega a 14 días, y
 * la liga a la solicitud. Si el ligado falla, borra la orden (como `generarOrden`).
 */
export async function ordenarReposicion(
  solicitudId: string,
  proveedorId: string,
): Promise<OrdenCompra> {
  const solicitud = await repoReposiciones.obtener(solicitudId);
  if (!solicitud) {
    throw new ErrorDeNegocio(
      "No se encontró la solicitud de reposición. Puede que sea de otra sucursal.",
    );
  }
  const error = errorParaOrdenar(solicitud, await repoAutorizaciones.listarTodas());
  if (error) throw new ErrorDeNegocio(error);
  const productos = new Map((await repoProductos.listarTodas()).map((p) => [p.id, p]));
  const orden = await crearOrden({
    proveedorId,
    almacenId: solicitud.almacenId,
    fechaEntrega: sumarDias(contextoDatos().hoy, DIAS_DE_ENTREGA),
    notas: `Orden sugerida ${solicitud.folio}, autorizada en la bandeja.`,
    partidas: solicitud.partidas.map((partida) => {
      const producto = productos.get(partida.productoId);
      if (!producto)
        throw new ErrorDeNegocio(
          "Un producto de la solicitud ya no está en el catálogo.",
        );
      return {
        productoId: producto.id,
        descripcion: producto.descripcion,
        unidad: producto.unidad,
        cantidad: partida.cantidad,
        costoUnitario: partida.costoUnitario,
      };
    }),
  });
  try {
    await ligarOrdenDeReposicion(solicitud.id, orden.id);
  } catch (errorAlLigar) {
    await repoOrdenesCompra.eliminar(orden.id);
    throw errorAlLigar;
  }
  return orden;
}
