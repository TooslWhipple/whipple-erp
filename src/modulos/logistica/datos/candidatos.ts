import { repoClientes } from "@/modulos/catalogos";
import { agendaDelDia, repoPedidos, type Pedido } from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";

import {
  MAXIMO_DE_VISITAS,
  pedidosPorRepartir,
  proponerVisitas,
  type CandidatoDeVisita,
} from "../dominio/candidatos";
import { repoRutas } from "./repositorios";

/** Motivo de las visitas que no salen de la agenda. */
export const MOTIVO_DE_SEGUIMIENTO = "Visita de seguimiento";

/**
 * Pedidos de la sucursal activa que se pueden repartir hoy: lee todas las
 * rutas, también las canceladas, para no volver a ofrecer un pedido entregado.
 */
export async function pedidosPorRepartirAhora(): Promise<Pedido[]> {
  const [pedidos, rutas] = await Promise.all([repoPedidos.listar(), repoRutas.listar()]);
  return pedidosPorRepartir(pedidos, rutas, contextoDatos().hoy);
}

/**
 * Clientes por visitar de un vendedor: primero los de su agenda del día (con
 * su prioridad) y después el resto de sus clientes activos, sin repetir y
 * hasta el máximo de visitas.
 */
export async function visitasSugeridas(vendedorId: string): Promise<CandidatoDeVisita[]> {
  const [clientes, agenda] = await Promise.all([
    repoClientes.listar(),
    agendaDelDia({ usuarioId: vendedorId, verEquipo: false, verIdentidad: false }),
  ]);
  const suyos = clientes
    .filter((c) => c.activo && c.vendedorId === vendedorId)
    .sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set(suyos.map((c) => c.id));
  const deAgenda: CandidatoDeVisita[] = agenda.actividades.flatMap((a) =>
    a.clienteId && ids.has(a.clienteId)
      ? [{ clienteId: a.clienteId, motivo: a.titulo, prioridad: a.prioridad }]
      : [],
  );
  const deSeguimiento: CandidatoDeVisita[] = suyos.map((c) => ({
    clienteId: c.id,
    motivo: MOTIVO_DE_SEGUIMIENTO,
    prioridad: "BAJA",
  }));
  return proponerVisitas([...deAgenda, ...deSeguimiento], MAXIMO_DE_VISITAS);
}
