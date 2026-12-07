import { ClipboardList, FileCheck, ShoppingBag } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoCompras: ManifiestoModulo = {
  id: "compras",
  nombre: "Compras",
  descripcion: "Requisiciones y órdenes de compra con su recepción.",
  icono: ShoppingBag,
  esencial: false,
  requiere: ["catalogos", "finanzas", "inventario"],
  navegacion: [
    {
      ruta: "/compras/requisiciones",
      etiqueta: "Requisiciones",
      icono: ClipboardList,
      permiso: "compras.requisiciones.ver",
    },
    {
      ruta: "/compras/ordenes",
      etiqueta: "Órdenes de compra",
      icono: FileCheck,
      permiso: "compras.ordenes.ver",
    },
  ],
  recursos: [
    {
      id: "requisiciones",
      etiqueta: "Requisiciones",
      acciones: ["ver", "crear", "editar", "aprobar"],
    },
    {
      id: "ordenes",
      etiqueta: "Órdenes de compra",
      acciones: ["ver", "crear", "editar", "recibir", "cancelar"],
    },
  ],
};
