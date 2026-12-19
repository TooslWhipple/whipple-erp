import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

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
export type OrigenMovimiento =
  "MANUAL" | "ORDEN_COMPRA" | "TRASPASO" | "AJUSTE" | "VENTA";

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
  /**
   * En las entradas por recepción, el id de la orden de compra; en una salida
   * por venta (origen `VENTA`), el id de la factura.
   */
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

/* ------------------------------------------------------------------ mercancía dañada */

/** Eje físico del daño (regla de foly): por realizar, realizando, finalizada o cancelada. */
export type EstatusDano = "POR_REALIZAR" | "REALIZANDO" | "FINALIZADA" | "CANCELADA";

export type TipoDano =
  "ROTO" | "NO_FUNCIONA" | "RAYON" | "GOLPEADO" | "HUMEDAD" | "FALTANTE";

/** Qué se hace con la pieza dañada; «pendiente de evaluar» al registrarla. */
export type DisposicionDano =
  | "PENDIENTE_DE_EVALUAR"
  | "REPARACION_INTERNA"
  | "REPARACION_PROVEEDOR"
  | "VENTA_DE_LIQUIDACION"
  | "DEVOLUCION_A_PROVEEDOR";

/** Eje financiero del daño: se deduce, no se guarda (decisión 2). */
export type EstadoCargo = "SIN_CARGO" | "PENDIENTE" | "DESCONTADO";

/**
 * Daño de mercancía en un almacén. Se liga al proveedor y no a la orden de
 * compra (decisión 6). Registrarlo no mueve el inventario: la baja se registra
 * al finalizarlo, si la pieza sale del almacén (decisión 4).
 */
export interface DanoDeMercancia extends EntidadDeSucursal {
  /** `DAN-AAAA-NNNN`. */
  folio: string;
  productoId: string;
  almacenId: string;
  /** Piezas dañadas, entera y mayor que cero. */
  cantidad: number;
  tipoDano: TipoDano;
  descripcion: string;
  /** Fecha de registro. */
  fecha: FechaISO;
  proveedorId?: string;
  /** Costo del producto al registrar el daño. */
  costoUnitario: number;
  /** Lo que cobra el proveedor por reparar; es el cargo de una reparación con proveedor. */
  costoReparacion?: number;
  disposicion: DisposicionDano;
  estatus: EstatusDano;
  /** Fecha en que se descontó el cargo al proveedor. */
  cargoDescontadoEn?: FechaISO;
  /** Momento en que se finalizó o canceló: ahí se detiene el tiempo transcurrido. */
  cerradoEn?: MomentoISO;
  motivoCancelacion?: string;
  registradoPor: string;
  adjuntos: ArchivoAdjunto[];
}

/* ------------------------------------------------------------------ reposición */

export interface PartidaDeReposicion {
  productoId: string;
  cantidad: number;
  /** Costo del catálogo, sin IVA. */
  costoUnitario: number;
}

/**
 * Solicitud de una orden de compra sugerida: nace con su autorización y pasa a
 * ordenada al ligarle la orden de compra (decisión 12).
 */
export interface SolicitudDeReposicion extends EntidadDeSucursal {
  /** `REP-AAAA-NNNN`. */
  folio: string;
  almacenId: string;
  fecha: FechaISO;
  partidas: PartidaDeReposicion[];
  solicitadaPor: string;
  ordenId?: string;
}

/** Se deduce de la autorización vigente; `ORDENADA` cuando ya tiene orden. */
export type EstadoReposicion =
  "PENDIENTE" | "AUTORIZADA" | "RECHAZADA" | "CANCELADA" | "ORDENADA";

/* ------------------------------------------------------------------ cascos */

/** Tipos de casco de batería (diseño propio, por validar con Allan; decisión 14). */
export type TipoDeCasco = "TIPO_24" | "TIPO_27" | "TIPO_42" | "TIPO_65";

/** `SALIDA`: casco entregado con una batería nueva; `ENTRADA`: casco devuelto por el cliente. */
export type SentidoCasco = "SALIDA" | "ENTRADA";

/** Entrega o devolución de cascos de un cliente en una sucursal. */
export interface MovimientoDeCascos extends EntidadDeSucursal {
  clienteId: string;
  tipo: TipoDeCasco;
  sentido: SentidoCasco;
  /** Entera y mayor que cero. */
  cantidad: number;
  fecha: FechaISO;
  /** Texto libre: pedido, nota o ticket (sin liga a ventas). */
  referencia: string;
  registradoPor: string;
}
