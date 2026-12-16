import type { Cliente } from "@/modulos/catalogos";
import { sumar } from "@/nucleo/dinero";
import { formatMoneda, normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  limiteEfectivo,
  resumenDeCredito,
  type LineaDeCredito,
  type ResumenDeCredito,
  type SemaforoDeCredito,
} from "../dominio/credito";
import {
  diasPromedioDePago,
  estadoDeCuentaDeCliente,
  validacionesDeCredito,
  type EstadoDeCuentaCliente,
  type ValidacionDeCredito,
} from "../dominio/estado-de-cuenta";
import type { SolicitudDeCredito } from "../dominio/solicitudes-credito";
import type { CuentaPorCobrar, Pago } from "../dominio/tipos";

/*
 * Crédito y estado de cuenta (captura p22-1): la lista de líneas con su
 * medidor y semáforo, y la vista de un cliente con su estado de cuenta y
 * sus validaciones. La fórmula del medidor es diseño propio, por validar con
 * Allan.
 */

export interface FilaLinea {
  linea: LineaDeCredito;
  cliente: string;
  resumen: ResumenDeCredito;
}

export type FiltroSemaforo = SemaforoDeCredito | "TODOS";

/** Una fila por línea, con el nombre del cliente y su resumen; el cliente más usado primero. */
export function filasDeLineas(
  lineas: readonly LineaDeCredito[],
  clientes: readonly Cliente[],
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): FilaLinea[] {
  const nombres = new Map(clientes.map((cliente) => [cliente.id, cliente.nombre]));
  return lineas
    .map((linea) => ({
      linea,
      cliente: nombres.get(linea.clienteId) ?? linea.clienteId,
      resumen: resumenDeCredito(linea, cuentas, linea.clienteId, hoy),
    }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, "es"));
}

/** Las filas del semáforo elegido que coinciden con la búsqueda por cliente. */
export function filtrarLineas(
  filas: readonly FilaLinea[],
  semaforo: FiltroSemaforo,
  busqueda: string,
): FilaLinea[] {
  const buscado = normalizarBusqueda(busqueda);
  return filas.filter(
    (fila) =>
      (semaforo === "TODOS" || fila.resumen.semaforo === semaforo) &&
      (buscado === "" || normalizarBusqueda(fila.cliente).includes(buscado)),
  );
}

export function conteoPorSemaforo(
  filas: readonly FilaLinea[],
): Record<SemaforoDeCredito, number> {
  const contar = (semaforo: SemaforoDeCredito) =>
    filas.filter((fila) => fila.resumen.semaforo === semaforo).length;
  return {
    SIN_LINEA: contar("SIN_LINEA"),
    AL_CORRIENTE: contar("AL_CORRIENTE"),
    CON_VENCIDO: contar("CON_VENCIDO"),
    REBASADA: contar("REBASADA"),
    SUSPENDIDA: contar("SUSPENDIDA"),
  };
}

export interface KpisCredito {
  /** Suma de los límites de las líneas activas. */
  otorgado: number;
  usado: number;
  vencido: number;
  rebasadas: number;
}

export function kpisCredito(filas: readonly FilaLinea[]): KpisCredito {
  return {
    otorgado: sumar(filas.map((fila) => limiteEfectivo(fila.linea))),
    usado: sumar(filas.map((fila) => fila.resumen.usado)),
    vencido: sumar(filas.map((fila) => fila.resumen.vencido)),
    rebasadas: filas.filter((fila) => fila.resumen.semaforo === "REBASADA").length,
  };
}

/** Si el cliente puede comprar a crédito hoy, o por qué no (decisión 17). */
export function autorizacionParaVender(
  cliente: Pick<Cliente, "diasCredito">,
  resumen: ResumenDeCredito,
): { autorizado: boolean; texto: string } {
  if (cliente.diasCredito <= 0) {
    return { autorizado: false, texto: "Cliente de contado: no compra a crédito." };
  }
  if (!resumen.linea) {
    return {
      autorizado: true,
      texto: "Sin línea de crédito: el candado de ventas no lo limita.",
    };
  }
  if (resumen.semaforo === "SUSPENDIDA") {
    return {
      autorizado: false,
      texto: "Línea suspendida: toda venta a crédito pide una excepción.",
    };
  }
  if (resumen.semaforo === "REBASADA") {
    return {
      autorizado: false,
      texto: `Línea rebasada por ${formatMoneda(resumen.usado - resumen.linea.limite)}: toda venta a crédito pide una excepción.`,
    };
  }
  return {
    autorizado: true,
    texto: `Autorizado para vender hasta ${formatMoneda(resumen.disponible ?? 0)}.`,
  };
}

export interface VistaDeCliente {
  cliente: Cliente;
  resumen: ResumenDeCredito;
  estado: EstadoDeCuentaCliente;
  validaciones: ValidacionDeCredito[];
  autorizacion: { autorizado: boolean; texto: string };
}

/**
 * Todo lo que enseña el panel de un cliente, con o sin línea: su resumen,
 * su estado de cuenta, las cuatro validaciones y si está autorizado para
 * vender. `undefined` si el cliente no existe.
 */
export function vistaDeCliente(
  clienteId: string,
  datos: {
    clientes: readonly Cliente[];
    lineas: readonly LineaDeCredito[];
    cuentas: readonly CuentaPorCobrar[];
    pagos: readonly Pago[];
    solicitudes: readonly SolicitudDeCredito[];
  },
  hoy: FechaISO,
): VistaDeCliente | undefined {
  const cliente = datos.clientes.find((c) => c.id === clienteId);
  if (!cliente) return undefined;
  const linea = datos.lineas.find((l) => l.clienteId === clienteId);
  const resumen = resumenDeCredito(linea, datos.cuentas, clienteId, hoy);
  const propias = datos.cuentas.filter((cuenta) => cuenta.clienteId === clienteId);
  const ids = new Set(propias.map((cuenta) => cuenta.id));
  const pagos = datos.pagos.filter(
    (pago) => pago.tipo === "COBRO" && ids.has(pago.cuentaId),
  );
  return {
    cliente,
    resumen,
    estado: estadoDeCuentaDeCliente(propias, pagos, hoy),
    validaciones: validacionesDeCredito({
      rfc: cliente.rfc,
      tieneSolicitudAceptada: datos.solicitudes.some(
        (solicitud) =>
          solicitud.clienteId === clienteId && solicitud.estado === "ACEPTADA",
      ),
      diasPromedioDePago: diasPromedioDePago(propias, pagos),
      plazoDias: linea?.plazoDias ?? cliente.diasCredito,
    }),
    autorizacion: autorizacionParaVender(cliente, resumen),
  };
}
