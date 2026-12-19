import {
  etapaEfectiva,
  registrarAvisoDePedido,
  repoOrdenesCompra,
  repoSeguimientosDePedido,
  seguimientoDe,
  type AvisoDePedido,
  type SeguimientoDePedido,
} from "@/modulos/compras";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { etapasQuePuedeAvisar } from "../dominio/pedidos";

/*
 * Lo único que escribe el portal de proveedores (decisión 9 del sub-plan
 * 10c): el aviso de etapa y fecha estimada de un pedido suyo, con la fuente
 * `PORTAL_PROVEEDOR` y el servicio del 10b. Nunca cambia la fecha
 * comprometida. No consulta permisos: los aplica la pantalla.
 */

/** Lo que captura el proveedor: la fuente la pone el portal. */
export type AvisoDelPortal = Omit<AvisoDePedido, "fuente">;

/**
 * Registra el aviso del proveedor sobre su pedido. Rechaza la orden de otro
 * proveedor, una etapa que no sea posterior a la actual (o `ENTREGADO`) y una
 * fecha estimada anterior a la fecha de la orden; el rechazo de una orden
 * cancelada o recibida lo da `registrarAvisoDePedido`. Escribe con la
 * sucursal de la orden, porque el usuario del proveedor opera en otra.
 */
export async function avisarEtapaDePedido(
  proveedorId: string,
  ordenId: string,
  aviso: AvisoDelPortal,
): Promise<SeguimientoDePedido> {
  const orden = (await repoOrdenesCompra.listarTodas()).find((o) => o.id === ordenId);
  if (!orden || orden.proveedorId !== proveedorId) {
    throw new ErrorDeNegocio("No se encontró el pedido entre los tuyos.");
  }
  if (aviso.etapa !== undefined) {
    const actual = etapaEfectiva(
      seguimientoDe(orden, await repoSeguimientosDePedido.listarTodas()),
      orden,
    );
    if (!etapasQuePuedeAvisar(actual).includes(aviso.etapa)) {
      throw new ErrorDeNegocio(
        "Solo puedes avisar una etapa posterior a la actual; la entrega la confirma el almacén al recibir.",
      );
    }
  }
  if (aviso.eta !== undefined && aviso.eta < orden.fecha) {
    throw new ErrorDeNegocio(
      "La fecha estimada de llegada no puede ser anterior a la fecha del pedido.",
    );
  }
  return conContextoDatos({ sucursalActivaId: orden.sucursalId }, () =>
    registrarAvisoDePedido(orden.id, { ...aviso, fuente: "PORTAL_PROVEEDOR" }),
  );
}
