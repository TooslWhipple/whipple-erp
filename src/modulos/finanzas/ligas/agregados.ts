import { diasEntre } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ClabeDeCliente } from "../dominio/conciliacion";
import { estadoDeLiga, type EstadoLiga, type LigaDePago } from "../dominio/liga";
import type { CuentaPorCobrar } from "../dominio/tipos";

/* Lo que la pantalla Ligas de pago y CLABE calcula (sub-plan 07, decisión 7). */

export interface FilaLiga {
  liga: LigaDePago;
  estado: EstadoLiga;
  folio: string;
  cliente: string;
  saldoDeCuenta: number;
  /** «Vence en 3 días», «Venció hace 1 día», «Pagada con el depósito dep-0007»… */
  vencimiento: string;
}

function textoDeVencimiento(
  liga: Pick<LigaDePago, "vence" | "depositoId">,
  estado: EstadoLiga,
  hoy: FechaISO,
): string {
  switch (estado) {
    case "PAGADA":
      return `Pagada con el depósito ${liga.depositoId ?? ""}`.trim();
    case "CANCELADA":
      return "Cancelada";
    case "SIN_SALDO":
      return "La cuenta ya no tiene saldo";
    case "VENCIDA":
      return `Venció hace ${formatCantidad(diasEntre(liga.vence, hoy), "día", "días")}`;
    case "ACTIVA": {
      const faltan = diasEntre(hoy, liga.vence);
      return faltan === 0
        ? "Vence hoy"
        : `Vence en ${formatCantidad(faltan, "día", "días")}`;
    }
  }
}

/** Las ligas con su estado de hoy, de la más reciente a la más antigua. */
export function filasDeLigas(
  ligas: readonly LigaDePago[],
  cuentas: readonly Pick<CuentaPorCobrar, "id" | "folio" | "saldo">[],
  nombreCliente: ReadonlyMap<string, string>,
  hoy: FechaISO,
): FilaLiga[] {
  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  return [...ligas]
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))
    .map((liga) => {
      const cuenta = porId.get(liga.cuentaId);
      const saldoDeCuenta = cuenta?.saldo ?? 0;
      const estado = estadoDeLiga(liga, hoy, saldoDeCuenta);
      return {
        liga,
        estado,
        folio: cuenta?.folio ?? liga.cuentaId,
        cliente: nombreCliente.get(liga.clienteId) ?? "Cliente sin registro",
        saldoDeCuenta,
        vencimiento: textoDeVencimiento(liga, estado, hoy),
      };
    });
}

export interface ClabesDeCliente {
  clienteId: string;
  cliente: string;
  /** Una por cuenta bancaria, en el orden del nombre del banco. */
  porBanco: { cuentaBancariaId: string; banco: string; clabe: string }[];
}

/** La CLABE de cada cliente, agrupada por banco; los clientes en orden alfabético. */
export function clabesPorCliente(
  clabes: readonly Pick<ClabeDeCliente, "clienteId" | "cuentaBancariaId" | "clabe">[],
  nombreCliente: ReadonlyMap<string, string>,
  nombreBanco: ReadonlyMap<string, string>,
): ClabesDeCliente[] {
  const grupos = new Map<string, ClabesDeCliente>();
  for (const clabe of clabes) {
    const grupo = grupos.get(clabe.clienteId) ?? {
      clienteId: clabe.clienteId,
      cliente: nombreCliente.get(clabe.clienteId) ?? "Cliente sin registro",
      porBanco: [],
    };
    grupo.porBanco.push({
      cuentaBancariaId: clabe.cuentaBancariaId,
      banco: nombreBanco.get(clabe.cuentaBancariaId) ?? clabe.cuentaBancariaId,
      clabe: clabe.clabe,
    });
    grupos.set(clabe.clienteId, grupo);
  }
  return [...grupos.values()]
    .map((grupo) => ({
      ...grupo,
      porBanco: [...grupo.porBanco].sort((a, b) => a.banco.localeCompare(b.banco, "es")),
    }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, "es"));
}

/**
 * Pie del teléfono del cliente: quién paga y el vencimiento de la LIGA, con
 * el mismo texto que la columna Vencimiento de la tabla. El vencimiento de la
 * cuenta por cobrar no aplica aquí: la liga vence a los 7 días (decisión 7).
 */
export function pieDeLiga(fila: Pick<FilaLiga, "cliente" | "vencimiento">): string {
  return `${fila.cliente} · ${fila.vencimiento}`;
}
