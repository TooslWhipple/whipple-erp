import type { Entidad, EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/** Tipo de una cuenta contable: decide en qué estado financiero cuenta. */
export type TipoCuenta = "ACTIVO" | "PASIVO" | "CAPITAL" | "INGRESO" | "COSTO" | "GASTO";

/** Deudora: su saldo es cargos − abonos. Acreedora: abonos − cargos. */
export type Naturaleza = "DEUDORA" | "ACREEDORA";

/** Renglón del balance general en que se presenta la cuenta. */
export type RubroCuenta =
  | "ACTIVO_CIRCULANTE"
  | "ACTIVO_NO_CIRCULANTE"
  | "PASIVO_CORTO_PLAZO"
  | "PASIVO_LARGO_PLAZO"
  | "CAPITAL"
  | "RESULTADOS";

/** Marca opcional que usan los indicadores financieros (decisión 1). */
export type MarcaIndicador =
  | "BANCOS"
  | "CLIENTES"
  | "INVENTARIO"
  | "ANTICIPOS_PROVEEDORES"
  | "PAGOS_ANTICIPADOS"
  | "GASTOS_FINANCIEROS"
  | "PRODUCTOS_FINANCIEROS";

/**
 * Cuenta del catálogo, compartida por todas las sucursales. Las de primer
 * nivel (sin padre) agrupan; las de segundo nivel (con padre) son las únicas
 * que se afectan en una póliza. No hay tercer nivel.
 */
export interface CuentaContable extends Entidad {
  /** Numérico y único: "1102". */
  codigo: string;
  nombre: string;
  tipo: TipoCuenta;
  naturaleza: Naturaleza;
  rubro: RubroCuenta;
  marca?: MarcaIndicador;
  padreId?: string;
  activa: boolean;
}

export type TipoPoliza = "INGRESO" | "EGRESO" | "DIARIO";

export type EstadoPoliza = "BORRADOR" | "APLICADA" | "CANCELADA";

/** Quién la capturó: el contador, la generación del mes o la semilla demo. */
export type OrigenPoliza = "MANUAL" | "AUTOMATICA" | "SEMILLA";

/** Operación de finanzas de la que sale una póliza automática. */
export type OrigenTipoPoliza = "CXC" | "CXP" | "COBRO" | "PAGO";

/** Un renglón de la póliza: lleva cargo o abono, nunca los dos. */
export interface MovimientoPoliza {
  cuentaId: string;
  cargo: number;
  abono: number;
}

/** Póliza de partida doble, por sucursal (decisión 3). */
export interface Poliza extends EntidadDeSucursal {
  /** "I-2026-0007", "E-…" o "D-…" según el tipo; consecutivo por sucursal. */
  folio: string;
  tipo: TipoPoliza;
  fecha: FechaISO;
  concepto: string;
  estado: EstadoPoliza;
  origen: OrigenPoliza;
  origenTipo?: OrigenTipoPoliza;
  origenId?: string;
  movimientos: MovimientoPoliza[];
}

export type Periodicidad = "MENSUAL" | "ANUAL";

interface ObligacionBase extends Entidad {
  nombre: string;
  /** Día del mes en que vence, de 1 a 31 (se recorta al fin de mes). */
  diaLimite: number;
  /** Días hábiles que se suman a la fecha límite. */
  diasGracia: number;
  /** Usuario responsable. */
  responsableId: string;
}

/**
 * Obligación fiscal de la empresa (no es de sucursal). Una anual siempre
 * trae `mesLimite`: el mes del año siguiente en que vence (1 a 12); una
 * mensual nunca lo trae.
 */
export type Obligacion =
  | (ObligacionBase & { periodicidad: "MENSUAL"; mesLimite?: undefined })
  | (ObligacionBase & { periodicidad: "ANUAL"; mesLimite: number });

/**
 * Presentación de una obligación en un periodo: "AAAA-MM" en las mensuales y
 * "AAAA" en las anuales. Sin `fechaPresentacion` sigue pendiente.
 */
export interface Cumplimiento extends Entidad {
  obligacionId: string;
  periodo: string;
  fechaPresentacion?: FechaISO;
  folioAcuse?: string;
}
