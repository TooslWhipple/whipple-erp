import {
  Blocks,
  Building,
  KeyRound,
  Palette,
  ScrollText,
  Settings,
  UserCog,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoAdministracion: ManifiestoModulo = {
  id: "administracion",
  nombre: "Administración",
  descripcion: "Usuarios, roles, empresas, bitácora, marca y módulos.",
  icono: Settings,
  esencial: true,
  requiere: [],
  navegacion: [
    {
      ruta: "/administracion/usuarios",
      etiqueta: "Usuarios",
      icono: UserCog,
      permiso: "administracion.usuarios.ver",
    },
    {
      ruta: "/administracion/roles",
      etiqueta: "Roles y permisos",
      icono: KeyRound,
      permiso: "administracion.roles.ver",
    },
    {
      ruta: "/administracion/empresas",
      etiqueta: "Empresas y sucursales",
      icono: Building,
      permiso: "administracion.empresas.ver",
    },
    {
      ruta: "/administracion/bitacora",
      etiqueta: "Bitácora",
      icono: ScrollText,
      permiso: "administracion.bitacora.ver",
    },
    {
      ruta: "/administracion/marca",
      etiqueta: "Marca",
      icono: Palette,
      permiso: "administracion.marca.ver",
    },
    {
      ruta: "/administracion/modulos",
      etiqueta: "Módulos y datos",
      icono: Blocks,
      permiso: "administracion.modulos.ver",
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
    { id: "modulos", etiqueta: "Módulos y datos", acciones: ["ver", "editar"] },
  ],
};
