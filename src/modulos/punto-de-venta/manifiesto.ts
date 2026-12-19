import { ArrowLeftRight, Scale, ScanBarcode, Store, Wallet } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Punto de venta (sub-plan 14 del catálogo 88, C8.2): cajas, mostrador con
 * báscula, venta rápida y balanceo entre tiendas. Requiere ventas e
 * inventario: cobra y factura con ventas y descuenta inventario (decisión 46
 * del paraguas). No importa nada de otros módulos (C1.10) y no tiene alertas,
 * tareas ni autorizaciones propias.
 */
export const manifiestoPuntoDeVenta: ManifiestoModulo = {
  id: "punto-de-venta",
  nombre: "Punto de venta",
  descripcion:
    "Cajas con apertura y corte, mostrador con báscula, venta rápida con escaneo y balanceo de mercancía entre tiendas.",
  icono: Store,
  area: "Ventas y CRM",
  esencial: false,
  requiere: ["ventas", "inventario"],
  soluciones: [
    "cajas",
    "pos-con-bascula",
    "punto-de-venta-rapido",
    "balanceo-entre-tiendas",
  ],
  navegacion: [
    {
      ruta: "/punto-de-venta/caja",
      etiqueta: "Caja",
      icono: Wallet,
      permiso: "punto-de-venta.caja.ver",
      solucion: "cajas",
    },
    {
      ruta: "/punto-de-venta/mostrador",
      etiqueta: "Mostrador",
      icono: Scale,
      permiso: "punto-de-venta.mostrador.ver",
      solucion: "pos-con-bascula",
    },
    {
      ruta: "/punto-de-venta/venta-rapida",
      etiqueta: "Venta rápida",
      icono: ScanBarcode,
      permiso: "punto-de-venta.venta-rapida.ver",
      solucion: "punto-de-venta-rapido",
    },
    {
      ruta: "/punto-de-venta/balanceo",
      etiqueta: "Balanceo entre tiendas",
      icono: ArrowLeftRight,
      permiso: "punto-de-venta.balanceo.ver",
      solucion: "balanceo-entre-tiendas",
    },
  ],
  recursos: [
    { id: "caja", etiqueta: "Caja", acciones: ["ver", "operar", "administrar"] },
    { id: "mostrador", etiqueta: "Mostrador", acciones: ["ver", "vender"] },
    { id: "venta-rapida", etiqueta: "Venta rápida", acciones: ["ver", "vender"] },
    {
      id: "balanceo",
      etiqueta: "Balanceo entre tiendas",
      acciones: ["ver", "traspasar"],
    },
  ],
};
