import { comprasPorProveedor } from "@/modulos/compras";
import { resultadoPorProyecto } from "@/modulos/contabilidad";
import {
  ETIQUETA_RANGO_ANTIGUEDAD,
  antiguedadSaldos,
  deudores,
  kpisCartera,
} from "@/modulos/finanzas";
import { filasEnOperacionPorOcupacion, indicadoresPlazas } from "@/modulos/inmuebles";
import { existencias, valorDeInventario } from "@/modulos/inventario";
import { indicadoresObra, semaforoDeObra, type Semaforo } from "@/modulos/obra";
import { ETIQUETA_ESTADO_PROYECTO } from "@/modulos/proyectos";
import {
  facturacionYPedidosPorCliente,
  pedidosSinFacturar,
  ventasPorVendedor,
} from "@/modulos/ventas";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { finDeMes, inicioDeMes, mesesDelPeriodo, sumarMeses } from "@/nucleo/fechas";
import { formatFecha, formatMesAnio } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { ETIQUETA_SEMAFORO, flujoPorMes, pagosConMoneda } from "../tablero/agregados";
import type {
  DatosReporte,
  FiltroReporte,
  GraficaReporte,
  ResultadoReporte,
} from "./tipos";

/*
 * Cálculo de cada reporte: funciones puras que reciben los datos ya cargados y
 * el periodo, y devuelven indicadores, gráfica y tabla. Las cifras salen de las
 * funciones de dominio de cada módulo; aquí solo se agrupa y se nombra.
 */

/** Barras que caben en la gráfica de un reporte; la tabla trae todos los renglones. */
export const MAX_BARRAS = 10;

/* ----------------------------------------------------------------- periodo */

export type OpcionPeriodo = "mes" | "anterior" | "trimestre" | "anio" | "libre";

export const OPCIONES_PERIODO: readonly { valor: OpcionPeriodo; etiqueta: string }[] = [
  { valor: "mes", etiqueta: "Mes en curso" },
  { valor: "anterior", etiqueta: "Mes anterior" },
  { valor: "trimestre", etiqueta: "Trimestre" },
  { valor: "anio", etiqueta: "Año" },
  { valor: "libre", etiqueta: "Rango libre" },
];

/**
 * Periodo de una opción a `hoy`: el mes en curso, el anterior, el trimestre en
 * curso o el año en curso, completos. El rango libre usa el que se captura.
 */
export function periodoDeOpcion(
  opcion: OpcionPeriodo,
  hoy: FechaISO,
  libre: FiltroReporte,
): FiltroReporte {
  const inicio = inicioDeMes(hoy);
  switch (opcion) {
    case "mes":
      return { desde: inicio, hasta: finDeMes(hoy) };
    case "anterior": {
      const anterior = sumarMeses(inicio, -1);
      return { desde: anterior, hasta: finDeMes(anterior) };
    }
    case "trimestre": {
      const mes = Number(hoy.slice(5, 7));
      const inicioTrimestre = sumarMeses(inicio, -((mes - 1) % 3));
      return { desde: inicioTrimestre, hasta: finDeMes(sumarMeses(inicioTrimestre, 2)) };
    }
    case "anio":
      return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: `${hoy.slice(0, 4)}-12-31` };
    case "libre":
      return libre;
  }
}

/* ------------------------------------------------------------------ apoyos */

function nombres<T extends { id: string }>(
  filas: readonly T[],
  nombre: (fila: T) => string,
): Map<string, string> {
  return new Map(filas.map((fila) => [fila.id, nombre(fila)]));
}

function parte(monto: number, total: number): number {
  return total > 0 ? monto / total : 0;
}

/** Las primeras barras de una lista ya ordenada. */
function primeras<T>(filas: readonly T[]): T[] {
  return filas.slice(0, MAX_BARRAS);
}

function graficaVacia(grafica: GraficaReporte, hayDatos: boolean): GraficaReporte {
  return hayDatos ? grafica : { ...grafica, datos: [] };
}

/* ---------------------------------------------------------------- finanzas */

