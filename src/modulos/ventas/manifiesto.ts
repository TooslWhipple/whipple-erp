import {
  FileText,
  MessageSquareText,
  ReceiptText,
  ShoppingCart,
  Target,
  TrendingUp,
  UserPlus,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoVentas: ManifiestoModulo = {
  id: "ventas",
  nombre: "Ventas",
  descripcion: "Prospectos, cotizaciones, pedidos, facturación y metas de vendedores.",
  icono: TrendingUp,
  esencial: false,
  requiere: ["catalogos", "finanzas"],
  navegacion: [
    {
      ruta: "/ventas/prospectos",
      etiqueta: "Prospectos",
      icono: UserPlus,
      permiso: "ventas.prospectos.ver",
    },
    {
      ruta: "/ventas/cotizaciones",
      etiqueta: "Cotizaciones",
      icono: FileText,
      permiso: "ventas.cotizaciones.ver",
    },
    {
      ruta: "/ventas/pedidos",
      etiqueta: "Pedidos",
      icono: ShoppingCart,
      permiso: "ventas.pedidos.ver",
    },
    {
      ruta: "/ventas/facturas",
      etiqueta: "Facturación",
      icono: ReceiptText,
      permiso: "ventas.facturas.ver",
    },
    {
      ruta: "/ventas/vendedores",
      etiqueta: "Vendedores y metas",
      icono: Target,
      permiso: "ventas.vendedores.ver",
    },
    {
      ruta: "/ventas/solicitudes",
      etiqueta: "Solicitudes de cliente",
      icono: MessageSquareText,
      permiso: "ventas.solicitudes.ver",
    },
  ],
  recursos: [
    {
      id: "prospectos",
      etiqueta: "Prospectos",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "cotizaciones",
      etiqueta: "Cotizaciones",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "pedidos",
      etiqueta: "Pedidos",
      acciones: ["ver", "crear", "editar", "cancelar"],
    },
    { id: "facturas", etiqueta: "Facturación", acciones: ["ver", "emitir", "cancelar"] },
    {
      id: "vendedores",
      etiqueta: "Vendedores y metas",
      acciones: ["ver", "ver-equipo", "editar-metas"],
    },
    {
      id: "solicitudes",
      etiqueta: "Solicitudes de cliente",
      acciones: ["ver", "cotizar"],
    },
  ],
};
