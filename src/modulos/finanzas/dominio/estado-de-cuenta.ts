import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { carteraEnPesos } from "./credito";
import { ETIQUETA_METODO_PAGO, estadoDeCuenta } from "./cuentas";
import { simularValidacion } from "./solicitudes-credito";
import type { CuentaPorCobrar, Pago } from "./tipos";

/*
 * Estado de cuenta de un cliente y validaciones de crédito (decisiones 18 y
 * 19 del sub-plan 09 del catálogo 88), con la lógica de FolySoft
 * (`client-account-statement`). Las validaciones se calculan, no se guardan.
 */

export type TipoMovimientoEstado = "CARGO" | "ABONO";

export interface MovimientoDeEstado {
  id: string;
  fecha: FechaISO;
  tipo: TipoMovimientoEstado;
  concepto: string;
  /** Folio de la factura del cargo o de la que salda el abono. */
  folio: string;
  cargo: number;
  abono: number;
  estatus: string;
  tono: TonoChip;
}

export interface EstadoDeCuentaCliente {
  saldoActual: number;
  vencido: number;
  proximoVencimiento?: FechaISO;
  /** Del más reciente al más antiguo; solo cuentas en MXN. */
  movimientos: MovimientoDeEstado[];
  /** Las cuentas vigentes en otra moneda, que no se suman. */
  enDolares: CuentaPorCobrar[];
}

/** Estatus de un cargo: «Pagada», «Vencida · N días» o «Por vencer · N días». */
function estatusDeCargo(
  cuenta: CuentaPorCobrar,
  hoy: FechaISO,
): { estatus: string; tono: TonoChip } {
  const estado = estadoDeCuenta(cuenta, hoy);
  if (estado === "PAGADA") return { estatus: "Pagada", tono: "verde" };
  if (estado === "VENCIDA" && cuenta.fechaVencimiento) {
    return {
      estatus: `Vencida · ${formatCantidad(diasEntre(cuenta.fechaVencimiento, hoy), "día", "días")}`,
      tono: "rojo",
    };
  }
  if (cuenta.fechaVencimiento) {
    return {
      estatus: `Por vencer · ${formatCantidad(diasEntre(hoy, cuenta.fechaVencimiento), "día", "días")}`,
      tono: "ambar",
    };
  }
  return { estatus: "Por vencer", tono: "ambar" };
}

/**
 * El estado de cuenta de un cliente a partir de sus cuentas por cobrar y sus
 * cobros: cargos por factura y abonos por cobro, saldo actual, vencido y
 * próximo vencimiento. Las canceladas no salen; las de dólares van aparte.
 */
export function estadoDeCuentaDeCliente(
  cuentas: readonly CuentaPorCobrar[],
  pagos: readonly Pago[],
  hoy: FechaISO,
): EstadoDeCuentaCliente {
  const vigentes = cuentas.filter((cuenta) => !cuenta.cancelada);
  const enPesos = vigentes.filter((cuenta) => cuenta.moneda === "MXN");
  const porId = new Map(enPesos.map((cuenta) => [cuenta.id, cuenta]));

  const cargos = enPesos.map((cuenta): MovimientoDeEstado => {
    const { estatus, tono } = estatusDeCargo(cuenta, hoy);
    return {
      id: cuenta.id,
      fecha: cuenta.fechaEmision,
      tipo: "CARGO",
      concepto: `Factura ${cuenta.folio}`,
      folio: cuenta.folio,
      cargo: cuenta.total,
      abono: 0,
      estatus,
      tono,
    };
  });
  const abonos = pagos.flatMap((pago): MovimientoDeEstado[] => {
    const cuenta = pago.tipo === "COBRO" ? porId.get(pago.cuentaId) : undefined;
    if (!cuenta) return [];
    return [
      {
        id: pago.id,
        fecha: pago.fecha,
        tipo: "ABONO",
        concepto: `Cobro de ${cuenta.folio} · ${ETIQUETA_METODO_PAGO[pago.metodo]}`,
        folio: cuenta.folio,
        cargo: 0,
        abono: pago.monto,
        estatus: "Aplicado",
        tono: "verde",
      },
    ];
  });

  const { saldo, ...cartera } = carteraEnPesos(cuentas, hoy);
  return {
    saldoActual: saldo,
    ...cartera,
    movimientos: [...cargos, ...abonos].sort(
      (a, b) =>
        b.fecha.localeCompare(a.fecha) ||
        (a.tipo === b.tipo ? 0 : a.tipo === "ABONO" ? -1 : 1),
    ),
    enDolares: vigentes.filter((cuenta) => cuenta.moneda !== "MXN"),
  };
}