export function reporteAntiguedadCobrar(datos: DatosReporte): ResultadoReporte {
  const rangos = antiguedadSaldos(datos.cobrar, datos.hoy);
  const total = sumar(rangos.map((rango) => rango.monto));
  const kpis = kpisCartera(datos.cobrar, datos.hoy);
  const hayDatos = rangos.some((rango) => rango.cuentas > 0);
  return {
    indicadores: [
      { etiqueta: "Saldo por cobrar", valor: kpis.saldo, tipo: "moneda" },
      { etiqueta: "Vencido", valor: kpis.vencido, tipo: "moneda" },
      { etiqueta: "Cuentas vencidas", valor: kpis.cuentasVencidas, tipo: "numero" },
    ],
    grafica: graficaVacia(
      {
        datos: rangos.map((rango) => ({
          rango: ETIQUETA_RANGO_ANTIGUEDAD[rango.rango],
          monto: rango.monto,
        })),
        claveX: "rango",
        series: [{ clave: "monto", etiqueta: "Saldo", tono: "serie1" }],
        formato: "moneda",
      },
      hayDatos,
    ),
    tabla: {
      columnas: [
        { clave: "rango", etiqueta: "Antigüedad", tipo: "texto" },
        { clave: "cuentas", etiqueta: "Cuentas", tipo: "numero" },
        { clave: "monto", etiqueta: "Saldo", tipo: "moneda" },
        { clave: "parte", etiqueta: "Parte del saldo", tipo: "porcentaje" },
      ],
      filas: hayDatos
        ? rangos.map((rango) => ({
            rango: ETIQUETA_RANGO_ANTIGUEDAD[rango.rango],
            cuentas: rango.cuentas,
            monto: rango.monto,
            parte: parte(rango.monto, total),
          }))
        : [],
    },
  };
}

/**
 * Saldo por proveedor con el filtro de `kpisCartera` (sin canceladas, con
 * saldo y en MXN); el vencido y los días de atraso salen de `deudores`.
 */
export function reportePagarPorProveedor(datos: DatosReporte): ResultadoReporte {
  const vigentes = datos.pagar.filter(
    (cuenta) =>
      !cuenta.cancelada && cuenta.moneda === "MXN" && redondearCentavos(cuenta.saldo) > 0,
  );
  const porProveedor = new Map<string, number[]>();
  for (const cuenta of vigentes) {
    porProveedor.set(cuenta.proveedorId, [
      ...(porProveedor.get(cuenta.proveedorId) ?? []),
      cuenta.saldo,
    ]);
  }
  const vencidos = new Map(
    deudores(datos.pagar, datos.hoy).map((deudor) => [deudor.terceroId, deudor]),
  );
  const nombre = nombres(datos.proveedores, (p) => p.nombre);
  const filas = [...porProveedor.entries()]
    .map(([proveedorId, saldos]) => {
      const vencido = vencidos.get(proveedorId);
      return {
        proveedor: nombre.get(proveedorId) ?? proveedorId,
        cuentas: saldos.length,
        saldo: sumar(saldos),
        vencido: vencido?.saldoVencido ?? 0,
        dias: vencido?.diasDeAtraso ?? null,
      };
    })
    .sort((a, b) => b.saldo - a.saldo || a.proveedor.localeCompare(b.proveedor));
  const kpis = kpisCartera(datos.pagar, datos.hoy);
  return {
    indicadores: [
      { etiqueta: "Saldo por pagar", valor: kpis.saldo, tipo: "moneda" },
      { etiqueta: "Vencido", valor: kpis.vencido, tipo: "moneda" },
      { etiqueta: "Proveedores con saldo", valor: filas.length, tipo: "numero" },
    ],
    grafica: {
      datos: primeras(filas).map(({ proveedor, saldo, vencido }) => ({
        proveedor,
        saldo,
        vencido,
      })),
      claveX: "proveedor",
      series: [
        { clave: "saldo", etiqueta: "Saldo", tono: "serie1" },
        { clave: "vencido", etiqueta: "Vencido", tono: "serie4" },
      ],
      formato: "moneda",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "proveedor", etiqueta: "Proveedor", tipo: "texto" },
        { clave: "cuentas", etiqueta: "Cuentas", tipo: "numero" },
        { clave: "saldo", etiqueta: "Saldo", tipo: "moneda" },
        { clave: "vencido", etiqueta: "Vencido", tipo: "moneda" },
        { clave: "dias", etiqueta: "Días de atraso", tipo: "numero" },
      ],
      filas,
    },
  };
}

