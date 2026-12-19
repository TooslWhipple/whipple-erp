import type { SeguimientoDePedido } from "./pedidos";
import type { OrdenCompra } from "./tipos";

/** Constructores de datos mínimos para las pruebas del abasto en compras (sub-plan 10b). */

const MOMENTO = "2026-12-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Orden emitida al proveedor `prov-1`: una partida de 10 piezas a 100, sin recibir. */
export function unaOrden(parcial: Partial<OrdenCompra> = {}): OrdenCompra {
  return {
    ...BASE,
    id: "ord-1",
    folio: "OC-2026-0001",
    proveedorId: "prov-1",
    almacenId: "alm-1",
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
    ...parcial,
  };
}

/** Seguimiento en tránsito de `ord-1`, comprometido y estimado para el 10 de diciembre. */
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
