import type { Cliente, Producto } from "@/modulos/catalogos";
import type { Almacen } from "@/modulos/inventario";
import type { Usuario } from "@/nucleo/sesion/tipos";

import type {
  Caja,
  MovimientoDeCaja,
  PesoDeProducto,
  SesionDeCaja,
  TraspasoEntreSucursales,
} from "./tipos";

/** Constructores de datos mínimos para las pruebas del punto de venta. */

const MOMENTO = "2026-12-07T09:00:00-06:00";

const BASE = { creadoEn: MOMENTO, actualizadoEn: MOMENTO };

export function unaCaja(parcial: Partial<Caja> = {}): Caja {
  return {
    ...BASE,
    id: "caja-1",
    sucursalId: "suc-001",
    nombre: "Caja 1",
    limiteDeEfectivo: 20_000,
    ...parcial,
  };
}

/** Sesión abierta con fondo de 1 500 a 17.6 pesos por dólar. */
export function unaSesion(parcial: Partial<SesionDeCaja> = {}): SesionDeCaja {
  return {
    ...BASE,
    id: "ses-1",
    sucursalId: "suc-001",
    cajaId: "caja-1",
    cajeroId: "usr-019",
    fecha: "2026-12-07",
    fondoInicial: 1_500,
    tipoCambio: 17.6,
    estado: "ABIERTA",
    abiertaEn: MOMENTO,
    ...parcial,
  };
}

/** Venta de 100 en efectivo de la sesión `ses-1`. */
export function unMovimientoDeCaja(
  parcial: Partial<MovimientoDeCaja> = {},
): MovimientoDeCaja {
  return {
    ...BASE,
    id: "mca-1",
    sucursalId: "suc-001",
    sesionId: "ses-1",
    tipo: "VENTA",
    forma: "EFECTIVO",
    monto: 100,
    referencia: "VM-2026-0001",
    registradoEn: MOMENTO,
    registradoPor: "usr-019",
    ...parcial,
  };
}

export function unPeso(parcial: Partial<PesoDeProducto> = {}): PesoDeProducto {
  return { ...BASE, id: "pes-1", productoId: "prod-1", kgPorPieza: 1, ...parcial };
}

/** Traspaso de 10 piezas de la Matriz a Guadalajara, en tránsito. */
export function unTraspaso(
  parcial: Partial<TraspasoEntreSucursales> = {},
): TraspasoEntreSucursales {
  return {
    ...BASE,
    id: "tsu-1",
    folio: "TSU-2026-0001",
    productoId: "prod-1",
    cantidad: 10,
    costoUnitario: 50,
    sucursalOrigenId: "suc-001",
    sucursalDestinoId: "suc-002",
    almacenOrigenId: "alm-1",
    almacenDestinoId: "alm-2",
    estado: "EN_TRANSITO",
    enviadoEn: MOMENTO,
    enviadoPor: "usr-009",
    ...parcial,
  };
}

/** Producto inventariable de 100 pesos por pieza. */
export function unProducto(parcial: Partial<Producto> = {}): Producto {
  return {
    ...BASE,
    id: "prod-1",
    clave: "PROD-1",
    descripcion: "Cemento gris, saco de 50 kg",
    tipo: "PRODUCTO",
    unidad: "PZA",
    precioVenta: 100,
    costo: 70,
    moneda: "MXN",
    tasaIva: 0.16,
    inventariable: true,
    activo: true,
    ...parcial,
  };
}

export function unAlmacen(parcial: Partial<Almacen> = {}): Almacen {
  return {
    ...BASE,
    id: "alm-1",
    sucursalId: "suc-001",
    clave: "ALM-MTY-01",
    nombre: "Almacén general",
    ubicacion: "Monterrey",
    activo: true,
    ...parcial,
  };
}

export function unUsuario(parcial: Partial<Usuario> = {}): Usuario {
  return {
    ...BASE,
    id: "usr-1",
    nombre: "Vendedor",
    correo: "vendedor@grupodemo.mx",
    cargo: "Vendedor",
    rolId: "rol-vendedor",
    sucursalId: "suc-001",
    activo: true,
    esVendedor: true,
    ...parcial,
  };
}

export function unCliente(parcial: Partial<Cliente> = {}): Cliente {
  return {
    ...BASE,
    id: "cli-1",
    nombre: "Constructora del Norte",
    rfc: "CNO010101AB1",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
    ...parcial,
  };
}