/** Cobrado contra pagado de cada mes del periodo, con la regla de Pagos y cobros. */
export function reporteFlujoMensual(
  datos: DatosReporte,
  filtro: FiltroReporte,
): ResultadoReporte {
  const pagos = pagosConMoneda(datos.pagos, datos.cobrar, datos.pagar).filter(
    (pago) => pago.fecha >= filtro.desde && pago.fecha <= filtro.hasta,
  );
  const meses = flujoPorMes(pagos, mesesDelPeriodo(filtro.desde, filtro.hasta));
  const hayDatos = meses.some((mes) => mes.cobrado !== 0 || mes.pagado !== 0);
  const cobrado = sumar(meses.map((mes) => mes.cobrado));
  const pagado = sumar(meses.map((mes) => mes.pagado));
  return {
    indicadores: [
      { etiqueta: "Cobrado", valor: cobrado, tipo: "moneda" },
      { etiqueta: "Pagado", valor: pagado, tipo: "moneda" },
      { etiqueta: "Flujo neto", valor: sumar([cobrado, -pagado]), tipo: "moneda" },
    ],
    grafica: graficaVacia(
      {
        datos: meses.map((mes) => ({
          mes: formatMesAnio(mes.mes),
          cobrado: mes.cobrado,
          pagado: mes.pagado,
        })),
        claveX: "mes",
        series: [
          { clave: "cobrado", etiqueta: "Cobrado", tono: "serie1" },
          { clave: "pagado", etiqueta: "Pagado", tono: "serie2" },
        ],
        formato: "moneda",
      },
      hayDatos,
    ),
    tabla: {
      columnas: [
        { clave: "mes", etiqueta: "Mes", tipo: "texto" },
        { clave: "cobrado", etiqueta: "Cobrado", tipo: "moneda" },
        { clave: "pagado", etiqueta: "Pagado", tipo: "moneda" },
        { clave: "neto", etiqueta: "Flujo neto", tipo: "moneda" },
      ],
      filas: hayDatos
        ? meses.map((mes) => ({
            mes: formatMesAnio(mes.mes),
            cobrado: mes.cobrado,
            pagado: mes.pagado,
            neto: mes.neto,
          }))
        : [],
    },
  };
}

/* -------------------------------------------------------------------- obra */

/** Avance planeado contra físico, SPI, CPI y semáforo de cada obra a hoy. */
export function reporteAvanceProyectos(datos: DatosReporte): ResultadoReporte {
  const obras = datos.proyectos
    .filter((proyecto) => proyecto.estado !== "CANCELADO")
    .sort((a, b) => a.clave.localeCompare(b.clave))
    .flatMap((proyecto) => {
      const indicadores = indicadoresObra(
        datos.contratos.filter((contrato) => contrato.proyectoId === proyecto.id),
        datos.cortes,
        datos.estimaciones,
        datos.hoy,
      );
      return indicadores === null
        ? []
        : [{ proyecto, indicadores, semaforo: semaforoDeObra(indicadores) }];
    });
  const contar = (semaforo: Semaforo) =>
    obras.filter((obra) => obra.semaforo === semaforo).length;
  return {
    indicadores: [
      { etiqueta: "Obras con contratos", valor: obras.length, tipo: "numero" },
      { etiqueta: "En control", valor: contar("VERDE"), tipo: "numero" },
      { etiqueta: "Críticas", valor: contar("ROJO"), tipo: "numero" },
    ],
    grafica: {
      datos: obras.map(({ proyecto, indicadores }) => ({
        clave: proyecto.clave,
        planeado: indicadores.avancePlaneado,
        fisico: indicadores.avanceFisico,
      })),
      claveX: "clave",
      series: [
        { clave: "planeado", etiqueta: "Avance planeado", tono: "serie6" },
        { clave: "fisico", etiqueta: "Avance físico", tono: "serie1" },
      ],
      formato: "porcentaje",
    },
    tabla: {
      columnas: [
        { clave: "clave", etiqueta: "Clave", tipo: "texto" },
        { clave: "proyecto", etiqueta: "Proyecto", tipo: "texto" },
        { clave: "estado", etiqueta: "Estado", tipo: "texto" },
        { clave: "planeado", etiqueta: "Avance planeado", tipo: "porcentaje" },
        { clave: "fisico", etiqueta: "Avance físico", tipo: "porcentaje" },
        { clave: "spi", etiqueta: "SPI", tipo: "numero" },
        { clave: "cpi", etiqueta: "CPI", tipo: "numero" },
        { clave: "semaforo", etiqueta: "Semáforo", tipo: "texto" },
      ],
      filas: obras.map(({ proyecto, indicadores, semaforo }) => ({
        clave: proyecto.clave,
        proyecto: proyecto.nombre,
        estado: ETIQUETA_ESTADO_PROYECTO[proyecto.estado],
        planeado: indicadores.avancePlaneado,
        fisico: indicadores.avanceFisico,
        spi: indicadores.spi,
        cpi: indicadores.cpi,
        semaforo: semaforo === null ? "Sin índices" : ETIQUETA_SEMAFORO[semaforo],
      })),
    },
  };
}

