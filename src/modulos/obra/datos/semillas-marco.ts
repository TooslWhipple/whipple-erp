import { semillaClientes } from "@/modulos/catalogos";
import { semillaPedidos, type Pedido } from "@/modulos/ventas";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO } from "@/nucleo/tipos";

import {
  consumoDeContrato,
  type ContratoMarco,
  type PartidaDeContrato,
  type PedidoDeContrato,
} from "../dominio/contratos-marco";
import { idDe } from "./semillas";

/*
 * Semillas de los contratos marco (sub-plan 13b del catálogo 88, decisión
 * 12): cuatro contratos, uno por caso, sobre clientes distintos con pedidos
 * abiertos sembrados que traen producto. Las partidas y su precio pactado
 * salen de esos pedidos y el monto máximo se calcula con el consumo, que no
 * se escribe. Funciones puras: no importan los repositorios.
 */

interface CasoDeContrato {
  titulo: string;
  notas?: string;
  /** Días desde hoy al inicio y al fin de la vigencia. */
  inicio: number;
  fin: number;
  /** Fracción del monto máximo que consumen sus pedidos. */
  consumida: number;
}

/** Vigente, por vencer (fin en 12 días), por agotarse (saldo de 12%) y vencido hace 20 días. */
const CASOS: readonly CasoDeContrato[] = [
  {
    titulo: "Suministro anual de materiales de construcción",
    inicio: -90,
    fin: 150,
    consumida: 0.35,
  },
  {
    titulo: "Abasto de materiales para mantenimiento de planta",
    notas: "Renovación por negociar con compras del cliente.",
    inicio: -120,
    fin: 12,
    consumida: 0.5,
  },
  {
    titulo: "Contrato marco de acero y cementos",
    inicio: -75,
    fin: 200,
    consumida: 0.88,
  },
  {
    titulo: "Suministro para la obra del ciclo anterior",
    inicio: -200,
    fin: -20,
    consumida: 0.6,
  },
];

const MOMENTO_DE_ALTA = "09:00:00-06:00";

function traeProducto(pedido: Pedido): boolean {
  return pedido.partidas.some((p) => p.productoId !== undefined);
}

/** Una partida por producto, con el precio y la descripción del primer pedido que lo trae. */
function partidasDe(pedidos: readonly Pedido[]): PartidaDeContrato[] {
  const partidas = new Map<string, PartidaDeContrato>();
  for (const pedido of pedidos) {
    for (const partida of pedido.partidas) {
      if (partida.productoId === undefined || partidas.has(partida.productoId)) continue;
      partidas.set(partida.productoId, {
        productoId: partida.productoId,
        descripcion: partida.descripcion,
        unidad: partida.unidad,
        precioPactado: partida.precioUnitario,
      });
    }
  }
  return [...partidas.values()];
}

/** Los contratos y sus vínculos, armados juntos para que no se contradigan. */
function siembraDeContratos(hoy: FechaISO): {
  contratos: ContratoMarco[];
  vinculos: PedidoDeContrato[];
} {
  const activos = new Set(
    semillaClientes(hoy)
      .filter((c) => c.activo)
      .map((c) => c.id),
  );
  const candidatos = semillaPedidos(hoy).filter(
    (p) => p.estado === "ABIERTO" && traeProducto(p) && activos.has(p.clienteId),
  );
  const usados = new Set<string>();
  const contratos: ContratoMarco[] = [];
  const vinculos: PedidoDeContrato[] = [];

  for (const caso of CASOS) {
    const vigenciaInicio = sumarDias(hoy, caso.inicio);
    const vigenciaFin = sumarDias(hoy, caso.fin);
    const porCliente = new Map<string, Pedido[]>();
    for (const pedido of candidatos) {
      if (usados.has(pedido.clienteId)) continue;
      if (pedido.fecha < vigenciaInicio || pedido.fecha > vigenciaFin) continue;
      porCliente.set(pedido.clienteId, [
        ...(porCliente.get(pedido.clienteId) ?? []),
        pedido,
      ]);
    }
    // Primero el cliente con más pedidos que caben en la vigencia; en empate, el de menor id.
    const elegido = [...porCliente.entries()].sort(
      ([idA, a], [idB, b]) => b.length - a.length || idA.localeCompare(idB),
    )[0];
    if (!elegido) continue;
    const [clienteId, pedidos] = elegido;
    usados.add(clienteId);

    const partidas = partidasDe(pedidos);
    const { consumido } = consumoDeContrato({ montoMaximo: 0, partidas }, pedidos);
    const indice = contratos.length;
    const creadoEn = `${vigenciaInicio}T${MOMENTO_DE_ALTA}`;
    const contrato: ContratoMarco = {
      id: idDe("cm", indice),
      creadoEn,
      actualizadoEn: creadoEn,
      folio: siguienteFolio(
        "CM",
        contratos.map((c) => c.folio),
        anioDe(vigenciaInicio),
      ),
      clienteId,
      titulo: caso.titulo,
      vigenciaInicio,
      vigenciaFin,
      montoMaximo: Math.round(consumido / caso.consumida),
      partidas,
      ...(caso.notas ? { notas: caso.notas } : {}),
    };
    contratos.push(contrato);
    for (const pedido of pedidos) {
      const ligadoEn = `${pedido.fecha}T${MOMENTO_DE_ALTA}`;
      vinculos.push({
        id: idDe("pdc", vinculos.length),
        creadoEn: ligadoEn,
        actualizadoEn: ligadoEn,
        contratoId: contrato.id,
        pedidoId: pedido.id,
      });
    }
  }
  return { contratos, vinculos };
}

export function semillaContratosMarco(hoy: FechaISO): ContratoMarco[] {
  return siembraDeContratos(hoy).contratos;
}

export function semillaPedidosDeContrato(hoy: FechaISO): PedidoDeContrato[] {
  return siembraDeContratos(hoy).vinculos;
}