/**
 * Días promedio entre la emisión y el último cobro de las cuentas saldadas;
 * `null` si el cliente no ha saldado ninguna.
 */
export function diasPromedioDePago(
  cuentas: readonly CuentaPorCobrar[],
  pagos: readonly Pago[],
): number | null {
  const ultimoCobro = new Map<string, FechaISO>();
  for (const pago of pagos) {
    if (pago.tipo !== "COBRO") continue;
    const actual = ultimoCobro.get(pago.cuentaId);
    if (actual === undefined || pago.fecha > actual)
      ultimoCobro.set(pago.cuentaId, pago.fecha);
  }
  const dias = cuentas.flatMap((cuenta) => {
    const cobro = ultimoCobro.get(cuenta.id);
    return !cuenta.cancelada && redondearCentavos(cuenta.saldo) <= 0 && cobro
      ? [Math.max(0, diasEntre(cuenta.fechaEmision, cobro))]
      : [];
  });
  if (dias.length === 0) return null;
  return Math.round(dias.reduce((total, valor) => total + valor, 0) / dias.length);
}

export type ResultadoDeValidacion = "APRUEBA" | "REVISAR" | "SIN_DATOS";

export type ClaveValidacion = "BURO" | "ASEGURADORA" | "EXPEDIENTE" | "COMPORTAMIENTO";

export interface ValidacionDeCredito {
  clave: ClaveValidacion;
  etiqueta: string;
  resultado: ResultadoDeValidacion;
  detalle: string;
}

export const ETIQUETA_RESULTADO_DE_VALIDACION: Record<ResultadoDeValidacion, string> = {
  APRUEBA: "Aprueba",
  REVISAR: "Revisar",
  SIN_DATOS: "Sin datos",
};

export const TONO_RESULTADO_DE_VALIDACION: Record<ResultadoDeValidacion, TonoChip> = {
  APRUEBA: "verde",
  REVISAR: "ambar",
  SIN_DATOS: "neutro",
};

/**
 * Las cuatro validaciones automáticas de crédito (decisión 19): buró y
 * aseguradora desde la simulación del RFC, expediente digital completo si
 * hay una solicitud aceptada, y comportamiento de pago desde los días
 * promedio contra el plazo (de contado, contra 30 días).
 */
export function validacionesDeCredito(entrada: {
  rfc: string;
  tieneSolicitudAceptada: boolean;
  diasPromedioDePago: number | null;
  plazoDias: number;
}): ValidacionDeCredito[] {
  const simulada = simularValidacion(entrada.rfc);
  const plazo = entrada.plazoDias > 0 ? entrada.plazoDias : 30;
  const dias = entrada.diasPromedioDePago;
  return [
    {
      clave: "BURO",
      etiqueta: "Buró de crédito",
      resultado: simulada.score >= 600 ? "APRUEBA" : "REVISAR",
      detalle: `Score ${simulada.score}`,
    },
    {
      clave: "ASEGURADORA",
      etiqueta: "Aseguradora de crédito",
      resultado: simulada.aseguradora,
      detalle:
        simulada.aseguradora === "APRUEBA" ? "Cubre la línea" : "Cobertura condicionada",
    },
    {
      clave: "EXPEDIENTE",
      etiqueta: "Expediente digital",
      resultado: entrada.tieneSolicitudAceptada ? "APRUEBA" : "SIN_DATOS",
      detalle: entrada.tieneSolicitudAceptada
        ? "Completo: solicitud aceptada"
        : "Sin solicitud de crédito aceptada",
    },
    {
      clave: "COMPORTAMIENTO",
      etiqueta: "Comportamiento de pago",
      resultado: dias === null ? "SIN_DATOS" : dias <= plazo ? "APRUEBA" : "REVISAR",
      detalle:
        dias === null
          ? "Sin facturas pagadas todavía"
          : `Paga en ${formatCantidad(dias, "día", "días")} en promedio`,
    },
  ];
}