/* ------------------------------------------------------------ contabilidad */

/** Ingreso, egreso y utilidad sin IVA de cada proyecto con cuentas en el periodo. */
export function reporteResultadoPorProyecto(
  datos: DatosReporte,
  filtro: FiltroReporte,
): ResultadoReporte {
  const resultados = resultadoPorProyecto(
    datos.proyectos,
    datos.cobrar,
    datos.pagar,
    datos.categorias,
    filtro.desde,
    filtro.hasta,
  );
  const ingreso = sumar(resultados.map((r) => r.ingreso));
  const egreso = sumar(resultados.map((r) => r.egreso));
  return {
    indicadores: [
      { etiqueta: "Ingreso", valor: ingreso, tipo: "moneda" },
      { etiqueta: "Egreso", valor: egreso, tipo: "moneda" },
      {
        etiqueta: "Utilidad",
        valor: sumar(resultados.map((r) => r.utilidad)),
        tipo: "moneda",
      },
    ],
    grafica: {
      datos: resultados.map((r) => ({
        clave: r.clave,
        ingreso: r.ingreso,
        egreso: r.egreso,
      })),
      claveX: "clave",
      series: [
        { clave: "ingreso", etiqueta: "Ingreso", tono: "serie1" },
        { clave: "egreso", etiqueta: "Egreso", tono: "serie3" },
      ],
      formato: "moneda",
    },
    tabla: {
      columnas: [
        { clave: "clave", etiqueta: "Clave", tipo: "texto" },
        { clave: "proyecto", etiqueta: "Proyecto", tipo: "texto" },
        { clave: "ingreso", etiqueta: "Ingreso", tipo: "moneda" },
        { clave: "egreso", etiqueta: "Egreso", tipo: "moneda" },
        { clave: "utilidad", etiqueta: "Utilidad", tipo: "moneda" },
        { clave: "margen", etiqueta: "Margen", tipo: "porcentaje" },
      ],
      filas: resultados.map((r) => ({
        clave: r.clave,
        proyecto: r.nombre,
        ingreso: r.ingreso,
        egreso: r.egreso,
        utilidad: r.utilidad,
        margen: r.margen,
      })),
    },
  };
}

/* ------------------------------------------------------------------ ventas */

