import { MODULOS } from "@/modulos/registro";

import { normalizarBusqueda } from "../formato";
import { expandirPatrones, todosLosPermisos } from "../modulos/rutas";
import type { FechaISO } from "../tipos";
import { normalizarPermisos } from "./permisos";
import type { Empresa, Rol, Sucursal, Usuario } from "./tipos";

/*
 * Datos fijos de la sesión demo (contrato C7). Funciones puras: otros módulos
 * las usan en sus semillas sin leer repositorios.
 */

export const IDS_SUCURSALES_DEMO: readonly string[] = ["suc-001", "suc-002"];
export const IDS_VENDEDORES_DEMO: readonly string[] = [
  "usr-009",
  "usr-010",
  "usr-011",
  "usr-012",
];

function momento(hoy: FechaISO): string {
  return `${hoy}T08:00:00`;
}

export function semillaEmpresas(hoy: FechaISO): Empresa[] {
  return [
    {
      id: "emp-001",
      razonSocial: "Constructora Demo, S.A. de C.V.",
      rfc: "CDE200115AB3",
      regimenFiscal: "601 General de Ley Personas Morales",
      codigoPostal: "64000",
      activa: true,
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    },
  ];
}

export function semillaSucursales(hoy: FechaISO): Sucursal[] {
  const base = {
    empresaId: "emp-001",
    activa: true,
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  };
  return [
    {
      ...base,
      id: "suc-001",
      codigo: "MTY",
      nombre: "Matriz Monterrey",
      ciudad: "Monterrey",
    },
    {
      ...base,
      id: "suc-002",
      codigo: "GDL",
      nombre: "Sucursal Guadalajara",
      ciudad: "Guadalajara",
    },
  ];
}

interface DefinicionRol {
  id: string;
  nombre: string;
  descripcion: string;
  alcance: Rol["alcance"];
  rutaInicial: string;
  /** Patrones de la decisión 16; `undefined` = todos los permisos (roles de sistema). */
  patrones?: readonly string[];
}

