import { ArrowRightLeft, Boxes, Package, Warehouse } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoInventario: ManifiestoModulo = {
  id: "inventario",
  nombre: "Inventario",
  descripcion: "Existencias, movimientos y almacenes por sucursal.",
  icono: Boxes,
  esencial: false,
  requiere: ["catalogos"],
  navegacion: [
    {
      ruta: "/inventario/existencias",
      etiqueta: "Existencias",
      icono: Package,
      permiso: "inventario.existencias.ver",
    },
    {
      ruta: "/inventario/movimientos",
      etiqueta: "Movimientos",
      icono: ArrowRightLeft,
      permiso: "inventario.movimientos.ver",
    },
    {
      ruta: "/inventario/almacenes",
      etiqueta: "Almacenes",
      icono: Warehouse,
      permiso: "inventario.almacenes.ver",
    },
  ],
  recursos: [
    { id: "existencias", etiqueta: "Existencias", acciones: ["ver"] },
    { id: "movimientos", etiqueta: "Movimientos", acciones: ["ver", "crear"] },
    { id: "almacenes", etiqueta: "Almacenes", acciones: ["ver", "crear", "editar"] },
  ],
};
