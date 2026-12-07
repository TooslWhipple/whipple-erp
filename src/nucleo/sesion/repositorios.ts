import { crearRepositorio, type Repositorio } from "../datos/repositorio";
import {
  semillaEmpresas,
  semillaRoles,
  semillaSucursales,
  semillaUsuarios,
} from "./semilla";
import type { Empresa, Rol, Sucursal, Usuario } from "./tipos";

export const repoEmpresas: Repositorio<Empresa> = crearRepositorio<Empresa>({
  coleccion: "nucleo.empresas",
  etiqueta: "Empresas",
  prefijoId: "emp",
  esencial: true,
  semilla: semillaEmpresas,
  describir: (empresa) => empresa.razonSocial,
});

export const repoSucursales: Repositorio<Sucursal> = crearRepositorio<Sucursal>({
  coleccion: "nucleo.sucursales",
  etiqueta: "Sucursales",
  prefijoId: "suc",
  esencial: true,
  semilla: semillaSucursales,
  describir: (sucursal) => `${sucursal.nombre} (${sucursal.codigo})`,
});

export const repoRoles: Repositorio<Rol> = crearRepositorio<Rol>({
  coleccion: "nucleo.roles",
  etiqueta: "Roles",
  prefijoId: "rol",
  esencial: true,
  semilla: semillaRoles,
  describir: (rol) => rol.nombre,
});

export const repoUsuarios: Repositorio<Usuario> = crearRepositorio<Usuario>({
  coleccion: "nucleo.usuarios",
  etiqueta: "Usuarios",
  prefijoId: "usr",
  esencial: true,
  semilla: semillaUsuarios,
  describir: (usuario) => usuario.nombre,
});