const ROLES: readonly DefinicionRol[] = [
  {
    id: "rol-director",
    nombre: "Director general",
    descripcion: "Ve y opera todo, en todas las sucursales.",
    alcance: "GLOBAL",
    rutaInicial: "/tablero",
  },
  {
    id: "rol-admin",
    nombre: "Administrador",
    descripcion: "Configura usuarios, roles, marca y módulos; opera todo.",
    alcance: "GLOBAL",
    rutaInicial: "/administracion/usuarios",
  },
  {
    id: "rol-finanzas",
    nombre: "Finanzas",
    descripcion: "Cobranza, pagos, bancos y buzón SAT de su sucursal.",
    alcance: "SUCURSAL",
    rutaInicial: "/finanzas/cuentas-por-cobrar",
    patrones: [
      "finanzas.*",
      "catalogos.clientes.ver",
      "catalogos.clientes.crear",
      "catalogos.clientes.editar",
      "catalogos.proveedores.ver",
      "catalogos.proveedores.crear",
      "catalogos.proveedores.editar",
      "catalogos.categorias.ver",
      "catalogos.productos.ver",
      "proyectos.proyectos.ver",
      "contabilidad.estados-financieros.ver",
      "tablero.tablero.ver",
      "tablero.reportes.*",
    ],
  },
  {
    id: "rol-contador",
    nombre: "Contador",
    descripcion: "Contabilidad completa y consulta de finanzas y catálogos.",
    alcance: "SUCURSAL",
    rutaInicial: "/contabilidad/polizas",
    patrones: [
      "contabilidad.*",
      "finanzas.*.ver",
      "catalogos.*.ver",
      "proyectos.proyectos.ver",
      "tablero.tablero.ver",
      "tablero.reportes.*",
    ],
  },
  {
    id: "rol-compras",
    nombre: "Compras y almacén",
    descripcion: "Requisiciones, órdenes de compra e inventario.",
    alcance: "SUCURSAL",
    rutaInicial: "/compras/requisiciones",
    patrones: [
      "compras.*",
      "inventario.*",
      "catalogos.proveedores.ver",
      "catalogos.proveedores.crear",
      "catalogos.proveedores.editar",
      "catalogos.productos.*",
      "proyectos.proyectos.ver",
      "finanzas.cuentas-por-pagar.ver",
      "tablero.tablero.ver",
    ],
  },
  {
    id: "rol-control-obra",
    nombre: "Control de obra",
    descripcion: "Valida cortes, autoriza estimaciones y gestiona licitaciones.",
    alcance: "SUCURSAL",
    rutaInicial: "/obra",
    patrones: [
      "obra.control.ver",
      "obra.cortes.ver",
      "obra.cortes.validar",
      "obra.estimaciones.ver",
      "obra.estimaciones.autorizar",
      "obra.licitaciones.*",
      "proyectos.proyectos.*",
      "catalogos.proveedores.ver",
      "catalogos.clientes.ver",
      "finanzas.cuentas-por-cobrar.ver",
      "finanzas.cuentas-por-pagar.ver",
      "tablero.tablero.ver",
    ],
  },
  {
    id: "rol-residente",
    nombre: "Residente de obra",
    descripcion: "Captura cortes, registra estimaciones y pide material.",
    alcance: "SUCURSAL",
    rutaInicial: "/obra",
    patrones: [
      "obra.control.ver",
      "obra.cortes.ver",
      "obra.cortes.capturar",
      "obra.estimaciones.ver",
      "obra.estimaciones.registrar",
      "obra.licitaciones.ver",
      "proyectos.proyectos.ver",
      "compras.requisiciones.ver",
      "compras.requisiciones.crear",
      "inventario.existencias.ver",
    ],
  },
  {
    id: "rol-gerente-ventas",
    nombre: "Gerente comercial",
    descripcion: "Dirige al equipo de ventas, sus metas y su cartera de clientes.",
    alcance: "SUCURSAL",
    rutaInicial: "/ventas/vendedores",
    patrones: [
      "ventas.*",
      "catalogos.clientes.*",
      "catalogos.productos.ver",
      "finanzas.cuentas-por-cobrar.ver",
      "tablero.tablero.ver",
      "tablero.reportes.*",
    ],
  },
  {
    id: "rol-vendedor",
    nombre: "Vendedor",
    descripcion: "Prospecta, cotiza, levanta pedidos y factura.",
    alcance: "SUCURSAL",
    rutaInicial: "/ventas/prospectos",
    patrones: [
      "ventas.prospectos.*",
      "ventas.cotizaciones.*",
      "ventas.pedidos.ver",
      "ventas.pedidos.crear",
      "ventas.pedidos.editar",
      "ventas.facturas.ver",
      "ventas.facturas.emitir",
      "ventas.vendedores.ver",
      "ventas.solicitudes.*",
      "catalogos.clientes.ver",
      "catalogos.clientes.crear",
      "catalogos.productos.ver",
      "tablero.tablero.ver",
    ],
  },
  {
    id: "rol-contratista",
    nombre: "Contratista",
    descripcion: "Consulta y responde las licitaciones a las que lo invitan.",
    alcance: "SUCURSAL",
    rutaInicial: "/mis-licitaciones",
    patrones: ["obra.portal-contratista.*"],
  },
];

