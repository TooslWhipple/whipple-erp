import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { puede } from "@/nucleo/sesion/permisos";
import type { Rol } from "@/nucleo/sesion/tipos";

import {
  reporteAntiguedadCobrar,
  reporteAvanceProyectos,
  reporteComprasPorProveedor,
  reporteExistenciasValorizadas,
  reporteFlujoMensual,
  reporteOcupacionSemanalPlazas,
  reportePagarPorProveedor,
  reportePedidosSinFacturar,
  reporteResultadoPorProyecto,
  reporteVentasPorCliente,
  reporteVentasPorVendedor,
} from "./calculos";
import type { DefinicionReporte, GrupoReporte } from "./tipos";

/** Permiso para descargar un reporte en CSV. */
export const PERMISO_EXPORTAR = "tablero.reportes.exportar";

/** Orden y nombre de los grupos de la lista de reportes. */
export const GRUPOS_REPORTE: readonly { id: GrupoReporte; etiqueta: string }[] = [
  { id: "finanzas", etiqueta: "Finanzas" },
  { id: "obra", etiqueta: "Control de obra" },
  { id: "contabilidad", etiqueta: "Contabilidad" },
  { id: "ventas", etiqueta: "Ventas" },
  { id: "compras", etiqueta: "Compras" },
  { id: "inventario", etiqueta: "Inventario" },
  { id: "inmuebles", etiqueta: "Inmobiliario" },
];

/**
 * Catálogo declarativo de reportes (decisión 4): agregar uno es agregar una
 * entrada. Cada uno declara los módulos que deben estar encendidos y el
 * permiso `ver` de su pantalla de origen.
 */
