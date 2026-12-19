import { Library, PackageSearch, Tags, Truck, Users } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoCatalogos: ManifiestoModulo = {
  id: "catalogos",
  nombre: "Catálogos",
  descripcion:
    "Clientes, proveedores, productos y categorías compartidos por todos los módulos.",
  icono: Library,
  area: "Plataforma",
  esencial: true,
  requiere: [],
  soluciones: [],
  navegacion: [
    {
      ruta: "/catalogos/clientes",
      etiqueta: "Clientes",
      icono: Users,
      permiso: "catalogos.clientes.ver",
    },
    {
      ruta: "/catalogos/proveedores",
      etiqueta: "Proveedores",
      icono: Truck,
      permiso: "catalogos.proveedores.ver",
    },
    {
      ruta: "/catalogos/productos",
      etiqueta: "Productos y servicios",
      icono: PackageSearch,
      permiso: "catalogos.productos.ver",
    },
    {
      ruta: "/catalogos/categorias",
      etiqueta: "Categorías",
      icono: Tags,
      permiso: "catalogos.categorias.ver",
    },
  ],
  recursos: [
    {
      id: "clientes",
      etiqueta: "Clientes",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "proveedores",
      etiqueta: "Proveedores",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "productos",
      etiqueta: "Productos y servicios",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "categorias",
      etiqueta: "Categorías",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
  ],
};
