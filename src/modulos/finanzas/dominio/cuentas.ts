import type { TonoChip } from "@/components/shared";
import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import type {
  CuentaBase,
  EstadoCuenta,
  MetodoPago,
  OrigenCuenta,
  ResultadoSeguimiento,
  TipoSeguimiento,
} from "./tipos";

export const ESTADOS_CUENTA: readonly EstadoCuenta[] = [
  "PENDIENTE",
  "PARCIAL",
  "VENCIDA",
  "PAGADA",
  "CANCELADA",
];

export const ETIQUETA_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  PENDIENTE: "Pendiente",
  PARCIAL: "Parcial",
  PAGADA: "Pagada",
  VENCIDA: "Vencida",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_CUENTA: Record<EstadoCuenta, TonoChip> = {
  PENDIENTE: "azul",
  PARCIAL: "ambar",
  PAGADA: "verde",
  VENCIDA: "rojo",
  CANCELADA: "neutro",
};

export const ETIQUETA_ORIGEN_CUENTA: Record<OrigenCuenta, string> = {
  MANUAL: "Captura manual",
  BUZON_SAT: "Buzón SAT",
  FACTURA_VENTA: "Factura de venta",
  ESTIMACION: "Estimación de obra",
  ORDEN_COMPRA: "Orden de compra",
  RENTA: "Renta de local",
};

export const METODOS_PAGO: readonly MetodoPago[] = [
  "TRANSFERENCIA",
  "CHEQUE",
  "EFECTIVO",
  "TARJETA",
  "OTRO",
];

export const ETIQUETA_METODO_PAGO: Record<MetodoPago, string> = {
  TRANSFERENCIA: "Transferencia",
  CHEQUE: "Cheque",
  EFECTIVO: "Efectivo",
  TARJETA: "Tarjeta",
  OTRO: "Otro",
};

export const TIPOS_SEGUIMIENTO: readonly TipoSeguimiento[] = [
  "LLAMADA",
  "CORREO",
  "VISITA",
  "WHATSAPP",
  "OTRO",
];

export const ETIQUETA_TIPO_SEGUIMIENTO: Record<TipoSeguimiento, string> = {
  LLAMADA: "Llamada",
  CORREO: "Correo",
  VISITA: "Visita",
  WHATSAPP: "WhatsApp",
  OTRO: "Otro",
};

export const RESULTADOS_SEGUIMIENTO: readonly ResultadoSeguimiento[] = [
  "CONTACTADO",
  "NO_CONTACTADO",
  "PROMESA_DE_PAGO",
  "EN_DISPUTA",
  "OTRO",
];

export const ETIQUETA_RESULTADO_SEGUIMIENTO: Record<ResultadoSeguimiento, string> = {
  CONTACTADO: "Contactado",
  NO_CONTACTADO: "No contactado",
  PROMESA_DE_PAGO: "Promesa de pago",
  EN_DISPUTA: "En disputa",
  OTRO: "Otro",
};

/** Cómo se captura el IVA: una tasa (fracción, 0.16) o un monto fijo. */
export type ModoIva = "PORCENTAJE" | "MONTO";

/** IVA de un subtotal: la tasa aplicada y redondeada, o el monto tal cual. */
export function calcularIva(subtotal: number, modo: ModoIva, valor: number): number {
  return redondearCentavos(modo === "PORCENTAJE" ? subtotal * valor : valor);
}

/**
 * Estado derivado. Cancelada no cambia; sin saldo, pagada; vencida si el
 * vencimiento ya pasó (sin vencimiento nunca vence); con abonos, parcial.
 */
export function estadoDeCuenta(
  cuenta: Pick<CuentaBase, "saldo" | "total" | "fechaVencimiento" | "cancelada">,
  hoy: FechaISO,
): EstadoCuenta {
  if (cuenta.cancelada) {
    return "CANCELADA";
  }
  if (redondearCentavos(cuenta.saldo) <= 0) {
    return "PAGADA";
  }
  if (cuenta.fechaVencimiento !== undefined && cuenta.fechaVencimiento < hoy) {
    return "VENCIDA";
  }
  if (cuenta.saldo < cuenta.total) {
    return "PARCIAL";
  }
  return "PENDIENTE";
}

type ImportesDeCuenta = Pick<
  CuentaBase,
  "total" | "pagado" | "saldo" | "cancelada" | "moneda"
>;

