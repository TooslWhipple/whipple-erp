import {
  Blocks,
  Building,
  Database,
  KeyRound,
  Palette,
  Route,
  ScrollText,
  Settings,
  UserCog,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoAdministracion: ManifiestoModulo = {
  id: "administracion",
  nombre: "Administración",
  descripcion:
    "Usuarios, roles, empresas, bitácora, marca, soluciones y datos de la demo.",
  icono: Settings,
  area: "Plataforma",
  esencial: true,
  requiere: [],
  soluciones: ["administracion-y-roles"],
  navegacion: [
    {
      ruta: "/administracion/usuarios",
      etiqueta: "Usuarios",
      icono: UserCog,
      permiso: "administracion.usuarios.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/roles",
      etiqueta: "Roles y permisos",
      icono: KeyRound,
      permiso: "administracion.roles.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/empresas",
      etiqueta: "Empresas y sucursales",
      icono: Building,
      permiso: "administracion.empresas.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/bitacora",
      etiqueta: "Bitácora",
      icono: ScrollText,
      permiso: "administracion.bitacora.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/marca",
      etiqueta: "Marca",
      icono: Palette,
      permiso: "administracion.marca.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/catalogo",
      etiqueta: "Catálogo de soluciones",
      icono: Blocks,
      permiso: "administracion.catalogo.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/modulos",
      etiqueta: "Datos de la demo",
      icono: Database,
      permiso: "administracion.modulos.ver",
      solucion: "administracion-y-roles",
    },
    {
      ruta: "/administracion/recorrido-de-demo",
      etiqueta: "Recorrido de demo",
      icono: Route,
      permiso: "administracion.recorrido.ver",
      solucion: "administracion-y-roles",
    },
  ],
  recursos: [
    {
      id: "usuarios",
      etiqueta: "Usuarios",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "roles",
      etiqueta: "Roles y permisos",
      acciones: ["ver", "crear", "editar", "eliminar"],
    },
    {
      id: "empresas",
      etiqueta: "Empresas y sucursales",
      acciones: ["ver", "crear", "editar"],
    },
    { id: "bitacora", etiqueta: "Bitácora", acciones: ["ver"] },
    { id: "marca", etiqueta: "Marca", acciones: ["ver", "editar"] },
    {
      id: "catalogo",
      etiqueta: "Catálogo de soluciones",
      acciones: ["ver", "editar", "ver-origen"],
    },
    { id: "modulos", etiqueta: "Datos de la demo", acciones: ["ver", "editar"] },
    { id: "recorrido", etiqueta: "Recorrido de demo", acciones: ["ver"] },
    // Sin pantalla propia: abre los portales externos como cualquiera de sus titulares.
    {
      id: "vista-de-portales",
      etiqueta: "Ver los portales como su titular",
      acciones: ["ver"],
    },
  ],
};
