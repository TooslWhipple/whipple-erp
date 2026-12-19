import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { Categoria, Cliente, Producto, Proveedor } from "../dominio/tipos";
import {
  clientePublicoEnGeneral,
  semillaCategorias,
  semillaClientes,
  semillaProductos,
  semillaProveedores,
} from "./semillas";

/* Catálogos compartidos entre sucursales: ninguno es `porSucursal`. */

export const repoClientes: Repositorio<Cliente> = crearRepositorio<Cliente>({
  coleccion: "catalogos.clientes",
  etiqueta: "Clientes",
  prefijoId: "cli",
  semilla: (hoy) => [...semillaClientes(hoy), clientePublicoEnGeneral(hoy)],
  describir: (cliente) => `${cliente.nombre} (${cliente.rfc})`,
});

export const repoProveedores: Repositorio<Proveedor> = crearRepositorio<Proveedor>({
  coleccion: "catalogos.proveedores",
  etiqueta: "Proveedores",
  prefijoId: "prov",
  semilla: semillaProveedores,
  describir: (proveedor) => `${proveedor.nombre} (${proveedor.rfc})`,
});

export const repoProductos: Repositorio<Producto> = crearRepositorio<Producto>({
  coleccion: "catalogos.productos",
  etiqueta: "Productos y servicios",
  prefijoId: "prod",
  semilla: semillaProductos,
  describir: (producto) => `${producto.clave} ${producto.descripcion}`,
});

export const repoCategorias: Repositorio<Categoria> = crearRepositorio<Categoria>({
  coleccion: "catalogos.categorias",
  etiqueta: "Categorías",
  prefijoId: "cat",
  semilla: semillaCategorias,
  describir: (categoria) => categoria.nombre,
});