export function semillaRoles(hoy: FechaISO): Rol[] {
  const todos = todosLosPermisos(MODULOS);
  return ROLES.map((definicion) => ({
    id: definicion.id,
    nombre: definicion.nombre,
    descripcion: definicion.descripcion,
    alcance: definicion.alcance,
    deSistema: definicion.patrones === undefined,
    permisos: normalizarPermisos(
      definicion.patrones === undefined
        ? todos
        : expandirPatrones(definicion.patrones, MODULOS),
    ),
    rutaInicial: definicion.rutaInicial,
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));
}

type DefinicionUsuario = Pick<
  Usuario,
  "id" | "nombre" | "cargo" | "rolId" | "sucursalId"
> &
  Partial<Pick<Usuario, "esVendedor" | "proveedorId">>;

const USUARIOS: readonly DefinicionUsuario[] = [
  {
    id: "usr-001",
    nombre: "Alejandro Garza Treviño",
    cargo: "Director general",
    rolId: "rol-director",
    sucursalId: "suc-001",
  },
  {
    id: "usr-002",
    nombre: "Mariana Salinas Ortiz",
    cargo: "Administradora del sistema",
    rolId: "rol-admin",
    sucursalId: "suc-001",
  },
  {
    id: "usr-003",
    nombre: "Ricardo Elizondo Peña",
    cargo: "Gerente de finanzas",
    rolId: "rol-finanzas",
    sucursalId: "suc-001",
  },
  {
    id: "usr-004",
    nombre: "Paola Hernández Ruiz",
    cargo: "Analista de finanzas",
    rolId: "rol-finanzas",
    sucursalId: "suc-002",
  },
  {
    id: "usr-005",
    nombre: "Jorge Villarreal Cantú",
    cargo: "Contador general",
    rolId: "rol-contador",
    sucursalId: "suc-001",
  },
  {
    id: "usr-006",
    nombre: "Daniela Montemayor Ríos",
    cargo: "Jefa de compras y almacén",
    rolId: "rol-compras",
    sucursalId: "suc-001",
  },
  {
    id: "usr-007",
    nombre: "Héctor Cavazos Leal",
    cargo: "Coordinador de control de obra",
    rolId: "rol-control-obra",
    sucursalId: "suc-001",
  },
  {
    id: "usr-008",
    nombre: "Luis Fernando Ramos",
    cargo: "Residente de obra",
    rolId: "rol-residente",
    sucursalId: "suc-001",
  },
  {
    id: "usr-009",
    nombre: "Claudia Sepúlveda Garza",
    cargo: "Gerente comercial",
    rolId: "rol-gerente-ventas",
    sucursalId: "suc-001",
    esVendedor: true,
  },
  {
    id: "usr-010",
    nombre: "Andrés Medina Flores",
    cargo: "Ejecutivo de ventas",
    rolId: "rol-vendedor",
    sucursalId: "suc-001",
    esVendedor: true,
  },
  {
    id: "usr-011",
    nombre: "Sofía Castillo Rangel",
    cargo: "Ejecutiva de ventas",
    rolId: "rol-vendedor",
    sucursalId: "suc-001",
    esVendedor: true,
  },
  {
    id: "usr-012",
    nombre: "Diego Navarro Íñiguez",
    cargo: "Ejecutivo de ventas",
    rolId: "rol-vendedor",
    sucursalId: "suc-002",
    esVendedor: true,
  },
  {
    id: "usr-013",
    nombre: "Gabriela Orozco Lara",
    cargo: "Residente de obra",
    rolId: "rol-residente",
    sucursalId: "suc-002",
  },
  {
    id: "usr-014",
    nombre: "Martín Aguirre Solís",
    cargo: "Contratista de acabados",
    rolId: "rol-contratista",
    sucursalId: "suc-001",
    proveedorId: "prov-0001",
  },
];

/** "Alejandro Garza Treviño" -> "alejandro.garza@constructorademo.mx" (sin acentos). */
function correoDe(nombre: string): string {
  const [nombrePila, apellido] = normalizarBusqueda(nombre).split(" ");
  return `${nombrePila}.${apellido}@constructorademo.mx`;
}

export function semillaUsuarios(hoy: FechaISO): Usuario[] {
  return USUARIOS.map((definicion) => ({
    ...definicion,
    correo: correoDe(definicion.nombre),
    activo: true,
    esVendedor: definicion.esVendedor ?? false,
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));
}
