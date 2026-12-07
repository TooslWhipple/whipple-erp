import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

/**
 * Almacén de una sucursal. Con `proyectoId` es un almacén de obra y pertenece a
 * la sucursal de su proyecto (decisión 12). Nada se elimina: se desactiva.
 */
export interface Almacen extends EntidadDeSucursal {
  clave: string;
  nombre: string;
  ubicacion: string;
  proyectoId?: string;
  activo: boolean;
}

/** Sentido físico del movimiento: suma o resta existencia. */
export type TipoMovimiento = "ENTRADA" | "SALIDA";

/** De dónde viene el movimiento; no repite el sentido, que va en `tipo`. */
export type OrigenMovimiento = "MANUAL" | "ORDEN_COMPRA" | "TRASPASO" | "AJUSTE";

/** Un ajuste de aumento es una entrada de origen `AJUSTE`; uno de disminución, una salida. */
export type SentidoAjuste = "AUMENTO" | "DISMINUCION";

/**
 * Movimiento de inventario. La sucursal es la de su almacén (decisión 12). La
 * cantidad siempre es positiva: el sentido lo da `tipo`. Un traspaso son dos
 * movimientos de origen `TRASPASO` (salida en el almacén de origen y entrada en
 * el de destino) con la misma referencia, el mismo costo y, cada uno, el
 * almacén del otro lado en `almacenContraparteId`.
 */
export interface MovimientoInventario extends EntidadDeSucursal {
  tipo: TipoMovimiento;
  origen: OrigenMovimiento;
  /** En las entradas por recepción, el id de la orden de compra. */
  origenId?: string;
  productoId: string;
  almacenId: string;
  fecha: FechaISO;
  /** Siempre mayor que cero. */
  cantidad: number;
  /** Costo por unidad, sin IVA; en salidas y ajustes, el promedio vigente. */
  costoUnitario: number;
  referencia: string;
  /** Obligatorio en los ajustes. */
  motivo?: string;
  /** Una salida con proyecto es consumo de material en obra (decisión 4). */
  proyectoId?: string;
  /** Solo en traspasos: el almacén del otro movimiento del par. */
  almacenContraparteId?: string;
  registradoPor: string;
}

/** Existencia de un producto en un almacén, calculada de sus movimientos. */
export interface Existencia {
  productoId: string;
  almacenId: string;
  cantidad: number;
  /** Costo promedio ponderado, sin redondear. */
  costoPromedio: number;
  /** Cantidad por costo promedio, redondeado a centavos. */
  valor: number;
}

/** Renglón del kárdex: un movimiento con el saldo y el promedio que deja. */
export interface RenglonKardex {
  movimiento: MovimientoInventario;
  entrada: number;
  salida: number;
  saldo: number;
  costoPromedio: number;
  valor: number;
}

/** Clase de movimiento para mostrar y filtrar (tipo y origen juntos). */
export type ClaseMovimiento = "ENTRADA" | "SALIDA" | "AJUSTE" | "TRASPASO";