/** Venta por vendedor en el periodo: historial agregado y facturas, sin duplicar meses. */
export function reporteVentasPorVendedor(
  datos: DatosReporte,
  filtro: FiltroReporte,
): ResultadoReporte {
  const ventas = ventasPorVendedor(
    datos.facturas,
    datos.historicas,
    filtro.desde,
    filtro.hasta,
  );
  const nombre = nombres(datos.usuarios, (u) => u.nombre);
  const total = sumar(ventas.map((v) => v.total));
  const filas = ventas.map((v) => ({
    vendedor: nombre.get(v.vendedorId) ?? v.vendedorId,
    facturas: v.facturas,
    total: v.total,
    parte: parte(v.total, total),
  }));
  return {
    indicadores: [
      { etiqueta: "Venta", valor: total, tipo: "moneda" },
      {
        etiqueta: "Facturas",
        valor: ventas.reduce((suma, v) => suma + v.facturas, 0),
        tipo: "numero",
      },
      { etiqueta: "Vendedores con venta", valor: ventas.length, tipo: "numero" },
    ],
    grafica: {
      datos: primeras(filas).map(({ vendedor, total: venta }) => ({ vendedor, venta })),
      claveX: "vendedor",
      series: [{ clave: "venta", etiqueta: "Venta", tono: "serie1" }],
      formato: "moneda",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "vendedor", etiqueta: "Vendedor", tipo: "texto" },
        { clave: "facturas", etiqueta: "Facturas", tipo: "numero" },
        { clave: "total", etiqueta: "Venta", tipo: "moneda" },
        { clave: "parte", etiqueta: "Parte de la venta", tipo: "porcentaje" },
      ],
      filas,
    },
  };
}

/** Facturación y pedidos de cada cliente en el periodo, de mayor a menor facturación. */
export function reporteVentasPorCliente(
  datos: DatosReporte,
  filtro: FiltroReporte,
): ResultadoReporte {
  const nombre = nombres(datos.clientes, (c) => c.nombre);
  const filas = facturacionYPedidosPorCliente(
    datos.facturas,
    datos.pedidos,
    datos.historicas,
    filtro.desde,
    filtro.hasta,
  )
    .map((c) => ({
      cliente: nombre.get(c.clienteId) ?? c.clienteId,
      facturado: c.facturado,
      facturas: c.facturas,
      pedidos: c.pedidos,
      mensual: c.variacionMensual,
      trimestral: c.variacionTrimestral,
    }))
    .sort((a, b) => b.facturado - a.facturado || a.cliente.localeCompare(b.cliente));
  return {
    indicadores: [
      {
        etiqueta: "Facturado",
        valor: sumar(filas.map((f) => f.facturado)),
        tipo: "moneda",
      },
      { etiqueta: "Pedidos", valor: sumar(filas.map((f) => f.pedidos)), tipo: "moneda" },
      { etiqueta: "Clientes", valor: filas.length, tipo: "numero" },
    ],
    grafica: {
      datos: primeras(filas).map(({ cliente, facturado, pedidos }) => ({
        cliente,
        facturado,
        pedidos,
      })),
      claveX: "cliente",
      series: [
        { clave: "facturado", etiqueta: "Facturado", tono: "serie1" },
        { clave: "pedidos", etiqueta: "Pedidos", tono: "serie2" },
      ],
      formato: "moneda",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "cliente", etiqueta: "Cliente", tipo: "texto" },
        { clave: "facturado", etiqueta: "Facturado", tipo: "moneda" },
        { clave: "facturas", etiqueta: "Facturas", tipo: "numero" },
        { clave: "pedidos", etiqueta: "Pedidos", tipo: "moneda" },
        { clave: "mensual", etiqueta: "Variación mensual", tipo: "porcentaje" },
        { clave: "trimestral", etiqueta: "Variación trimestral", tipo: "porcentaje" },
      ],
      filas,
    },
  };
}

