import type { Categoria } from "@/modulos/catalogos";
import { estadoDeOrden, importePorRecibir, type OrdenCompra } from "@/modulos/compras";
import {
  estadoDeResultados,
  type CuentaContable,
  type EstadoDeResultados,
  type Poliza,
} from "@/modulos/contabilidad";
import {
  antiguedadSaldos,
  kpisCartera,
  type CuentaPorCobrar,
  type CuentaPorPagar,
  type KpisCartera,
  type Pago,
  type RangoAntiguedad,
} from "@/modulos/finanzas";
import { valorDeInventario, type MovimientoInventario } from "@/modulos/inventario";
import {
  indicadoresObra,
  resumenFinanciero,
  semaforoDeObra,
  type ContratoObra,
  type CorteSemanal,
  type Estimacion,
  type Semaforo,
} from "@/modulos/obra";
import {
  presupuestoTotal,
  valorContratado,
  type EstadoProyecto,
  type Proyecto,
} from "@/modulos/proyectos";
import { MODULOS } from "@/modulos/registro";
import {
  clientesPrincipales,
  metaDelEquipo,
  pedidosSinFacturar,
  resumenDeVentas,
  ritmoContraMeta,
  ventasPorMes,
  type FacturaVenta,
  type MetaVendedor,
  type Pedido,
  type PedidoSinFacturar,
  type VentaHistorica,
} from "@/modulos/ventas";
import { sumar } from "@/nucleo/dinero";
import { anioDe, finDeMes, inicioDeMes, mesDe, sumarMeses } from "@/nucleo/fechas";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { puede } from "@/nucleo/sesion/permisos";
import type { Rol, Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO, Moneda } from "@/nucleo/tipos";

/*
 * Vista-modelo del tablero directivo. Solo agrega: cada cifra sale de la
 * función de dominio del módulo dueño (decisión 2 del sub-plan), para que
 * coincida con su pantalla de origen. Lo que se calcula aquí:
 * - el flujo por mes y el margen de Contabilidad (cálculos propios del plan);
 * - el porcentaje ejercido contra presupuesto de Proyectos;
 * - réplicas forzadas por C1.3, porque el dueño no exporta la regla desde su
 *   `index.ts`: el conteo de órdenes abiertas (`kpisOrdenes.abiertas` de
 *   compras), el importe sin facturar (`kpisPedidos.porFacturar` de ventas) y
 *   las etiquetas del semáforo (`ETIQUETA_SEMAFORO` de obra). Si el dueño
 *   cambia su regla, esta copia se cambia con ella.
 */

type RolDeSesion = Pick<Rol, "permisos"> | undefined;

/** Permisos `ver` de las pantallas de origen de cada sección (contrato C3). */
export const PERMISOS_TABLERO = {
  porCobrar: "finanzas.cuentas-por-cobrar.ver",
  porPagar: "finanzas.cuentas-por-pagar.ver",
  pagos: "finanzas.pagos.ver",
  proyectos: "proyectos.proyectos.ver",
  obra: "obra.control.ver",
  ventasEquipo: "ventas.vendedores.ver-equipo",
  vendedores: "ventas.vendedores.ver",
  pedidos: "ventas.pedidos.ver",
  ordenes: "compras.ordenes.ver",
  existencias: "inventario.existencias.ver",
  estadosFinancieros: "contabilidad.estados-financieros.ver",
  modulos: "administracion.catalogo.ver",
  roles: "administracion.roles.ver",
} as const;

/** Rutas de las pantallas a las que enlazan las tarjetas. */
export const RUTAS_TABLERO = {
  porCobrar: "/finanzas/cuentas-por-cobrar",
  porPagar: "/finanzas/cuentas-por-pagar",
  pagos: "/finanzas/pagos",
  proyectos: "/proyectos",
  obra: "/obra",
  vendedores: "/ventas/vendedores",
  pedidos: "/ventas/pedidos",
  ordenes: "/compras/ordenes",
  existencias: "/inventario/existencias",
  estadosFinancieros: "/contabilidad/estados-financieros",
  modulos: "/administracion/catalogo",
  roles: "/administracion/roles",
} as const;

/* ------------------------------------------------------------- visibilidad */

/** Qué secciones (y qué partes de ellas) se pintan; `null` es que la sección no va. */
export interface SeccionesTablero {
  finanzas: { porPagar: boolean; flujo: boolean } | null;
  proyectos: { obra: boolean; ejercido: boolean } | null;
  ventas: boolean;
  operacion: { compras: boolean; inventario: boolean } | null;
  contabilidad: boolean;
}

