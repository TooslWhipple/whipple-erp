import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";

import type { LineaDelCotizador, ProductoDelCotizador } from "./cotizador";
import type { PartidaVenta, Pedido } from "./tipos";

/** Constructores de datos mínimos para las pruebas del dominio comercial de ventas. */

const MOMENTO = "2026-12-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Producto inventariable en pesos: lista 1,000 y costo 700 (margen de 30%). */
export function unProducto(
  parcial: Partial<ProductoDelCotizador> = {},
): ProductoDelCotizador {
  return {
    id: "prod-1",
    clave: "MAT-1",
    descripcion: "Cemento gris, saco de 50 kg",
    unidad: "PZA",
    precioVenta: 1_000,
    costo: 700,
    moneda: "MXN",
    tasaIva: 0.16,
    inventariable: true,
    ...parcial,
  };
}

/** Línea del cotizador de una pieza del producto dado. */
export function unaLinea(
  producto: ProductoDelCotizador = unProducto(),
  cantidad = 1,
  precioLista?: number,
): LineaDelCotizador {
  return {
    producto,
    cantidad,
    ...(precioLista === undefined ? {} : { precioLista }),
  };
}

/** Partida de venta de 4 piezas a 100, sin descuento. */
export function unaPartida(parcial: Partial<PartidaVenta> = {}): PartidaVenta {
  return {
    productoId: "prod-1",
    descripcion: "Cemento gris, saco de 50 kg",
    cantidad: 4,
    unidad: "PZA",
    precioUnitario: 100,
    descuento: 0,
    ...parcial,
  };
}

/** Pedido abierto `ped-1` con dos partidas de 4 piezas a 100. */
export function unPedido(parcial: Partial<Pedido> = {}): Pedido {
  return {
    ...BASE,
    id: "ped-1",
    folio: "PED-2026-0001",
    fecha: "2026-12-01",
    vendedorId: "usr-010",
    clienteId: "cli-1",
    partidas: [
      unaPartida(),
      unaPartida({ productoId: "prod-2", descripcion: "Varilla" }),
    ],
    tasaIva: 0.16,
    subtotal: 800,
    descuento: 0,
    iva: 128,
    total: 928,
    estado: "ABIERTO",
    ...parcial,
  };
}

/** Autorización pendiente del tipo y origen dados, con un paso. */
export function unaAutorizacion(parcial: Partial<Autorizacion> = {}): Autorizacion {
  return {
    ...BASE,
    id: "aut-1",
    folio: "AUT-2026-0001",
    tipo: "ventas.descuento-especial",
    titulo: "Descuento",
    detalle: "",
    importe: 100,
    origen: { id: "sdd-1", ruta: "/ventas/descuentos?id=sdd-1", etiqueta: "SDD" },
    solicitadaPor: "usr-010",
    motivo: "Prueba",
    pasos: [{ permiso: "ventas.descuentos.autorizar", etiqueta: "Gerente comercial" }],
    estado: "PENDIENTE",
    ...parcial,
  };
}