/** Pagado y saldo tras aplicar un pago; rechaza los cuatro casos que no proceden. */
export function aplicarPago(
  cuenta: ImportesDeCuenta,
  monto: number,
): { pagado: number; saldo: number } {
  if (cuenta.cancelada) {
    throw new ErrorDeNegocio("La cuenta está cancelada: no recibe pagos.");
  }
  if (redondearCentavos(cuenta.saldo) <= 0) {
    throw new ErrorDeNegocio("La cuenta ya está pagada.");
  }
  const importe = redondearCentavos(monto);
  if (!Number.isFinite(importe) || importe <= 0) {
    throw new ErrorDeNegocio("El monto debe ser mayor que cero.");
  }
  if (importe > redondearCentavos(cuenta.saldo)) {
    throw new ErrorDeNegocio(
      `El monto pasa del saldo de la cuenta (${formatMoneda(cuenta.saldo, cuenta.moneda)}).`,
    );
  }
  const pagado = redondearCentavos(cuenta.pagado + importe);
  return { pagado, saldo: redondearCentavos(cuenta.total - pagado) };
}

/** Pagado y saldo tras anular un pago de `monto`. */
export function revertirPago(
  cuenta: Pick<CuentaBase, "total" | "pagado">,
  monto: number,
): { pagado: number; saldo: number } {
  const importe = redondearCentavos(monto);
  if (!Number.isFinite(importe) || importe <= 0) {
    throw new ErrorDeNegocio("El monto del pago a anular debe ser mayor que cero.");
  }
  if (importe > redondearCentavos(cuenta.pagado)) {
    throw new ErrorDeNegocio("El pago a anular es mayor que lo pagado en la cuenta.");
  }
  const pagado = redondearCentavos(cuenta.pagado - importe);
  return { pagado, saldo: redondearCentavos(cuenta.total - pagado) };
}

/** Total y saldo con un nuevo total; rechaza una cuenta cancelada o un total menor a lo pagado. */
export function validarEdicion(
  cuenta: Pick<CuentaBase, "pagado" | "cancelada" | "moneda">,
  nuevoTotal: number,
): { total: number; saldo: number } {
  if (cuenta.cancelada) {
    throw new ErrorDeNegocio("La cuenta está cancelada: ya no se edita.");
  }
  const total = redondearCentavos(nuevoTotal);
  if (total < redondearCentavos(cuenta.pagado)) {
    throw new ErrorDeNegocio(
      `El total no puede quedar por debajo de lo ya pagado (${formatMoneda(cuenta.pagado, cuenta.moneda)}).`,
    );
  }
  return { total, saldo: redondearCentavos(total - cuenta.pagado) };
}

/** Folio para comparar: sin espacios en los extremos y en mayúsculas. */
export function normalizarFolio(folio: string): string {
  return folio.trim().toUpperCase();
}

/**
 * Fuente única de la decisión 7: ¿el folio está libre entre `existentes`?
 * `existentes` ya viene acotado a la sucursal. Con `terceroId` (cuentas por
 * pagar) solo chocan las del mismo proveedor. Las canceladas liberan su folio,
 * y `excluirId` deja fuera a la propia cuenta al editarla.
 */
export function folioDisponible(
  folio: string,
  existentes: readonly {
    id: string;
    folio: string;
    cancelada?: boolean;
    proveedorId?: string;
  }[],
  opciones: { terceroId?: string; excluirId?: string } = {},
): boolean {
  const buscado = normalizarFolio(folio);
  return !existentes.some(
    (cuenta) =>
      cuenta.id !== opciones.excluirId &&
      cuenta.cancelada !== true &&
      (opciones.terceroId === undefined || cuenta.proveedorId === opciones.terceroId) &&
      normalizarFolio(cuenta.folio) === buscado,
  );
}

/** Fecha de emisión más los días de crédito del tercero. */
export function vencimientoSugerido(
  fechaEmision: FechaISO,
  diasCredito: number,
): FechaISO {
  return sumarDias(fechaEmision, diasCredito);
}

/** ¿Importes, tercero y folio se editan? Solo en las capturadas a mano (decisión 13). */
export function editaImportes(origen: OrigenCuenta): boolean {
  return origen === "MANUAL";
}

/** ¿La cuenta se cancela desde finanzas? Solo las manuales y las del buzón (decisión 13). */
export function seCancelaDesdeFinanzas(origen: OrigenCuenta): boolean {
  return origen === "MANUAL" || origen === "BUZON_SAT";
}