export const REPORTES: readonly DefinicionReporte[] = [
  {
    id: "antiguedad-cobrar",
    grupo: "finanzas",
    modulos: ["finanzas"],
    permiso: "finanzas.cuentas-por-cobrar.ver",
    origen: { ruta: "/finanzas/cuentas-por-cobrar", pantalla: "Cuentas por cobrar" },
    titulo: "Antigüedad de cuentas por cobrar",
    descripcion: "Saldo pendiente de clientes por días de atraso, a hoy y en MXN.",
    usaPeriodo: false,
    necesita: ["cobrar"],
    calcular: (datos) => reporteAntiguedadCobrar(datos),
  },
  {
    id: "pagar-por-proveedor",
    grupo: "finanzas",
    modulos: ["finanzas"],
    permiso: "finanzas.cuentas-por-pagar.ver",
    origen: { ruta: "/finanzas/cuentas-por-pagar", pantalla: "Cuentas por pagar" },
    titulo: "Cuentas por pagar por proveedor",
    descripcion: "Saldo y vencido con cada proveedor, a hoy y en MXN.",
    usaPeriodo: false,
    necesita: ["pagar"],
    calcular: (datos) => reportePagarPorProveedor(datos),
  },
  {
    id: "flujo-mensual",
    grupo: "finanzas",
    modulos: ["finanzas"],
    permiso: "finanzas.pagos.ver",
    origen: { ruta: "/finanzas/pagos", pantalla: "Pagos y cobros" },
    titulo: "Flujo de efectivo por mes",
    descripcion: "Cobrado contra pagado de cada mes del periodo, en MXN.",
    usaPeriodo: true,
    necesita: ["pagos", "cobrar", "pagar"],
    calcular: reporteFlujoMensual,
  },
  {
    id: "avance-proyectos",
    grupo: "obra",
    modulos: ["obra"],
    permiso: "obra.control.ver",
    origen: { ruta: "/obra", pantalla: "Control de obra" },
    titulo: "Avance de proyectos",
    descripcion:
      "Avance planeado contra físico, SPI, CPI y semáforo de cada obra, a hoy.",
    usaPeriodo: false,
    necesita: ["proyectos", "contratos", "cortes", "estimaciones"],
    calcular: (datos) => reporteAvanceProyectos(datos),
  },
  {
    id: "resultado-por-proyecto",
    grupo: "contabilidad",
    modulos: ["contabilidad", "proyectos"],
    permiso: "contabilidad.estados-financieros.ver",
    origen: {
      ruta: "/contabilidad/estados-financieros",
      pantalla: "Estados financieros",
    },
    titulo: "Resultado por proyecto",
    descripcion:
      "Ingreso, egreso y utilidad sin IVA de cada proyecto con cuentas en el periodo.",
    usaPeriodo: true,
    necesita: ["proyectos", "cobrar", "pagar", "categorias"],
    calcular: reporteResultadoPorProyecto,
  },
  {
    id: "ventas-por-vendedor",
    grupo: "ventas",
    modulos: ["ventas"],
    solucion: "ventas-y-crm",
    permiso: "ventas.vendedores.ver-equipo",
    origen: { ruta: "/ventas/vendedores", pantalla: "Vendedores y metas" },
    titulo: "Ventas por vendedor",
    descripcion: "Venta facturada con IVA de cada vendedor en el periodo.",
    usaPeriodo: true,
    necesita: ["facturas", "historicas"],
    calcular: reporteVentasPorVendedor,
  },
  {
    id: "ventas-por-cliente",
    grupo: "ventas",
    modulos: ["ventas"],
    solucion: "ventas-y-crm",
    permiso: "ventas.vendedores.ver-equipo",
    origen: { ruta: "/ventas/vendedores", pantalla: "Vendedores y metas" },
    titulo: "Ventas por cliente",
    descripcion: "Facturación y pedidos de cada cliente en el periodo, con su variación.",
    usaPeriodo: true,
    necesita: ["facturas", "pedidos", "historicas"],
    calcular: reporteVentasPorCliente,
  },
  {
    id: "pedidos-sin-facturar",
    grupo: "ventas",
    modulos: ["ventas"],
    solucion: "ventas-y-crm",
    permiso: "ventas.pedidos.ver",
    origen: { ruta: "/ventas/pedidos", pantalla: "Pedidos" },
    titulo: "Pedidos sin facturar",
    descripcion: "Pedidos abiertos a hoy, del más antiguo al más reciente.",
    usaPeriodo: false,
    necesita: ["pedidos"],
    calcular: (datos) => reportePedidosSinFacturar(datos),
  },
  {
    id: "compras-por-proveedor",
    grupo: "compras",
    modulos: ["compras"],
    permiso: "compras.ordenes.ver",
    origen: { ruta: "/compras/ordenes", pantalla: "Órdenes de compra" },
    titulo: "Compras por proveedor",
    descripcion:
      "Órdenes de compra con IVA de cada proveedor en el periodo, sin canceladas.",
    usaPeriodo: true,
    necesita: ["ordenes"],
    calcular: reporteComprasPorProveedor,
  },
  {
    id: "existencias-valorizadas",
    grupo: "inventario",
    modulos: ["inventario"],
    permiso: "inventario.existencias.ver",
    origen: { ruta: "/inventario/existencias", pantalla: "Existencias" },
    titulo: "Existencias valorizadas",
    descripcion: "Existencia de cada producto por almacén, a costo promedio, a hoy.",
    usaPeriodo: false,
    necesita: ["movimientos", "productos", "almacenes"],
    calcular: (datos) => reporteExistenciasValorizadas(datos),
  },
  {
    id: "ocupacion-semanal-plazas",
    grupo: "inmuebles",
    modulos: ["inmuebles"],
    solucion: "erp-de-plazas",
    permiso: "inmuebles.tablero-de-plaza.ver",
    origen: { ruta: "/inmuebles/tablero-de-plaza", pantalla: "Tablero de plaza" },
    titulo: "Ocupación semanal de plazas",
    descripcion:
      "Ocupación, vacantes y contratos por vencer de cada plaza en operación, a hoy.",
    usaPeriodo: false,
    necesita: ["plazas", "locales", "contratosDeRenta"],
    calcular: (datos) => reporteOcupacionSemanalPlazas(datos),
  },
];

/**
 * Si el reporte se puede calcular con lo que está prendido: sus módulos
 * encendidos y, con `soluciones`, la solución que declare (los de ventas,
 * `ventas-y-crm`). No mira el rol: lo usan también los reportes programados.
 */
export function reporteDisponible(
  reporte: Pick<DefinicionReporte, "modulos" | "solucion">,
  activos: readonly IdModulo[],
  soluciones?: readonly IdSolucion[],
): boolean {
  return (
    reporte.modulos.every((modulo) => activos.includes(modulo)) &&
    (soluciones === undefined ||
      reporte.solucion === undefined ||
      soluciones.includes(reporte.solucion))
  );
}

/**
 * Reportes que se listan: disponibles con lo que está prendido y con el
 * permiso de su pantalla. Sin `soluciones` se comporta como antes.
 */
export function reportesVisibles(
  activos: readonly IdModulo[],
  rol: Pick<Rol, "permisos"> | undefined,
  soluciones?: readonly IdSolucion[],
): DefinicionReporte[] {
  return REPORTES.filter(
    (reporte) =>
      reporteDisponible(reporte, activos, soluciones) && puede(rol, reporte.permiso),
  );
}
