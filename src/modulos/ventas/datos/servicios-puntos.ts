import { ID_CLIENTE_PUBLICO_EN_GENERAL, repoClientes } from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { sumar } from "@/nucleo/dinero";
import { anioDe } from "@/nucleo/fechas";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { subtotalNeto } from "../dominio/documentos";
import { tipoDeVentaDeCliente, type TipoDeVenta } from "../dominio/descuentos";
import {
  claveDePuntosDeFactura,
  errorDeCanje,
  errorDeReglaDePuntos,
  movimientosDeCaducidad,
  puntosGanados,
  repartirCanje,
  saldoVigente,
  valorDeCanje,
  type MovimientoDePuntos,
  type ReglaDePuntos,
} from "../dominio/puntos";
import type { FacturaVenta } from "../dominio/tipos";
import {
  repoMovimientosDePuntos,
  repoReglasDePuntos,
} from "./repositorios-promociones-y-puntos";

/*
 * Servicios del programa de puntos (sub-plan 13 del catálogo 88, decisiones
 * 15 a 17 y 23). El saldo, el canje y la caducidad leen los movimientos de
 * todas las sucursales: un lote ganado en una se canjea desde otra. No importa
 * `servicios.ts`, para que `emitirFactura` pueda importarlo sin ciclo.
 */

const ORDEN_TIPO_DE_VENTA: readonly TipoDeVenta[] = ["CONTADO", "CREDITO"];

/** Las equivalencias vigentes: contado y crédito, en ese orden. Su dueño es `ventas` (decisión 45). */
export async function reglasDePuntos(): Promise<ReglaDePuntos[]> {
  return (await repoReglasDePuntos.listarTodas()).sort(
    (a, b) =>
      ORDEN_TIPO_DE_VENTA.indexOf(a.tipoDeVenta) -
      ORDEN_TIPO_DE_VENTA.indexOf(b.tipoDeVenta),
  );
}

async function reglaDe(tipoDeVenta: TipoDeVenta): Promise<ReglaDePuntos | undefined> {
  return (await reglasDePuntos()).find((r) => r.tipoDeVenta === tipoDeVenta);
}

/** Cambia la equivalencia de un tipo de venta: pesos y puntos enteros positivos y un valor mayor que cero. */
export async function guardarReglaDePuntos(
  tipoDeVenta: TipoDeVenta,
  cambios: Pick<ReglaDePuntos, "pesosPorBloque" | "puntosPorBloque" | "valorDelPunto">,
): Promise<ReglaDePuntos> {
  const error = errorDeReglaDePuntos(cambios);
  if (error) throw new ErrorDeNegocio(error);
  const regla = await reglaDe(tipoDeVenta);
  if (!regla) {
    throw new ErrorDeNegocio("No se encontró la equivalencia de ese tipo de venta.");
  }
  return repoReglasDePuntos.actualizar(regla.id, {
    pesosPorBloque: cambios.pesosPorBloque,
    puntosPorBloque: cambios.puntosPorBloque,
    valorDelPunto: cambios.valorDelPunto,
  });
}

/** Saldo vigente hoy del cliente, de todas las sucursales. */
export async function saldoDePuntos(clienteId: string): Promise<number> {
  return saldoVigente(
    await repoMovimientosDePuntos.listarTodas(),
    clienteId,
    contextoDatos().hoy,
  );
}

/**
 * Acumula los puntos de una venta en el lote del año de hoy. Devuelve
 * `undefined` sin escribir si el cliente es «Público en general», no hay
 * regla de su tipo, el monto no alcanza un bloque o la clave ya existe.
 */