/**
 * Secciones del tablero según los módulos encendidos y los permisos del rol
 * (decisión 1): cada una exige su módulo y el `ver` de su pantalla de origen.
 * Con `soluciones`, la de Ventas exige además `ventas-y-crm`: el módulo puede
 * estar activo solo por Avisos por WhatsApp (sub-plan 08 del catálogo 88).
 * Sin ese argumento se comporta como antes.
 */
export function seccionesDelTablero(
  activos: readonly IdModulo[],
  rol: RolDeSesion,
  soluciones?: readonly IdSolucion[],
): SeccionesTablero {
  const activo = (id: IdModulo) => activos.includes(id);
  const conVentasYCrm = soluciones === undefined || soluciones.includes("ventas-y-crm");
  const tiene = (codigo: string) => puede(rol, codigo);

  const finanzas = activo("finanzas") && tiene(PERMISOS_TABLERO.porCobrar);
  const proyectos = activo("proyectos") && tiene(PERMISOS_TABLERO.proyectos);
  const compras = activo("compras") && tiene(PERMISOS_TABLERO.ordenes);
  const inventario = activo("inventario") && tiene(PERMISOS_TABLERO.existencias);

  return {
    finanzas: finanzas
      ? {
          porPagar: tiene(PERMISOS_TABLERO.porPagar),
          flujo: tiene(PERMISOS_TABLERO.pagos),
        }
      : null,
    proyectos: proyectos
      ? {
          obra: activo("obra") && tiene(PERMISOS_TABLERO.obra),
          ejercido: activo("finanzas") && tiene(PERMISOS_TABLERO.porPagar),
        }
      : null,
    ventas: activo("ventas") && conVentasYCrm && tiene(PERMISOS_TABLERO.ventasEquipo),
    operacion: compras || inventario ? { compras, inventario } : null,
    contabilidad: activo("contabilidad") && tiene(PERMISOS_TABLERO.estadosFinancieros),
  };
}

export function hayAlgunaSeccion(secciones: SeccionesTablero): boolean {
  return (
    secciones.finanzas !== null ||
    secciones.proyectos !== null ||
    secciones.ventas ||
    secciones.operacion !== null ||
    secciones.contabilidad
  );
}

/**
 * Por qué el tablero queda vacío: si con todos los módulos encendidos el rol sí
 * vería alguna sección, faltan módulos; si no, faltan permisos.
 */
export function motivoSinSecciones(rol: RolDeSesion): "modulos" | "permisos" {
  const todos = MODULOS.map((modulo) => modulo.id);
  return hayAlgunaSeccion(seccionesDelTablero(todos, rol)) ? "modulos" : "permisos";
}

/** La ruta, solo si el rol puede ver esa pantalla (decisión 3). */
export function enlaceSiPuede(
  rol: RolDeSesion,
  permiso: string,
  ruta: string,
): string | undefined {
  return puede(rol, permiso) ? ruta : undefined;
}

/* ------------------------------------------------------------------ fechas */

/** Los `cuantos` meses ("AAAA-MM") que terminan en el de `hoy`, del más antiguo al más reciente. */
export function ultimosMeses(hoy: FechaISO, cuantos: number): string[] {
  const inicio = inicioDeMes(hoy);
  return Array.from({ length: cuantos }, (_, i) =>
    mesDe(sumarMeses(inicio, i - cuantos + 1)),
  );
}

/** Los meses ("AAAA-MM") que toca el periodo, en orden. */
export function mesesDelPeriodo(desde: FechaISO, hasta: FechaISO): string[] {
  const meses: string[] = [];
  for (let mes = inicioDeMes(desde); mes <= hasta; mes = sumarMeses(mes, 1)) {
    meses.push(mesDe(mes));
  }
  return meses;
}

/* ---------------------------------------------------------------- finanzas */

/** Lo que el flujo necesita de un pago: su moneda sale de su cuenta. */
export type PagoConMoneda = Pick<Pago, "tipo" | "monto" | "fecha"> & { moneda: Moneda };

