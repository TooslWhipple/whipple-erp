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

/**
 * El cliente del portal del cliente (`usr-018`, sub-plan 12b): el primero, por
 * id, que es titular de un contrato de local `VIGENTE` que factura
 * (`contratoFactura` de inmuebles, sub-plan 12), así siempre tiene rentas.
 * Se midió con `semillaContratos` y `CONTRATOS_QUE_FACTURAN`: es el titular de
 * `ctr-0110` (`suc-001`). Lo comprueba la prueba de esta semilla; la semilla
 * de espacios le da además una oficina rentada.
 */
export const ID_CLIENTE_DEMO_DEL_PORTAL = "cli-0002";

function momento(hoy: FechaISO): string {
  return `${hoy}T08:00:00`;
}

export function semillaEmpresas(hoy: FechaISO): Empresa[] {
  return [
    {
      id: "emp-001",
      razonSocial: "Grupo Demo, S.A. de C.V.",
      rfc: "GDE200115KJ4",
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

export interface DefinicionRol {
  id: string;
  nombre: string;
  descripcion: string;
  alcance: Rol["alcance"];
  rutaInicial: string;
  /**
   * Patrones de la decisión 16; `undefined` = todos los permisos (roles de sistema),
   * menos los de `sinPermisos`, que se quitan en cualquier caso.
   */
  patrones?: readonly string[];
  /** Permisos que se quitan aun cuando el rol tiene todos (o los de sus patrones). */
  sinPermisos?: readonly string[];
}

/**
 * Los tres permisos de Mi bandeja: todos los roles con patrones menos el
 * contratista, el proveedor, el operador de reparto, el cliente del portal, el
 * inversionista y el paciente.
 */
const BANDEJA: readonly string[] = [
  "bandeja.pendientes.ver",
  "bandeja.alertas.ver",
  "bandeja.autorizaciones.ver",
];

/**
 * Operación de mantenimiento: todo el módulo menos autorizar sobregiros y
 * editar presupuestos, para que quien pide un sobregiro no pueda autorizarlo.
 */
const OPERACION_MANTENIMIENTO: readonly string[] = [
  "mantenimiento.ordenes.ver",
  "mantenimiento.ordenes.crear",
  "mantenimiento.ordenes.editar",
  "mantenimiento.ordenes.avanzar",
  "mantenimiento.presupuestos.ver",
  "mantenimiento.sobregiros.ver",
  "mantenimiento.talleres.ver",
  "mantenimiento.talleres.operar",
  "mantenimiento.activos.ver",
  "mantenimiento.activos.crear",
  "mantenimiento.activos.editar",
  "mantenimiento.activos.avisar",
  "mantenimiento.renta.ver",
];

/**
 * Consulta de servicios contratados (sub-plan 16): ven servicios activos,
 * expedientes y riesgo económico sin crear servicios ni operar expedientes.
 */
const CONSULTA_DE_SERVICIOS: readonly string[] = [
  "proyectos.servicios.ver",
  "proyectos.expedientes.ver",
  "proyectos.riesgo.ver",
];

/**
 * Roles de la demo. Los patrones de módulos que aún no tienen manifiesto se
 * expanden a vacío hasta que el módulo exista. Se exporta para que la prueba
 * de la semilla lea los patrones crudos.
 */
export const ROLES: readonly DefinicionRol[] = [
  {
    id: "rol-director",
    nombre: "Director general",
    descripcion: "Ve y opera todo, en todas las sucursales.",
    alcance: "GLOBAL",
    rutaInicial: "/tablero",
    // El origen de las soluciones (sistema de origen) lo ve solo la Administradora.
    sinPermisos: ["administracion.catalogo.ver-origen"],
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
      ...BANDEJA,
      "inmuebles.plazas.ver",
      "inmuebles.precios.ver",
      "inmuebles.precios.editar",
      "inmuebles.precios.aprobar",
      "inmuebles.excepciones.ver",
      "inmuebles.excepciones.aplicar",
      "inmuebles.cotizaciones.ver",
      "inmuebles.contratos.ver",
      "mantenimiento.ordenes.ver",
      "mantenimiento.presupuestos.ver",
      "mantenimiento.presupuestos.editar",
      "mantenimiento.sobregiros.ver",
      "mantenimiento.sobregiros.autorizar",
      // Cobranza de rentas; las comisiones solo las ve (sub-plan 12).
      "inmuebles.rentas.ver",
      "inmuebles.rentas.operar",
      "inmuebles.comisiones.ver",
      // Consulta los costos logísticos de la importación (sub-plan 15).
      "comercio-exterior.costos.ver",
      // Gestión fiscal: anomalías de CFDI e IVA estimado (sub-plan 18b).
      "copiloto.fiscal.ver",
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
      ...BANDEJA,
      // Gestión fiscal: anomalías de CFDI e IVA estimado (sub-plan 18b).
      "copiloto.fiscal.ver",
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
      "finanzas.discrepancias.ver",
      "tablero.tablero.ver",
      ...BANDEJA,
      ...OPERACION_MANTENIMIENTO,
      "logistica.*",
      // Embarques, expedientes aduanales y costos de la importación (sub-plan 15).
      "comercio-exterior.*",
      // Su copiloto: desabasto, contenedores y pedidos detenidos (sub-plan 18).
      "copiloto.abasto.ver",
    ],
    // Pide las órdenes de compra sugeridas; las autorizan Dirección y Administración.
    // La entrega la marca el operador de reparto (sub-plan 11b).
    sinPermisos: ["inventario.reposicion.autorizar", "logistica.reparto.operar"],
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
      // Consulta licitaciones de venta y contratos marco; los opera Comercial (sub-plan 13b).
      "obra.licitaciones-de-venta.ver",
      "obra.contratos-marco.ver",
      "proyectos.proyectos.*",
      "catalogos.proveedores.ver",
      "catalogos.clientes.ver",
      "finanzas.cuentas-por-cobrar.ver",
      "finanzas.cuentas-por-pagar.ver",
      "tablero.tablero.ver",
      ...BANDEJA,
      "mapas.*",
      ...OPERACION_MANTENIMIENTO,
      ...CONSULTA_DE_SERVICIOS,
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
      ...BANDEJA,
      "mapas.operativo.ver",
      "mantenimiento.ordenes.ver",
      "mantenimiento.ordenes.crear",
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
      "catalogos.cliente-360.*",
      "catalogos.identidad.*",
      "finanzas.cuentas-por-cobrar.ver",
      "tablero.tablero.ver",
      "tablero.reportes.*",
      ...BANDEJA,
      "mapas.*",
      "inmuebles.mapa.ver",
      "inmuebles.plazas.ver",
      "inmuebles.plazas.editar",
      "inmuebles.precios.ver",
      "inmuebles.cotizaciones.ver",
      "inmuebles.cotizaciones.crear",
      "inmuebles.cotizaciones.editar",
      "inmuebles.excepciones.ver",
      "inmuebles.excepciones.solicitar",
      "inmuebles.contratos.ver",
      "inmuebles.contratos.generar",
      "inmuebles.contratos.firmar",
      "inmuebles.terrenos.ver",
      "inmuebles.terrenos.crear",
      "inmuebles.terrenos.editar",
      "inmuebles.lotes.ver",
      "inmuebles.lotes.operar",
      // Operación de plazas: configura comisiones y campañas (sub-plan 12).
      "inmuebles.tablero-de-plaza.ver",
      "inmuebles.casos.ver",
      "inmuebles.campanas.ver",
      "inmuebles.campanas.editar",
      "inmuebles.comisiones.ver",
      "inmuebles.comisiones.configurar",
      "logistica.*",
      // Espacios: plano, oficinas y recepción (sub-plan 12b).
      "espacios.*",
      // Licitaciones de venta y contratos marco: decide, escanea y liga (sub-plan 13b).
      "obra.licitaciones-de-venta.*",
      "obra.contratos-marco.*",
      // Punto de venta: cajas, mostrador, venta rápida y balanceo (sub-plan 14).
      "punto-de-venta.*",
      // Copiloto de ventas, también en el perfil Supervisor (sub-plan 18).
      "copiloto.comercial.ver",
      "copiloto.comercial.supervisar",
      // Centro de inteligencia: satisfacción y seguimiento de detractores (sub-plan 18b).
      "copiloto.inteligencia.ver",
      "copiloto.inteligencia.dar-seguimiento",
    ],
    // Supervisa y avisa al cliente; la entrega la marca el operador de reparto (sub-plan 11b).
    // El segundo nivel del descuento del cotizador es de Dirección (sub-plan 13).
    sinPermisos: ["logistica.reparto.operar", "ventas.cotizador.autorizar-direccion"],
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
      "ventas.agenda.ver",
      "ventas.agenda.completar",
      "ventas.avisos.ver",
      "ventas.avisos.editar",
      "ventas.avisos.enviar",
      "catalogos.clientes.ver",
      "catalogos.clientes.crear",
      "catalogos.productos.ver",
      "catalogos.cliente-360.ver",
      "catalogos.cliente-360.registrar",
      "tablero.tablero.ver",
      ...BANDEJA,
      "inmuebles.mapa.ver",
      "inmuebles.plazas.ver",
      "inmuebles.cotizaciones.ver",
      "inmuebles.cotizaciones.crear",
      "inmuebles.cotizaciones.editar",
      "inmuebles.excepciones.ver",
      "inmuebles.excepciones.solicitar",
      "inmuebles.contratos.ver",
      "inmuebles.terrenos.ver",
      "inmuebles.lotes.ver",
      // Operación de plazas: consulta, sin comisiones (sub-plan 12).
      "inmuebles.tablero-de-plaza.ver",
      "inmuebles.casos.ver",
      "inmuebles.campanas.ver",
      // Su ruta del día: verla, armarla, marcar visitas y pedir gasolina (sub-plan 11).
      "logistica.ruta-del-dia.*",
      // Su app de asesores: pedido, cobranza y cierre en ruta (sub-plan 11b).
      "logistica.asesores.*",
      // Cotizador, descuentos especiales, promociones y puntos: usa y consulta (sub-plan 13).
      "ventas.cotizador.ver",
      "ventas.cotizador.crear",
      "ventas.descuentos.ver",
      "ventas.descuentos.solicitar",
      "ventas.promociones.ver",
      "ventas.puntos.ver",
      // Copiloto de ventas, en el perfil Vendedor (sub-plan 18).
      "copiloto.comercial.ver",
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
  {
    id: "rol-mantenimiento",
    nombre: "Jefe de mantenimiento",
    descripcion: "Órdenes, talleres, activos y equipos en renta de su sucursal.",
    alcance: "SUCURSAL",
    rutaInicial: "/mantenimiento/ordenes",
    patrones: [
      ...OPERACION_MANTENIMIENTO,
      ...BANDEJA,
      // Atiende los casos de servicio a clientes y los escala (sub-plan 12).
      "inmuebles.casos.ver",
      "inmuebles.casos.crear",
      "inmuebles.casos.atender",
      ...CONSULTA_DE_SERVICIOS,
      // Ve la capacitación y las certificaciones por vencer de su gente, sin sueldos (sub-plan 16b).
      "personal.capacitacion.ver",
    ],
  },
  {
    id: "rol-proveedor",
    nombre: "Proveedor",
    descripcion:
      "Consulta en el portal sus pedidos, mercancía dañada, artículos, facturas y estado de cuenta, y avisa el estado de sus entregas.",
    alcance: "SUCURSAL",
    rutaInicial: "/portales/proveedor",
    patrones: [
      "portales.proveedor-inicio.ver",
      "portales.proveedor-pedidos.ver",
      "portales.proveedor-pedidos.avisar",
      "portales.proveedor-danos.ver",
      "portales.proveedor-catalogo.ver",
      "portales.proveedor-facturas.ver",
      "portales.proveedor-estado-de-cuenta.ver",
    ],
  },
  {
    id: "rol-operador-campo",
    nombre: "Operador de reparto",
    descripcion:
      "Recorre su ruta de reparto desde la app: evidencia, firma de recibido y entrega de cada parada.",
    alcance: "SUCURSAL",
    rutaInicial: "/logistica/reparto",
    patrones: ["logistica.reparto.ver", "logistica.reparto.operar"],
  },
  {
    id: "rol-cliente-portal",
    nombre: "Cliente",
    descripcion:
      "Ve en su app sus locales y oficinas, paga sus rentas por liga, consulta su estado de cuenta, reporta casos y reserva salas.",
    alcance: "SUCURSAL",
    rutaInicial: "/portales/cliente",
    patrones: [
      "portales.cliente-inicio.ver",
      "portales.cliente-rentas.ver",
      "portales.cliente-rentas.pagar",
      "portales.cliente-estado-de-cuenta.ver",
      "portales.cliente-casos.ver",
      "portales.cliente-casos.crear",
      "portales.cliente-salas.ver",
      "portales.cliente-salas.reservar",
    ],
  },
  {
    id: "rol-cajero",
    nombre: "Cajero",
    descripcion:
      "Abre y corta su caja, vende en el mostrador y en la venta rápida de su sucursal.",
    alcance: "SUCURSAL",
    rutaInicial: "/punto-de-venta/caja",
    // Sin dar de alta cajas ni balancear tiendas (sub-plan 14); con bandeja, como el personal interno.
    patrones: [
      "punto-de-venta.caja.ver",
      "punto-de-venta.caja.operar",
      "punto-de-venta.mostrador.*",
      "punto-de-venta.venta-rapida.*",
      ...BANDEJA,
    ],
  },
  {
    id: "rol-inversionista",
    nombre: "Inversionista",
    descripcion:
      "Ve en su portal sus fondos, sus movimientos de capital y sus estados de cuenta.",
    alcance: "SUCURSAL",
    rutaInicial: "/portales/inversionista",
    // Solo su portal y sin bandeja, como el proveedor y el cliente (sub-plan 20).
    patrones: [
      "portales.inversionista-inicio.ver",
      "portales.inversionista-movimientos.ver",
      "portales.inversionista-reportes.ver",
    ],
  },
  {
    id: "rol-paciente",
    nombre: "Paciente",
    descripcion:
      "Ve en su app sus citas y su tratamiento, agenda o cancela citas y registra sus tomas",
    alcance: "SUCURSAL",
    rutaInicial: "/portales/salud",
    // Solo su app y sin bandeja, como el inversionista (sub-plan 20b).
    patrones: [
      "portales.salud-inicio.ver",
      "portales.salud-citas.ver",
      "portales.salud-citas.agendar",
      "portales.salud-tratamiento.ver",
      "portales.salud-tratamiento.registrar",
    ],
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
      (definicion.patrones === undefined
        ? todos
        : expandirPatrones(definicion.patrones, MODULOS)
      ).filter((codigo) => !(definicion.sinPermisos ?? []).includes(codigo)),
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
  Partial<
    Pick<
      Usuario,
      "esVendedor" | "proveedorId" | "clienteId" | "inversionistaId" | "pacienteId"
    >
  >;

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
  {
    id: "usr-015",
    nombre: "Raúl Mendoza",
    cargo: "Jefe de mantenimiento",
    rolId: "rol-mantenimiento",
    sucursalId: "suc-001",
  },
  {
    id: "usr-016",
    nombre: "Fernando Lozano Garza",
    cargo: "Ejecutivo de cuenta de Aceros y Varillas Monterrey",
    rolId: "rol-proveedor",
    sucursalId: "suc-001",
    proveedorId: "prov-0004",
  },
  {
    id: "usr-017",
    nombre: "Óscar Ibarra Treviño",
    cargo: "Operador de reparto",
    rolId: "rol-operador-campo",
    sucursalId: "suc-001",
  },
  {
    id: "usr-018",
    nombre: "Lucía Garza Montemayor",
    cargo: "Arrendataria",
    rolId: "rol-cliente-portal",
    sucursalId: "suc-001",
    clienteId: ID_CLIENTE_DEMO_DEL_PORTAL,
  },
  {
    id: "usr-019",
    nombre: "Diana Robles Cantú",
    cargo: "Cajera",
    rolId: "rol-cajero",
    sucursalId: "suc-001",
  },
  {
    id: "usr-020",
    nombre: "Patricia Elizondo Garza",
    cargo: "Inversionista",
    rolId: "rol-inversionista",
    sucursalId: "suc-001",
    inversionistaId: "inv-0001",
  },
  {
    id: "usr-021",
    nombre: "Andrea Treviño Salinas",
    cargo: "Paciente",
    rolId: "rol-paciente",
    sucursalId: "suc-001",
    pacienteId: "pac-0001",
  },
];

/** "Alejandro Garza Treviño" -> "alejandro.garza@grupodemo.mx" (sin acentos). */
function correoDe(nombre: string): string {
  const [nombrePila, apellido] = normalizarBusqueda(nombre).split(" ");
  return `${nombrePila}.${apellido}@grupodemo.mx`;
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
