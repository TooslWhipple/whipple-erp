import type { ClasificacionGasto } from "@/modulos/catalogos";
import type { Entidad, EntidadDeSucursal, FechaISO, Moneda } from "@/nucleo/tipos";

/** Estado derivado de una cuenta: solo `cancelada` se guarda (decisión 1). */
export type EstadoCuenta = "PENDIENTE" | "PARCIAL" | "PAGADA" | "VENCIDA" | "CANCELADA";

/** De dónde salió la cuenta: las de otro módulo se cancelan desde su documento. */
export type OrigenCuenta =
  "MANUAL" | "BUZON_SAT" | "FACTURA_VENTA" | "ESTIMACION" | "ORDEN_COMPRA" | "RENTA";

export type MetodoPago = "TRANSFERENCIA" | "CHEQUE" | "EFECTIVO" | "TARJETA" | "OTRO";

/** Lo común a una cuenta por cobrar y una por pagar. */
export interface CuentaBase extends EntidadDeSucursal {
  folio: string;
  descripcion: string;
  fechaEmision: FechaISO;
  fechaVencimiento?: FechaISO;
  subtotal: number;
  iva: number;
  total: number;
  /** Suma de los pagos vigentes; solo la cambian los servicios de pago y de edición. */
  pagado: number;
  /** `total` − `pagado`. */
  saldo: number;
  moneda: Moneda;
  cancelada: boolean;
  proyectoId?: string;
  categoriaId?: string;
  uuidFiscal?: string;
  origen: OrigenCuenta;
  origenId?: string;
  notas?: string;
}

export interface CuentaPorCobrar extends CuentaBase {
  clienteId: string;
}

export interface CuentaPorPagar extends CuentaBase {
  proveedorId: string;
  clasificacion?: ClasificacionGasto;
}

export interface Pago extends EntidadDeSucursal {
  tipo: "COBRO" | "PAGO";
  cuentaId: string;
  monto: number;
  fecha: FechaISO;
  metodo: MetodoPago;
  referencia?: string;
  cuentaBancariaId?: string;
  notas?: string;
  registradoPor: string;
}

/** Lo que reciben `crearCuentaPorCobrar` y `crearCuentaPorPagar`, además del tercero. */
export type EntradaCuenta = Pick<
  CuentaBase,
  "folio" | "descripcion" | "fechaEmision" | "subtotal" | "iva" | "origen"
> &
  Partial<
    Pick<
      CuentaBase,
      | "fechaVencimiento"
      | "moneda"
      | "proyectoId"
      | "categoriaId"
      | "uuidFiscal"
      | "origenId"
      | "notas"
    >
  >;

export type TipoSeguimiento = "LLAMADA" | "CORREO" | "VISITA" | "WHATSAPP" | "OTRO";

export type ResultadoSeguimiento =
  "CONTACTADO" | "NO_CONTACTADO" | "PROMESA_DE_PAGO" | "EN_DISPUTA" | "OTRO";

/** Gestión de cobranza sobre una cuenta por cobrar. */
export interface Seguimiento extends EntidadDeSucursal {
  cuentaId: string;
  tipo: TipoSeguimiento;
  resultado: ResultadoSeguimiento;
  descripcion: string;
  proximaFecha?: FechaISO;
  registradoPor: string;
}

/** Su saldo no se guarda: es el inicial más ingresos menos egresos. */
export interface CuentaBancaria extends EntidadDeSucursal {
  banco: string;
  alias: string;
  /** Últimos cuatro dígitos. */
  terminacion: string;
  moneda: Moneda;
  saldoInicial: number;
  fechaSaldoInicial: FechaISO;
  activa: boolean;
}

export type TipoMovimiento = "INGRESO" | "EGRESO";

export interface MovimientoBancario extends EntidadDeSucursal {
  cuentaBancariaId: string;
  fecha: FechaISO;
  concepto: string;
  tipo: TipoMovimiento;
  /** Siempre positivo; el signo lo da `tipo`. */
  monto: number;
  conciliado: boolean;
  /** El cobro o pago que lo originó; sin él es un movimiento manual. */
  pagoId?: string;
}

export type TipoFacturaSat = "RECIBIDA" | "EMITIDA";

export type EstadoFacturaSat = "NUEVA" | "REGISTRADA" | "DESCARTADA";

/** Factura del buzón SAT (simulado). El buzón es de la empresa: no es de sucursal. */
export interface FacturaSat extends Entidad {
  tipo: TipoFacturaSat;
  uuid: string;
  serie?: string;
  /** Incluye la serie: "R-2026-0007". */
  folio: string;
  fecha: FechaISO;
  rfcEmisor: string;
  nombreEmisor: string;
  rfcReceptor: string;
  nombreReceptor: string;
  concepto: string;
  subtotal: number;
  iva: number;
  total: number;
  moneda: Moneda;
  estado: EstadoFacturaSat;
  /** La cuenta que se creó al registrarla. */
  cuentaId?: string;
}

export type RangoAntiguedad = "CORRIENTE" | "1-30" | "31-60" | "61-90" | "+90";