/** Cada pago con la moneda de su cuenta, como en la pantalla Pagos y cobros. */
export function pagosConMoneda(
  pagos: readonly Pago[],
  cobrar: readonly Pick<CuentaPorCobrar, "id" | "moneda">[],
  pagar: readonly Pick<CuentaPorPagar, "id" | "moneda">[],
): PagoConMoneda[] {
  const monedaCobrar = new Map(cobrar.map((cuenta) => [cuenta.id, cuenta.moneda]));
  const monedaPagar = new Map(pagar.map((cuenta) => [cuenta.id, cuenta.moneda]));
  return pagos.map((pago) => ({
    tipo: pago.tipo,
    monto: pago.monto,
    fecha: pago.fecha,
    moneda:
      (pago.tipo === "COBRO"
        ? monedaCobrar.get(pago.cuentaId)
        : monedaPagar.get(pago.cuentaId)) ?? "MXN",
  }));
}

export interface FlujoMes {
  /** "AAAA-MM". */
  mes: string;
  cobrado: number;
  pagado: number;
  /** Cobrado menos pagado. */
  neto: number;
}

/**
 * Cobrado contra pagado de cada mes pedido, solo en MXN: la misma regla de la
 * pantalla Pagos y cobros, agrupada por mes. Trae todos los meses, aunque no
 * tengan movimientos.
 */
export function flujoPorMes(
  pagos: readonly PagoConMoneda[],
  meses: readonly string[],
): FlujoMes[] {
  return meses.map((mes) => {
    const delMes = pagos.filter(
      (pago) => pago.moneda === "MXN" && mesDe(pago.fecha) === mes,
    );
    const cobrado = sumar(
      delMes.filter((pago) => pago.tipo === "COBRO").map((pago) => pago.monto),
    );
    const pagado = sumar(
      delMes.filter((pago) => pago.tipo === "PAGO").map((pago) => pago.monto),
    );
    return { mes, cobrado, pagado, neto: sumar([cobrado, -pagado]) };
  });
}

/** Meses de la gráfica de cobrado contra pagado. */
export const MESES_FLUJO = 6;

export interface ResumenFinanzas {
  porCobrar: KpisCartera;
  porPagar: KpisCartera;
  /** Los últimos meses, del más antiguo al mes en curso. */
  flujo: FlujoMes[];
  flujoDelMes: FlujoMes;
  antiguedad: { rango: RangoAntiguedad; cuentas: number; monto: number }[];
}

export function resumenFinanzas(datos: {
  cobrar: readonly CuentaPorCobrar[];
  pagar: readonly CuentaPorPagar[];
  pagos: readonly Pago[];
  hoy: FechaISO;
}): ResumenFinanzas {
  const flujo = flujoPorMes(
    pagosConMoneda(datos.pagos, datos.cobrar, datos.pagar),
    ultimosMeses(datos.hoy, MESES_FLUJO),
  );
  return {
    porCobrar: kpisCartera(datos.cobrar, datos.hoy),
    porPagar: kpisCartera(datos.pagar, datos.hoy),
    flujo,
    flujoDelMes: flujo[flujo.length - 1],
    antiguedad: antiguedadSaldos(datos.cobrar, datos.hoy),
  };
}

/* --------------------------------------------------------------- proyectos */

/**
 * Texto del semáforo de una obra: nada se comunica solo con color. Réplica
 * de `ETIQUETA_SEMAFORO` de `obra/control/agregados.ts`, forzada por C1.3.
 */
export const ETIQUETA_SEMAFORO: Readonly<Record<Semaforo, string>> = {
  VERDE: "En control",
  AMARILLO: "Atención",
  ROJO: "Crítica",
};

/**
 * Lo que dice la columna Semáforo, con los mismos textos de Control de obra:
 * sin contratos no hay obra que medir; con contratos y sin índices (todavía sin
 * cortes) faltan datos.
 */
export function textoSemaforo(
  fila: Pick<FilaProyectoTablero, "semaforo" | "contratos">,
): string {
  if (fila.semaforo !== null) return ETIQUETA_SEMAFORO[fila.semaforo];
  return fila.contratos === 0 ? "Sin contratos de obra" : "Sin datos aún";
}

/** Ejercido entre presupuesto; `null` si el ejercido no se muestra, cero sin presupuesto. */
export function porcentajeEjercido(
  ejercido: number | null,
  presupuesto: number,
): number | null {
  if (ejercido === null) return null;
  return presupuesto > 0 ? ejercido / presupuesto : 0;
}

/** Estados que salen en la tabla del tablero: los que siguen vivos. */
const ESTADOS_EN_TABLA: readonly EstadoProyecto[] = ["EN_CURSO", "PAUSADO", "PLANEACION"];