/** Pedidos abiertos a hoy, del más antiguo al más reciente. */
export function reportePedidosSinFacturar(datos: DatosReporte): ResultadoReporte {
  const pedidos = pedidosSinFacturar(datos.pedidos, datos.hoy);
  const cliente = nombres(datos.clientes, (c) => c.nombre);
  const vendedor = nombres(datos.usuarios, (u) => u.nombre);
  const porVendedor = new Map<string, number[]>();
  for (const pedido of pedidos) {
    porVendedor.set(pedido.vendedorId, [
      ...(porVendedor.get(pedido.vendedorId) ?? []),
      pedido.total,
    ]);
  }
  const barras = [...porVendedor.entries()]
    .map(([vendedorId, totales]) => ({
      vendedor: vendedor.get(vendedorId) ?? vendedorId,
      importe: sumar(totales),
    }))
    .sort((a, b) => b.importe - a.importe || a.vendedor.localeCompare(b.vendedor));
  return {
    indicadores: [
      { etiqueta: "Pedidos abiertos", valor: pedidos.length, tipo: "numero" },
      {
        etiqueta: "Importe por facturar",
        valor: sumar(pedidos.map((p) => p.total)),
        tipo: "moneda",
      },
      {
        etiqueta: "Días del más antiguo",
        valor: pedidos.reduce((max, p) => Math.max(max, p.diasAbierto), 0),
        tipo: "numero",
      },
    ],
    grafica: {
      datos: primeras(barras),
      claveX: "vendedor",
      series: [{ clave: "importe", etiqueta: "Por facturar", tono: "serie1" }],
      formato: "moneda",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "folio", etiqueta: "Folio", tipo: "texto" },
        { clave: "cliente", etiqueta: "Cliente", tipo: "texto" },
        { clave: "vendedor", etiqueta: "Vendedor", tipo: "texto" },
        { clave: "fecha", etiqueta: "Fecha", tipo: "texto" },
        { clave: "dias", etiqueta: "Días abierto", tipo: "numero" },
        { clave: "total", etiqueta: "Importe", tipo: "moneda" },
      ],
      filas: pedidos.map((p) => ({
        folio: p.folio,
        cliente: cliente.get(p.clienteId) ?? p.clienteId,
        vendedor: vendedor.get(p.vendedorId) ?? p.vendedorId,
        fecha: formatFecha(p.fecha),
        dias: p.diasAbierto,
        total: p.total,
      })),
    },
  };
}

/* ----------------------------------------------------------------- compras */

/** Compras con IVA de cada proveedor en el periodo, sin órdenes canceladas. */
export function reporteComprasPorProveedor(
  datos: DatosReporte,
  filtro: FiltroReporte,
): ResultadoReporte {
  const nombre = nombres(datos.proveedores, (p) => p.nombre);
  const compras = comprasPorProveedor(datos.ordenes, filtro.desde, filtro.hasta);
  const total = sumar(compras.map((c) => c.total));
  const filas = compras
    .map((c) => ({
      proveedor: nombre.get(c.proveedorId) ?? c.proveedorId,
      ordenes: c.ordenes,
      total: c.total,
      parte: parte(c.total, total),
    }))
    .sort((a, b) => b.total - a.total || a.proveedor.localeCompare(b.proveedor));
  return {
    indicadores: [
      { etiqueta: "Comprado", valor: total, tipo: "moneda" },
      {
        etiqueta: "Órdenes",
        valor: compras.reduce((suma, c) => suma + c.ordenes, 0),
        tipo: "numero",
      },
      { etiqueta: "Proveedores", valor: compras.length, tipo: "numero" },
    ],
    grafica: {
      datos: primeras(filas).map(({ proveedor, total: comprado }) => ({
        proveedor,
        comprado,
      })),
      claveX: "proveedor",
      series: [{ clave: "comprado", etiqueta: "Comprado", tono: "serie1" }],
      formato: "moneda",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "proveedor", etiqueta: "Proveedor", tipo: "texto" },
        { clave: "ordenes", etiqueta: "Órdenes", tipo: "numero" },
        { clave: "total", etiqueta: "Comprado con IVA", tipo: "moneda" },
        { clave: "parte", etiqueta: "Parte de lo comprado", tipo: "porcentaje" },
      ],
      filas,
    },
  };
}

/* -------------------------------------------------------------- inventario */