export async function acumularPuntos(entrada: {
  clienteId: string;
  monto: number;
  tipoDeVenta: TipoDeVenta;
  referencia: string;
  clave: string;
}): Promise<MovimientoDePuntos | undefined> {
  if (entrada.clienteId === ID_CLIENTE_PUBLICO_EN_GENERAL) return undefined;
  const regla = await reglaDe(entrada.tipoDeVenta);
  if (!regla) return undefined;
  const puntos = puntosGanados(entrada.monto, regla);
  if (puntos <= 0) return undefined;
  const movimientos = await repoMovimientosDePuntos.listarTodas();
  if (movimientos.some((m) => m.clave === entrada.clave)) return undefined;
  const { hoy } = contextoDatos();
  return repoMovimientosDePuntos.crear({
    clienteId: entrada.clienteId,
    tipo: "ACUMULAR",
    puntos,
    anioDeLote: anioDe(hoy),
    fecha: hoy,
    referencia: entrada.referencia,
    clave: entrada.clave,
  });
}

/**
 * Se engancha en `emitirFactura`: con el programa prendido, acumula sobre el
 * subtotal neto con la regla del tipo de venta del cliente. No lanza por
 * falta de cliente o de regla: los puntos no impiden facturar.
 */
export async function acumularPuntosDeFactura(
  factura: Pick<
    FacturaVenta,
    "id" | "folio" | "clienteId" | "pedidoId" | "subtotal" | "descuento"
  >,
): Promise<MovimientoDePuntos | undefined> {
  if (!(await solucionPrendida("programa-de-puntos"))) return undefined;
  const cliente = await repoClientes.obtener(factura.clienteId);
  if (!cliente) return undefined;
  return acumularPuntos({
    clienteId: cliente.id,
    monto: subtotalNeto(factura),
    tipoDeVenta: tipoDeVentaDeCliente(cliente),
    referencia: `Factura ${factura.folio}`,
    clave: claveDePuntosDeFactura(factura),
  });
}

/**
 * Canjea puntos del lote más viejo vigente primero: un `CANJEAR` por lote
 * tocado, con su valor en pesos según la regla del tipo de venta del cliente.
 */
export async function canjearPuntos(entrada: {
  clienteId: string;
  puntos: number;
  referencia: string;
}): Promise<{ puntos: number; valorEnPesos: number }> {
  const referencia = entrada.referencia.trim();
  if (!referencia) {
    throw new ErrorDeNegocio("Escribe la referencia del canje.");
  }
  const cliente = await repoClientes.obtener(entrada.clienteId);
  if (!cliente) throw new ErrorDeNegocio("No se encontró el cliente.");
  const regla = await reglaDe(tipoDeVentaDeCliente(cliente));
  if (!regla) {
    throw new ErrorDeNegocio(
      "No hay equivalencia de puntos para el tipo de venta del cliente.",
    );
  }
  const { hoy } = contextoDatos();
  const movimientos = await repoMovimientosDePuntos.listarTodas();
  const error = errorDeCanje(entrada.puntos, saldoVigente(movimientos, cliente.id, hoy));
  if (error) throw new ErrorDeNegocio(error);
  const valores: number[] = [];
  for (const lote of repartirCanje(movimientos, cliente.id, entrada.puntos, hoy)) {
    const valor = valorDeCanje(lote.saldo, regla);
    await repoMovimientosDePuntos.crear({
      clienteId: cliente.id,
      tipo: "CANJEAR",
      puntos: lote.saldo,
      anioDeLote: lote.anioDeLote,
      fecha: hoy,
      referencia,
      valorEnPesos: valor,
    });
    valores.push(valor);
  }
  return { puntos: entrada.puntos, valorEnPesos: sumar(valores) };
}

/** Escribe los `CADUCAR` de los lotes vencidos con saldo y dice cuántos escribió. */
export async function caducarPuntos(): Promise<number> {
  const { hoy } = contextoDatos();
  const propuestos = movimientosDeCaducidad(
    await repoMovimientosDePuntos.listarTodas(),
    hoy,
  );
  for (const movimiento of propuestos) {
    await repoMovimientosDePuntos.crear(movimiento);
  }
  return propuestos.length;
}