export interface FilaProyectoTablero {
  id: string;
  clave: string;
  nombre: string;
  estado: EstadoProyecto;
  /** Venta sin IVA. */
  venta: number;
  presupuesto: number;
  /** Contratos de obra del proyecto; `null` si no se calcula la obra. */
  contratos: number | null;
  /** `null` si no se calcula la obra o el proyecto no tiene contratos. */
  avanceFisico: number | null;
  spi: number | null;
  cpi: number | null;
  semaforo: Semaforo | null;
}

export interface ResumenProyectos {
  enCurso: number;
  /** `valorContratado` de proyectos: venta sin IVA de los proyectos en curso. */
  valorContratado: number;
  /** Presupuesto de los proyectos en curso. */
  presupuesto: number;
  /** Ejercido de los proyectos en curso (`resumenFinanciero`); `null` si no se muestra. */
  ejercido: number | null;
  /** Ejercido entre presupuesto de los proyectos en curso; `null` si no se muestra. */
  porcentajeEjercido: number | null;
  filas: FilaProyectoTablero[];
}

export function resumenProyectos(
  datos: {
    proyectos: readonly Proyecto[];
    cobrar: readonly CuentaPorCobrar[];
    pagar: readonly CuentaPorPagar[];
    categorias: readonly Categoria[];
    contratos: readonly ContratoObra[];
    cortes: readonly CorteSemanal[];
    estimaciones: readonly Estimacion[];
    hoy: FechaISO;
  },
  partes: { obra: boolean; ejercido: boolean },
): ResumenProyectos {
  const enCurso = datos.proyectos.filter((proyecto) => proyecto.estado === "EN_CURSO");
  const filas = datos.proyectos
    .filter((proyecto) => ESTADOS_EN_TABLA.includes(proyecto.estado))
    .sort(
      (a, b) =>
        ESTADOS_EN_TABLA.indexOf(a.estado) - ESTADOS_EN_TABLA.indexOf(b.estado) ||
        a.clave.localeCompare(b.clave),
    )
    .map((proyecto): FilaProyectoTablero => {
      const propios = partes.obra
        ? datos.contratos.filter((contrato) => contrato.proyectoId === proyecto.id)
        : null;
      const indicadores = propios
        ? indicadoresObra(propios, datos.cortes, datos.estimaciones, datos.hoy)
        : null;
      return {
        id: proyecto.id,
        clave: proyecto.clave,
        nombre: proyecto.nombre,
        estado: proyecto.estado,
        venta: proyecto.subtotalVenta,
        presupuesto: presupuestoTotal(proyecto),
        contratos: propios?.length ?? null,
        avanceFisico: indicadores?.avanceFisico ?? null,
        spi: indicadores?.spi ?? null,
        cpi: indicadores?.cpi ?? null,
        semaforo: semaforoDeObra(indicadores),
      };
    });
  const presupuesto = sumar(enCurso.map((proyecto) => presupuestoTotal(proyecto)));
  const ejercido = partes.ejercido
    ? sumar(
        enCurso.map(
          (proyecto) =>
            resumenFinanciero(
              proyecto,
              datos.cobrar,
              datos.pagar,
              datos.categorias,
              datos.hoy,
            ).ejercido,
        ),
      )
    : null;
  return {
    enCurso: enCurso.length,
    valorContratado: valorContratado(datos.proyectos),
    presupuesto,
    ejercido,
    porcentajeEjercido: porcentajeEjercido(ejercido, presupuesto),
    filas,
  };
}

/* ------------------------------------------------------------------ ventas */

/** Meses de la gráfica de ventas. */
export const MESES_VENTAS = 12;

export interface ResumenVentas {
  ventaDelMes: number;
  /** Meta mensual del equipo de la sucursal (`metaDelEquipo`); 0 sin meta. */
  meta: number;
  /** Ritmo contra la meta; `null` sin meta (decisión 10). */
  ritmo: number | null;
  ventaDelAnio: number;
  /** Venta de los últimos doce meses, del más antiguo al mes en curso. */
  serie: { mes: string; total: number }[];
  principales: { clienteId: string; total: number; facturas: number }[];
  pedidosAbiertos: number;
  /** Réplica de `kpisPedidos.porFacturar` de ventas, forzada por C1.3. */
  importeSinFacturar: number;
  /** Los pedidos abiertos más antiguos. */
  pedidosAntiguos: PedidoSinFacturar[];
}