/** Existencia de cada producto en cada almacén, valorizada a costo promedio. */
export function reporteExistenciasValorizadas(datos: DatosReporte): ResultadoReporte {
  const producto = new Map(datos.productos.map((p) => [p.id, p]));
  const almacen = nombres(datos.almacenes, (a) => a.nombre);
  const conExistencia = existencias(datos.movimientos).filter((e) => e.cantidad !== 0);
  const porAlmacen = new Map<string, number[]>();
  for (const existencia of conExistencia) {
    porAlmacen.set(existencia.almacenId, [
      ...(porAlmacen.get(existencia.almacenId) ?? []),
      existencia.valor,
    ]);
  }
  const barras = [...porAlmacen.entries()]
    .map(([almacenId, valores]) => ({
      almacen: almacen.get(almacenId) ?? almacenId,
      valor: sumar(valores),
    }))
    .sort((a, b) => b.valor - a.valor || a.almacen.localeCompare(b.almacen));
  return {
    indicadores: [
      {
        etiqueta: "Valor del inventario",
        valor: valorDeInventario(datos.movimientos),
        tipo: "moneda",
      },
      {
        etiqueta: "Productos con existencia",
        valor: new Set(conExistencia.map((e) => e.productoId)).size,
        tipo: "numero",
      },
      { etiqueta: "Almacenes con existencia", valor: porAlmacen.size, tipo: "numero" },
    ],
    grafica: {
      datos: primeras(barras),
      claveX: "almacen",
      series: [{ clave: "valor", etiqueta: "Valor", tono: "serie1" }],
      formato: "moneda",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "clave", etiqueta: "Clave", tipo: "texto" },
        { clave: "producto", etiqueta: "Producto", tipo: "texto" },
        { clave: "almacen", etiqueta: "Almacén", tipo: "texto" },
        { clave: "cantidad", etiqueta: "Existencia", tipo: "numero" },
        { clave: "costo", etiqueta: "Costo promedio", tipo: "moneda" },
        { clave: "valor", etiqueta: "Valor", tipo: "moneda" },
      ],
      filas: conExistencia
        .map((e) => ({
          clave: producto.get(e.productoId)?.clave ?? e.productoId,
          producto: producto.get(e.productoId)?.descripcion ?? e.productoId,
          almacen: almacen.get(e.almacenId) ?? e.almacenId,
          cantidad: e.cantidad,
          costo: redondearCentavos(e.costoPromedio),
          valor: e.valor,
        }))
        .sort((a, b) => b.valor - a.valor || a.clave.localeCompare(b.clave)),
    },
  };
}

/* -------------------------------------------------------------- inmuebles */

/**
 * Ocupación semanal de plazas (sub-plan 21d): la foto a hoy de cada plaza en
 * operación (su fila de Plazas y locales), de la menos ocupada a la más
 * ocupada, con sus vacantes y sus contratos por vencer. No lleva la cartera de
 * rentas: lo abre y lo recibe quien ve el Tablero de plaza, que no siempre
 * puede ver la cobranza de rentas.
 */
export function reporteOcupacionSemanalPlazas(datos: DatosReporte): ResultadoReporte {
  const plazas = filasEnOperacionPorOcupacion(
    datos.plazas,
    datos.locales,
    datos.contratosDeRenta,
    datos.hoy,
  );
  const { ocupacion, disponibles } = indicadoresPlazas(plazas);
  const porVencer = plazas.reduce((suma, { resumen }) => suma + resumen.porVencer, 0);
  return {
    indicadores: [
      {
        etiqueta: "Ocupación general",
        valor: ocupacion,
        tipo: "porcentaje",
      },
      { etiqueta: "Locales vacantes", valor: disponibles, tipo: "numero" },
      { etiqueta: "Contratos por vencer", valor: porVencer, tipo: "numero" },
    ],
    grafica: {
      datos: primeras(plazas).map(({ plaza, resumen }) => ({
        plaza: plaza.nombre,
        ocupacion: resumen.ocupacion,
      })),
      claveX: "plaza",
      series: [{ clave: "ocupacion", etiqueta: "Ocupación", tono: "serie1" }],
      formato: "porcentaje",
      horizontal: true,
    },
    tabla: {
      columnas: [
        { clave: "plaza", etiqueta: "Plaza", tipo: "texto" },
        { clave: "ciudad", etiqueta: "Ciudad", tipo: "texto" },
        { clave: "ocupacion", etiqueta: "Ocupación", tipo: "porcentaje" },
        { clave: "rentados", etiqueta: "Locales rentados", tipo: "numero" },
        { clave: "vacantes", etiqueta: "Vacantes", tipo: "numero" },
        { clave: "porVencer", etiqueta: "Por vencer", tipo: "numero" },
      ],
      filas: plazas.map(({ plaza, resumen }) => ({
        plaza: plaza.nombre,
        ciudad: plaza.ciudad,
        ocupacion: resumen.ocupacion,
        rentados: resumen.rentados,
        vacantes: resumen.disponibles,
        porVencer: resumen.porVencer,
      })),
    },
  };
}
