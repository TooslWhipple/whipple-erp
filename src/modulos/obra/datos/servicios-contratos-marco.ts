import { repoClientes } from "@/modulos/catalogos";
import { repoPedidos, type Pedido } from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  avisosDeContrato,
  consumoDeContrato,
  errorAlEditarContrato,
  errorDeContrato,
  errorParaLigar,
  estadoDeContrato,
  type AvisoDeContrato,
  type ConsumoDeContrato,
  type ContratoMarco,
  type EntradaContratoMarco,
  type EstadoDeContrato,
  type PedidoDeContrato,
} from "../dominio/contratos-marco";
import { repoContratosMarco, repoPedidosDeContrato } from "./repositorios-marco";

/*
 * Servicios de los contratos marco (sub-plan 13b del catálogo 88). El
 * contrato es global y sus pedidos pueden ser de cualquier sucursal: los
 * pedidos se leen siempre con `listarTodas` (decisión 9). La bitácora la
 * escribe cada repositorio con su `describir`.
 */

async function contratoExistente(id: string): Promise<ContratoMarco> {
  const contrato = await repoContratosMarco.obtener(id);
  if (!contrato) throw new ErrorDeNegocio("No se encontró el contrato marco.");
  return contrato;
}

/** Los pedidos, de todas las sucursales, ligados al contrato. */
function pedidosLigados(
  contratoId: string,
  vinculos: readonly PedidoDeContrato[],
  pedidos: readonly Pedido[],
): Pedido[] {
  const ids = new Set(
    vinculos.filter((v) => v.contratoId === contratoId).map((v) => v.pedidoId),
  );
  return pedidos.filter((p) => ids.has(p.id));
}

/**
 * Da de alta (con folio CM-AAAA-NNNN) o edita un contrato marco. Al editar
 * uno con pedidos ligados no cambia el cliente, ningún pedido ligado queda
 * fuera de la vigencia ni sin producto del contrato y el monto máximo no
 * baja de lo consumido.
 */
export async function guardarContratoMarco(
  entrada: EntradaContratoMarco,
  id?: string,
): Promise<ContratoMarco> {
  const error = errorDeContrato(entrada);
  if (error) throw new ErrorDeNegocio(error);
  if (!(await repoClientes.obtener(entrada.clienteId))) {
    throw new ErrorDeNegocio("El cliente del contrato no existe.");
  }
  if (id === undefined) {
    const existentes = await repoContratosMarco.listarTodas();
    return repoContratosMarco.crear({
      ...entrada,
      folio: siguienteFolio(
        "CM",
        existentes.map((c) => c.folio),
        anioDe(contextoDatos().hoy),
      ),
    });
  }
  const actual = await contratoExistente(id);
  const [vinculos, pedidos] = await Promise.all([
    repoPedidosDeContrato.listarTodas(),
    repoPedidos.listarTodas(),
  ]);
  const errorDeEdicion = errorAlEditarContrato(
    actual,
    entrada,
    pedidosLigados(id, vinculos, pedidos),
  );
  if (errorDeEdicion) throw new ErrorDeNegocio(errorDeEdicion);
  return repoContratosMarco.actualizar(id, entrada);
}

/** Liga un pedido de cualquier sucursal al contrato, si `errorParaLigar` lo deja pasar. */
export async function ligarPedido(
  contratoId: string,
  pedidoId: string,
): Promise<PedidoDeContrato> {
  const contrato = await contratoExistente(contratoId);
  const [pedidos, vinculos] = await Promise.all([
    repoPedidos.listarTodas(),
    repoPedidosDeContrato.listarTodas(),
  ]);
  const pedido = pedidos.find((p) => p.id === pedidoId);
  if (!pedido) throw new ErrorDeNegocio("No se encontró el pedido.");
  const error = errorParaLigar(contrato, pedido, vinculos);
  if (error) throw new ErrorDeNegocio(error);
  return repoPedidosDeContrato.crear({ contratoId, pedidoId });
}

/** Quita el vínculo del pedido con el contrato: deja de consumir su saldo. */
export async function desligarPedido(
  contratoId: string,
  pedidoId: string,
): Promise<void> {
  const vinculo = (await repoPedidosDeContrato.listarTodas()).find(
    (v) => v.contratoId === contratoId && v.pedidoId === pedidoId,
  );
  if (!vinculo) throw new ErrorDeNegocio("El pedido no está ligado a este contrato.");
  await repoPedidosDeContrato.eliminar(vinculo.id);
}

/** Un pedido del cliente del contrato y por qué no se puede ligar (`null`: sí se puede). */
export interface PedidoLigable {
  pedido: Pedido;
  motivo: string | null;
}

/** Los pedidos del cliente del contrato, de todas las sucursales, con su motivo para no ligarse. */
export async function pedidosLigables(contratoId: string): Promise<PedidoLigable[]> {
  const contrato = await contratoExistente(contratoId);
  const [pedidos, vinculos] = await Promise.all([
    repoPedidos.listarTodas(),
    repoPedidosDeContrato.listarTodas(),
  ]);
  return pedidos
    .filter((p) => p.clienteId === contrato.clienteId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio))
    .map((pedido) => ({ pedido, motivo: errorParaLigar(contrato, pedido, vinculos) }));
}

/** Un contrato con lo que lo consume y lo que se deriva de ello. */
export interface ContratoConConsumo {
  contrato: ContratoMarco;
  consumo: ConsumoDeContrato;
  estado: EstadoDeContrato;
  avisos: AvisoDeContrato[];
  /** Pedidos ligados, de todas las sucursales. */
  pedidos: Pedido[];
}

/** Cada contrato con su consumo, estado y avisos a `hoy`, leyendo pedidos de todas las sucursales. */
export async function contratosConConsumo(hoy: FechaISO): Promise<ContratoConConsumo[]> {
  const [contratos, vinculos, pedidos] = await Promise.all([
    repoContratosMarco.listarTodas(),
    repoPedidosDeContrato.listarTodas(),
    repoPedidos.listarTodas(),
  ]);
  return contratos.map((contrato) => {
    const ligados = pedidosLigados(contrato.id, vinculos, pedidos);
    const consumo = consumoDeContrato(contrato, ligados);
    return {
      contrato,
      consumo,
      estado: estadoDeContrato(contrato, consumo, hoy),
      avisos: avisosDeContrato(contrato, consumo, hoy),
      pedidos: ligados,
    };
  });
}