export function resumenVentas(datos: {
  facturas: readonly FacturaVenta[];
  historicas: readonly VentaHistorica[];
  metas: readonly MetaVendedor[];
  usuarios: readonly Usuario[];
  pedidos: readonly Pedido[];
  hoy: FechaISO;
  sucursalId: string | null;
}): ResumenVentas {
  const { facturas, historicas, hoy } = datos;
  const anio = anioDe(hoy);
  const ventaDelMes = resumenDeVentas(
    facturas,
    historicas,
    inicioDeMes(hoy),
    finDeMes(hoy),
  ).total;
  const meta = metaDelEquipo(datos.metas, datos.usuarios, anio, datos.sucursalId);
  const meses = ultimosMeses(hoy, MESES_VENTAS);
  const porMes = new Map(
    [...new Set(meses.map((mes) => Number(mes.slice(0, 4))))]
      .flatMap((anioSerie) => ventasPorMes(facturas, historicas, anioSerie))
      .map((fila) => [fila.mes, fila.total]),
  );
  const sinFacturar = pedidosSinFacturar(datos.pedidos, hoy);
  return {
    ventaDelMes,
    meta,
    ritmo: meta > 0 ? ritmoContraMeta(ventaDelMes, meta) : null,
    ventaDelAnio: resumenDeVentas(facturas, historicas, `${anio}-01-01`, hoy).total,
    serie: meses.map((mes) => ({ mes, total: porMes.get(mes) ?? 0 })),
    principales: clientesPrincipales(facturas, historicas, `${anio}-01-01`, hoy),
    pedidosAbiertos: sinFacturar.length,
    importeSinFacturar: sumar(sinFacturar.map((pedido) => pedido.total)),
    pedidosAntiguos: sinFacturar.slice(0, 5),
  };
}

/* --------------------------------------------------------------- operación */

export interface ResumenOperacion {
  /**
   * Órdenes emitidas o recibidas en parte, como en Órdenes de compra. Réplica
   * de `kpisOrdenes.abiertas` de compras, forzada por C1.3.
   */
  ordenesAbiertas: number;
  /** Sin IVA (`importePorRecibir`). */
  importePorRecibir: number;
  valorInventario: number;
}

export function resumenOperacion(datos: {
  ordenes: readonly OrdenCompra[];
  movimientos: readonly MovimientoInventario[];
}): ResumenOperacion {
  return {
    ordenesAbiertas: datos.ordenes.filter((orden) => {
      const estado = estadoDeOrden(orden);
      return estado === "EMITIDA" || estado === "RECIBIDA_PARCIAL";
    }).length,
    importePorRecibir: importePorRecibir(datos.ordenes),
    valorInventario: valorDeInventario(datos.movimientos),
  };
}

/* ------------------------------------------------------------ contabilidad */

/** Último mes ("AAAA-MM") con pólizas aplicadas hasta `hoy`; `null` si no hay. */
export function ultimoMesConPolizas(
  polizas: readonly Pick<Poliza, "estado" | "fecha">[],
  hoy: FechaISO,
): string | null {
  return polizas.reduce<string | null>((ultimo, poliza) => {
    if (poliza.estado !== "APLICADA" || poliza.fecha > hoy) return ultimo;
    const mes = mesDe(poliza.fecha);
    return ultimo === null || mes > ultimo ? mes : ultimo;
  }, null);
}

export interface ResumenContabilidad {
  /** Mes que se muestra: el último con pólizas aplicadas (decisión 9); `null` sin pólizas. */
  mes: string | null;
  esMesEnCurso: boolean;
  delMes: EstadoDeResultados;
  /** Del 1 de enero a hoy. */
  acumulado: EstadoDeResultados;
  /** Utilidad entre ingresos del mes mostrado; cero sin ingresos. */
  margen: number;
}

export function resumenContabilidad(datos: {
  polizas: readonly Poliza[];
  cuentas: readonly CuentaContable[];
  hoy: FechaISO;
}): ResumenContabilidad {
  const { polizas, cuentas, hoy } = datos;
  const ultimo = ultimoMesConPolizas(polizas, hoy);
  const inicio = `${ultimo ?? mesDe(hoy)}-01`;
  const delMes = estadoDeResultados(polizas, cuentas, inicio, finDeMes(inicio));
  return {
    mes: ultimo,
    esMesEnCurso: ultimo === mesDe(hoy),
    delMes,
    acumulado: estadoDeResultados(polizas, cuentas, `${anioDe(hoy)}-01-01`, hoy),
    margen: delMes.ingresos > 0 ? delMes.utilidad / delMes.ingresos : 0,
  };
}
