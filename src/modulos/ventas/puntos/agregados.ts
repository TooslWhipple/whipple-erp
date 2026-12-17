import type { Cliente } from "@/modulos/catalogos";
import { sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import { tipoDeVentaDeCliente, type TipoDeVenta } from "../dominio/descuentos";
import {
  saldoVigente,
  valorDeCanje,
  type MovimientoDePuntos,
  type ReglaDePuntos,
} from "../dominio/puntos";

/*
 * Agregados de la pantalla del programa de puntos (sub-plan 13 del catálogo
 * 88): una fila por cliente con movimientos, con su saldo vigente y lo que
 * vale con la regla de su tipo de venta.
 */

export interface FilaDeCliente {
  clienteId: string;
  nombre: string;
  tipoDeVenta: TipoDeVenta;
  saldo: number;
  valorEnPesos: number;
  ultimoMovimiento: FechaISO;
}

export function filasDeClientes(
  movimientos: readonly MovimientoDePuntos[],
  clientes: readonly Pick<Cliente, "id" | "nombre" | "diasCredito">[],
  reglas: readonly ReglaDePuntos[],
  hoy: FechaISO,
): FilaDeCliente[] {
  const clienteDe = new Map(clientes.map((c) => [c.id, c]));
  const ultimo = new Map<string, FechaISO>();
  for (const m of movimientos) {
    const previo = ultimo.get(m.clienteId);
    if (previo === undefined || m.fecha > previo) ultimo.set(m.clienteId, m.fecha);
  }
  return [...ultimo].flatMap(([clienteId, ultimoMovimiento]): FilaDeCliente[] => {
    const cliente = clienteDe.get(clienteId);
    if (!cliente) return [];
    const tipoDeVenta = tipoDeVentaDeCliente(cliente);
    const saldo = saldoVigente(movimientos, clienteId, hoy);
    const regla = reglas.find((r) => r.tipoDeVenta === tipoDeVenta);
    return [
      {
        clienteId,
        nombre: cliente.nombre,
        tipoDeVenta,
        saldo,
        valorEnPesos: regla ? valorDeCanje(saldo, regla) : 0,
        ultimoMovimiento,
      },
    ];
  });
}

/** Los dos indicadores: puntos vigentes en total y cuántos clientes tienen saldo. */
export function totalesDePuntos(filas: readonly FilaDeCliente[]): {
  puntos: number;
  valorEnPesos: number;
  clientesConSaldo: number;
} {
  return {
    puntos: filas.reduce((t, f) => t + f.saldo, 0),
    valorEnPesos: sumar(filas.map((f) => f.valorEnPesos)),
    clientesConSaldo: filas.filter((f) => f.saldo > 0).length,
  };
}
