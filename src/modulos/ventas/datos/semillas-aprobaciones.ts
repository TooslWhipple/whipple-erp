import { semillaClientes } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { tipoDeVentaDeCliente, type SolicitudDeDescuento } from "../dominio/descuentos";
import { DESCUENTOS_DEMO, foliosDeDescuentoDemo, momentoDe } from "./demo";
import { semillaPedidos } from "./semillas";

/*
 * Semilla de las solicitudes de descuento (sub-plan 13 del catálogo 88): las
 * cuatro de `demo.ts` sobre sus pedidos abiertos, con el tipo de venta del
 * cliente del pedido. Su autorización la siembra el núcleo con
 * `autorizacionesDemo`; la invalidada lleva aquí su fecha y su motivo.
 */
export function semillaSolicitudesDeDescuento(hoy: FechaISO): SolicitudDeDescuento[] {
  const pedidos = new Map(semillaPedidos(hoy).map((p) => [p.id, p]));
  const clientes = new Map(semillaClientes(hoy).map((c) => [c.id, c]));
  const folios = foliosDeDescuentoDemo(hoy);
  return DESCUENTOS_DEMO.flatMap((descuento, i): SolicitudDeDescuento[] => {
    const pedido = pedidos.get(descuento.pedidoId);
    const cliente = pedido ? clientes.get(pedido.clienteId) : undefined;
    if (!pedido || !cliente) return [];
    const creadoEn = momentoDe(sumarDias(hoy, -descuento.desfaseDias), "11:00");
    const { autorizacion } = descuento;
    return [
      {
        id: descuento.id,
        folio: folios[i],
        pedidoId: pedido.id,
        clienteId: cliente.id,
        tipoDeVenta: tipoDeVentaDeCliente(cliente),
        partidas: descuento.partidas.map((p) => ({ ...p })),
        motivo: descuento.motivo,
        ...(descuento.nota ? { nota: descuento.nota } : {}),
        monto: descuento.monto,
        ...(autorizacion.estado === "CANCELADA"
          ? {
              // Después de las 09:00 de hoy, cuando el núcleo siembra su autorización.
              invalidadaEn: momentoDe(hoy, "09:45"),
              motivoDeInvalidacion: autorizacion.motivoDeInvalidacion,
            }
          : {}),
        sucursalId: descuento.sucursalId,
        creadoEn,
        actualizadoEn: creadoEn,
      },
    ];
  });
}
