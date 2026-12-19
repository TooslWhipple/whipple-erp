import type { TonoChip } from "@/components/shared";
import {
  DIAS_TOPE_SIN_CONTACTO,
  cicloDeRecompra,
  diasSinContactoDeCliente,
  fechasDeContacto,
  ultimoContactoDeCliente,
  type AvisoWhatsapp,
  type CicloDeRecompra,
  type ContactoDeCliente,
  type FacturaVenta,
  type FacturacionDeCliente,
  type Prospecto,
} from "@/modulos/ventas";
import type { FechaISO } from "@/nucleo/tipos";

import type { Cliente } from "../../dominio/tipos";
import {
  clientesConCruces,
  type CruceDeIdentidad,
} from "../../identidad/dominio/coincidencia";
import { identidadVerificada } from "../../identidad/dominio/identidad";

/*
 * Ficha de Cliente 360 (decisión 4 del sub-plan 08 del catálogo 88, deducida
 * de la captura p18-3; diseño propio, por validar con Allan). Todo lo de aquí
 * se calcula: la clase por Pareto del monto histórico, los días sin contacto,
 * el ciclo de recompra y si el cliente está en riesgo.
 */

export type ClaseDeCliente = "A" | "B" | "C" | "SIN_HISTORIAL";

export const ETIQUETA_CLASE: Record<ClaseDeCliente, string> = {
  A: "A · Máximo valor",
  B: "B · Alto valor",
  C: "C · Valor base",
  SIN_HISTORIAL: "Sin historial",
};

export const TONO_CLASE: Record<ClaseDeCliente, TonoChip> = {
  A: "morado",
  B: "azul",
  C: "neutro",
  SIN_HISTORIAL: "neutro",
};

/** Hasta este acumulado del monto histórico, los clientes son A; hasta el siguiente, B. */
export const CORTE_CLASE_A = 0.7;
export const CORTE_CLASE_B = 0.9;

export type SituacionDeCliente = "AL_DIA" | "EN_RIESGO" | "SIN_HISTORIAL";

export const ETIQUETA_SITUACION_CLIENTE: Record<SituacionDeCliente, string> = {
  AL_DIA: "Al día",
  EN_RIESGO: "En riesgo",
  SIN_HISTORIAL: "Sin historial",
};

export const TONO_SITUACION_CLIENTE: Record<SituacionDeCliente, TonoChip> = {
  AL_DIA: "verde",
  EN_RIESGO: "rojo",
  SIN_HISTORIAL: "neutro",
};

/**
 * Pareto del monto histórico: A los que suman el primer 70% del total, B
 * hasta el 90% y C el resto. Un monto de 0 o menor es «Sin historial».
 */
