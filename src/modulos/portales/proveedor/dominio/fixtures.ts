import type { Producto } from "@/modulos/catalogos";
import type {
  OrdenCompra,
  ScorecardDeProveedor,
  SeguimientoDePedido,
} from "@/modulos/compras";
import type { CuentaPorPagar, DocumentoDeProveedor, Pago } from "@/modulos/finanzas";
import type { DanoDeMercancia } from "@/modulos/inventario";

/*
 * Constructores de datos mínimos para las pruebas del portal de proveedores
 * (sub-plan 10c). El módulo no importa fixtures de otro módulo (C1.4).
 */

const MOMENTO = "2026-12-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-002",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Proveedor de las pruebas. */
export const PROVEEDOR = "prov-1";
/** Otro proveedor, cuyas filas nunca deben salir. */
export const OTRO_PROVEEDOR = "prov-2";

/** Orden emitida a `prov-1`: una partida de 10 piezas a 100, sin recibir, IVA 160. */
export function unaOrden(parcial: Partial<OrdenCompra> = {}): OrdenCompra {
  return {
    ...BASE,
    id: "ord-1",
    folio: "OC-2026-0001",
    proveedorId: PROVEEDOR,
    almacenId: "alm-1",
    proyectoId: "pry-1",
    fecha: "2026-12-01",
    fechaEntrega: "2026-12-10",
    partidas: [
      {
        id: "p1",
        productoId: "prod-1",
        descripcion: "Varilla corrugada",
        unidad: "PZA",
        cantidad: 10,
        costoUnitario: 100,
        cantidadRecibida: 0,
      },
    ],
    iva: 160,
    cancelada: false,
    emitidaPor: "usr-1",
    notas: "Nota interna",
    ...parcial,
  };
}

/** Seguimiento de `ord-1` en tránsito, comprometido y estimado para el 10 de diciembre. */
export function unSeguimiento(
  parcial: Partial<SeguimientoDePedido> = {},
): SeguimientoDePedido {
  return {
    ...BASE,
    id: "seg-1",
    ordenId: "ord-1",
    etapa: "EN_TRANSITO",
    eta: "2026-12-10",
    fechaComprometida: "2026-12-10",
    fuente: "CORREO_PROVEEDOR",
    bitacora: [],
    ...parcial,
  };
}

/** Cuenta por pagar de `prov-1` por 1,160 sin pagar, que vence el 31 de diciembre. */
export function unaCuenta(parcial: Partial<CuentaPorPagar> = {}): CuentaPorPagar {
  return {
    ...BASE,
    id: "cxp-1",
    folio: "FP-1",
    descripcion: "Factura de varilla",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-31",
    subtotal: 1000,
    iva: 160,
    total: 1160,
    pagado: 0,
    saldo: 1160,
    moneda: "MXN",
    cancelada: false,
    origen: "ORDEN_COMPRA",
    origenId: "ord-1",
    proveedorId: PROVEEDOR,
    notas: "Nota interna",
    ...parcial,
  };
}

/** Pago de 400 a la cuenta `cxp-1`. */
export function unPago(parcial: Partial<Pago> = {}): Pago {
  return {
    ...BASE,
    id: "pag-1",
    tipo: "PAGO",
    cuentaId: "cxp-1",
    monto: 400,
    fecha: "2026-12-05",
    metodo: "TRANSFERENCIA",
    referencia: "SPEI-1",
    cuentaBancariaId: "cb-1",
    registradoPor: "usr-1",
    ...parcial,
  };
}

/** Factura de `prov-1` sobre `ord-1` por 1,160. */
export function unDocumento(
  parcial: Partial<DocumentoDeProveedor> = {},
): DocumentoDeProveedor {
  return {
    ...BASE,
    id: "doc-1",
    ordenId: "ord-1",
    proveedorId: PROVEEDOR,
    tipo: "FACTURA",
    folio: "F-1",
    fecha: "2026-12-02",
    total: 1160,
    ...parcial,
  };
}

/** Daño de 3 piezas a costo 100 de `prov-1`, por realizar, con devolución al proveedor. */
export function unDano(parcial: Partial<DanoDeMercancia> = {}): DanoDeMercancia {
  return {
    ...BASE,
    id: "dan-1",
    folio: "DAN-2026-0001",
    productoId: "prod-1",
    almacenId: "alm-1",
    cantidad: 3,
    tipoDano: "ROTO",
    descripcion: "Llegó doblada",
    fecha: "2026-12-03",
    proveedorId: PROVEEDOR,
    costoUnitario: 100,
    disposicion: "DEVOLUCION_A_PROVEEDOR",
    estatus: "POR_REALIZAR",
    registradoPor: "usr-1",
    adjuntos: [],
    ...parcial,
  };
}

/** Producto `prod-1` del catálogo, con su costo de lista. */
export function unProducto(parcial: Partial<Producto> = {}): Producto {
  return {
    id: "prod-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    clave: "VAR-38",
    descripcion: "Varilla corrugada 3/8",
    tipo: "PRODUCTO",
    unidad: "PZA",
    precioVenta: 150,
    costo: 90,
    moneda: "MXN",
    tasaIva: 0.16,
    inventariable: true,
    activo: true,
    ...parcial,
  };
}

/** Scorecard verde de `prov-1`. */
export function unScorecard(
  parcial: Partial<ScorecardDeProveedor> = {},
): ScorecardDeProveedor {
  return {
    proveedorId: PROVEEDOR,
    clase: "A",
    ordenes: 3,
    piezasPedidas: 30,
    piezasRecibidas: 28,
    puntualidad: 0.9,
    cumplimiento: 0.93,
    tasaDeDanos: 0.02,
    merma: 0.01,
    tolerancia: 0.03,
    precioVsLista: 0.05,
    score: 85,
    nivel: "VERDE",
    alertas: [],
    ...parcial,
  };
}
