import {
  Boxes,
  ClipboardList,
  DoorOpen,
  LayoutDashboard,
  PackageX,
  Receipt,
  ScrollText,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Portales (sub-plan 10c del catálogo 88): vistas del mismo ERP para gente de
 * fuera, con otra sesión. Estrena el módulo con el portal de proveedores; las
 * demás soluciones del módulo entran como aporte, cada una en su carpeta y
 * con recursos de prefijo propio. `requiere` vacío: un paquete con el área
 * «Portales y clientes» no arrastra Compras, Inventario ni Finanzas; el
 * portal usa sus API sin requerirlas.
 */
export const manifiestoPortales: ManifiestoModulo = {
  id: "portales",
  nombre: "Portales",
  descripcion:
    "Vistas para proveedores y clientes dentro del mismo ERP: sus pedidos, facturas, cargos y estado de cuenta.",
  icono: DoorOpen,
  area: "Portales y clientes",
  esencial: false,
  requiere: [],
  soluciones: ["portal-de-proveedores"],
  navegacion: [
    {
      ruta: "/portales/proveedor",
      etiqueta: "Inicio",
      icono: LayoutDashboard,
      permiso: "portales.proveedor-inicio.ver",
      solucion: "portal-de-proveedores",
      grupo: "Proveedor",
    },
    {
      ruta: "/portales/proveedor/pedidos",
      etiqueta: "Pedidos",
      icono: ClipboardList,
      permiso: "portales.proveedor-pedidos.ver",
      solucion: "portal-de-proveedores",
      grupo: "Proveedor",
    },
    {
      ruta: "/portales/proveedor/danos",
      etiqueta: "Mercancía dañada",
      icono: PackageX,
      permiso: "portales.proveedor-danos.ver",
      solucion: "portal-de-proveedores",
      grupo: "Proveedor",
    },
    {
      ruta: "/portales/proveedor/catalogo",
      etiqueta: "Catálogo de artículos",
      icono: Boxes,
      permiso: "portales.proveedor-catalogo.ver",
      solucion: "portal-de-proveedores",
      grupo: "Proveedor",
    },
    {
      ruta: "/portales/proveedor/facturas",
      etiqueta: "Facturas",
      icono: Receipt,
      permiso: "portales.proveedor-facturas.ver",
      solucion: "portal-de-proveedores",
      grupo: "Proveedor",
    },
    {
      ruta: "/portales/proveedor/estado-de-cuenta",
      etiqueta: "Estados de cuenta",
      icono: ScrollText,
      permiso: "portales.proveedor-estado-de-cuenta.ver",
      solucion: "portal-de-proveedores",
      grupo: "Proveedor",
    },
  ],
  recursos: [
    {
      id: "proveedor-inicio",
      etiqueta: "Inicio del portal de proveedores",
      acciones: ["ver"],
    },
    {
      id: "proveedor-pedidos",
      etiqueta: "Pedidos del proveedor",
      acciones: ["ver", "avisar"],
    },
    {
      id: "proveedor-danos",
      etiqueta: "Mercancía dañada del proveedor",
      acciones: ["ver"],
    },
    {
      id: "proveedor-catalogo",
      etiqueta: "Catálogo de artículos del proveedor",
      acciones: ["ver"],
    },
    { id: "proveedor-facturas", etiqueta: "Facturas del proveedor", acciones: ["ver"] },
    {
      id: "proveedor-estado-de-cuenta",
      etiqueta: "Estado de cuenta del proveedor",
      acciones: ["ver"],
    },
  ],
};