export function clasificarClientes(
  facturado: ReadonlyMap<string, number>,
): Map<string, ClaseDeCliente> {
  const clases = new Map<string, ClaseDeCliente>();
  const conMonto = [...facturado]
    .filter(([, monto]) => monto > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = conMonto.reduce((suma, [, monto]) => suma + monto, 0);
  let acumulado = 0;
  for (const [clienteId, monto] of conMonto) {
    const previo = acumulado / total;
    clases.set(
      clienteId,
      previo < CORTE_CLASE_A ? "A" : previo < CORTE_CLASE_B ? "B" : "C",
    );
    acumulado += monto;
  }
  for (const [clienteId, monto] of facturado) {
    if (monto <= 0) {
      clases.set(clienteId, "SIN_HISTORIAL");
    }
  }
  return clases;
}

/** Situación de un cliente y por qué. Uno inactivo nunca está en riesgo. */
export function situacionDeCliente({
  activo,
  compras,
  diasSinContacto,
  recompra,
}: {
  activo: boolean;
  compras: number;
  diasSinContacto: number | null;
  recompra: CicloDeRecompra | null;
}): { situacion: SituacionDeCliente; motivos: string[] } {
  if (compras <= 0) {
    return { situacion: "SIN_HISTORIAL", motivos: ["Aún no tiene compras facturadas"] };
  }
  if (!activo) {
    return { situacion: "AL_DIA", motivos: ["Cliente dado de baja"] };
  }
  const motivos: string[] = [];
  if (diasSinContacto === null) {
    motivos.push("Sin contacto registrado");
  } else if (diasSinContacto >= DIAS_TOPE_SIN_CONTACTO) {
    motivos.push(
      `${diasSinContacto} días sin contacto (el tope es ${DIAS_TOPE_SIN_CONTACTO})`,
    );
  }
  if (recompra?.estado === "ATRASADA") {
    motivos.push(`Recompra atrasada ${-recompra.diasRestantes} días`);
  }
  return motivos.length > 0
    ? { situacion: "EN_RIESGO", motivos }
    : { situacion: "AL_DIA", motivos: [] };
}

/** Lo que necesita `armarFichas`: todo de la empresa, sin filtro de sucursal. */
export interface EntradaDeFichas {
  clientes: readonly Cliente[];
  /** De `facturacionYPedidosPorCliente` desde 1900-01-01 hasta hoy. */
  facturacion: readonly FacturacionDeCliente[];
  facturas: readonly Pick<FacturaVenta, "clienteId" | "fecha" | "estado">[];
  contactos: readonly ContactoDeCliente[];
  prospectos: readonly Prospecto[];
  avisos: readonly AvisoWhatsapp[];
  cruces: readonly CruceDeIdentidad[];
}

export interface FichaDeCliente {
  cliente: Cliente;
  clase: ClaseDeCliente;
  montoHistorico: number;
  /** Facturas (vigentes e históricas) del cliente. */
  compras: number;
  ultimoContacto: FechaISO | null;
  diasSinContacto: number | null;
  recompra: CicloDeRecompra | null;
  situacion: SituacionDeCliente;
  motivos: string[];
  /** Cruces de identidad por revisar en que el cliente es candidato. */
  tieneCrucesPorRevisar: boolean;
  identidadVerificada: boolean;
}

/** Una ficha por cliente, en el orden del catálogo. */
export function armarFichas(entrada: EntradaDeFichas, hoy: FechaISO): FichaDeCliente[] {
  const porCliente = new Map(entrada.facturacion.map((f) => [f.clienteId, f]));
  const clases = clasificarClientes(
    new Map(entrada.clientes.map((c) => [c.id, porCliente.get(c.id)?.facturado ?? 0])),
  );
  const conCruces = clientesConCruces(entrada.cruces);
  const fuentes = {
    contactos: entrada.contactos,
    prospectos: entrada.prospectos,
    avisos: entrada.avisos,
  };
  return entrada.clientes.map((cliente) => {
    const facturacion = porCliente.get(cliente.id);
    const montoHistorico = facturacion?.facturado ?? 0;
    const compras = montoHistorico > 0 ? (facturacion?.facturas ?? 0) : 0;
    const ultimoContacto = ultimoContactoDeCliente(fechasDeContacto(cliente.id, fuentes));
    const diasSinContacto = diasSinContactoDeCliente(ultimoContacto, hoy);
    const recompra = cicloDeRecompra(
      entrada.facturas
        .filter((f) => f.clienteId === cliente.id && f.estado === "VIGENTE")
        .map((f) => f.fecha),
      hoy,
    );
    const { situacion, motivos } = situacionDeCliente({
      activo: cliente.activo,
      compras,
      diasSinContacto,
      recompra,
    });
    const tieneCrucesPorRevisar = conCruces.has(cliente.id);
    return {
      cliente,
      clase: clases.get(cliente.id) ?? "SIN_HISTORIAL",
      montoHistorico,
      compras,
      ultimoContacto,
      diasSinContacto,
      recompra,
      situacion,
      motivos,
      tieneCrucesPorRevisar,
      identidadVerificada: identidadVerificada(cliente, tieneCrucesPorRevisar),
    };
  });
}
