import { ArrowRightLeft, Boxes, Package, Warehouse } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoInventario: ManifiestoModulo = {
  id: "inventario",
  nombre: "Inventario",
  descripcion: "Existencias, movimientos y almacenes por sucursal.",
  icono: Boxes,
  area: "Compras e inventario",
  esencial: false,
  requiere: ["catalogos"],
  soluciones: ["inventario-y-almacenes"],
  navegacion: [
    {
      ruta: "/inventario/existencias",
      etiqueta: "Existencias",
      icono: Package,
      permiso: "inventario.existencias.ver",
      solucion: "inventario-y-almacenes",
    },
    {
      ruta: "/inventario/movimientos",
      etiqueta: "Movimientos",
      icono: ArrowRightLeft,
      permiso: "inventario.movimientos.ver",
      solucion: "inventario-y-almacenes",
    },
    {
      ruta: "/inventario/almacenes",
      etiqueta: "Almacenes",
      icono: Warehouse,
      permiso: "inventario.almacenes.ver",
      solucion: "inventario-y-almacenes",
    },
  ],
  recursos: [
    { id: "existencias", etiqueta: "Existencias", acciones: ["ver"] },
    { id: "movimientos", etiqueta: "Movimientos", acciones: ["ver", "crear"] },
    { id: "almacenes", etiqueta: "Almacenes", acciones: ["ver", "crear", "editar"] },
  ],
};
