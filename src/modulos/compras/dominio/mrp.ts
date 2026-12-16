import type { TonoChip } from "@/components/shared";
import {
  OBJETIVO_COBERTURA_DIAS,
  cantidadSugerida,
  estadoDeReposicion,
  type CoberturaDeProducto,
  type PartidaDeReposicion,
  type SolicitudDeReposicion,
} from "@/modulos/inventario";
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { formatNumero, normalizarBusqueda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  PLAZO_DE_ENTREGA_POR_OMISION,
  pedidosAbiertos,
  piezasEnBackorder,
  seguimientoDe,
  type DatosDeSeguimiento,
} from "./pedidos";
import type { OrdenCompra } from "./tipos";

/*
 * Planeación MRP y riesgo de abasto (capturas `p15-2` y `p05-3`, decisiones
 * 14 y 15 del sub-plan 10b). Diseño propio, por validar con Allan: la
 * cobertura sale de inventario (existencia más tránsito entre consumo diario)
 * y se compara contra el tiempo de entrega del proveedor. Todo número vive en
 * este archivo.
 */

/** Días que se suman al tiempo de entrega para el punto de reorden (medio mes, `p05-3`). */
export const MARGEN_DE_REORDEN_DIAS = 15;
/** Ventana de «piezas por llegar». */
const DIAS_POR_LLEGAR = 90;

export type NivelDeRiesgo = "CRITICO" | "EN_RIESGO" | "VIGILAR" | "CUBIERTO";

/** Del más crítico al más cubierto. */
export const NIVELES_DE_RIESGO: readonly NivelDeRiesgo[] = [
  "CRITICO",
  "EN_RIESGO",
  "VIGILAR",
  "CUBIERTO",
];

export const ETIQUETA_NIVEL_RIESGO: Record<NivelDeRiesgo, string> = {
  CRITICO: "Crítico",
  EN_RIESGO: "En riesgo",
  VIGILAR: "Vigilar",
  CUBIERTO: "Cubierto",
};

export const TONO_NIVEL_RIESGO: Record<NivelDeRiesgo, TonoChip> = {
  CRITICO: "rojo",
  EN_RIESGO: "ambar",
  VIGILAR: "azul",
  CUBIERTO: "verde",
};

/** Días de cobertura que se quieren tener al pedir: el objetivo de inventario más la entrega. */
function objetivoConEntrega(plazo: number): number {
  return OBJETIVO_COBERTURA_DIAS + plazo;
}

/**
 * Tiempo de entrega de un proveedor: el promedio de días entre la fecha de
 * sus órdenes y la fecha comprometida de su seguimiento guardado, ignorando
 * los que se comprometieron antes de la orden; sin datos, el plazo por omisión.
 */
export function plazoDeEntregaDe(
  proveedorId: string,
  ordenes: readonly Pick<OrdenCompra, "id" | "proveedorId" | "fecha" | "cancelada">[],
  seguimientos: readonly DatosDeSeguimiento[],
): number {
  const plazos = ordenes
    .filter((o) => o.proveedorId === proveedorId && !o.cancelada)
    .flatMap((orden) => {
      const seguimiento = seguimientos.find((s) => s.ordenId === orden.id);
      if (!seguimiento) return [];
      const dias = diasEntre(orden.fecha, seguimiento.fechaComprometida);
      return dias >= 0 ? [dias] : [];
    });
  if (plazos.length === 0) {
    return PLAZO_DE_ENTREGA_POR_OMISION;
  }
  return Math.round(plazos.reduce((s, d) => s + d, 0) / plazos.length);
}

/** El proveedor de la orden más reciente (no cancelada) que trae el producto. */
export function proveedorDeProducto(
  productoId: string,
  ordenes: readonly Pick<
    OrdenCompra,
    "proveedorId" | "fecha" | "creadoEn" | "cancelada" | "partidas"
  >[],
): string | undefined {
  let elegida: (typeof ordenes)[number] | undefined;
  for (const orden of ordenes) {
    if (orden.cancelada || !orden.partidas.some((p) => p.productoId === productoId))
      continue;
    if (
      !elegida ||
      orden.fecha > elegida.fecha ||
      (orden.fecha === elegida.fecha && orden.creadoEn > elegida.creadoEn)
    ) {
      elegida = orden;
    }
  }
  return elegida?.proveedorId;
}

/**
 * Crítico si la cobertura no alcanza la entrega («pedir hoy»), en riesgo bajo
 * el punto de reorden (entrega más medio mes), vigilar bajo el objetivo más la
 * entrega, y cubierto en otro caso.
 */
export function nivelDeRiesgo(dias: number, plazo: number): NivelDeRiesgo {
  if (dias < plazo) return "CRITICO";
  if (dias < plazo + MARGEN_DE_REORDEN_DIAS) return "EN_RIESGO";
  if (dias < objetivoConEntrega(plazo)) return "VIGILAR";
  return "CUBIERTO";
}

/** Un producto evaluado contra la entrega de su proveedor. */
export interface RiesgoDeProducto {
  productoId: string;
  existencia: number;
  enTransito: number;
  consumoDiario: number;
  dias: number;
  nivel: NivelDeRiesgo;
  /** Entera: lo que falta para cubrir el objetivo más la entrega. */
  sugerida: number;
  /** Hoy más (cobertura menos entrega), sin bajar de hoy. */
  fechaLimite: FechaISO;
  razon: string;
}

function razonDe(nivel: NivelDeRiesgo, dias: number, plazo: number): string {
  const cubre = `Cubre ${formatNumero(Math.floor(dias))} días`;
  switch (nivel) {
    case "CRITICO":
      return `${cubre} y la entrega tarda ${plazo}: pedir hoy.`;
    case "EN_RIESGO":
      return `${cubre}, bajo el punto de reorden de ${plazo + MARGEN_DE_REORDEN_DIAS} días.`;
    case "VIGILAR":
      return `${cubre}, menos que el objetivo más la entrega (${objetivoConEntrega(plazo)}).`;
    case "CUBIERTO":
      return `${cubre}: alcanza el objetivo más la entrega.`;
  }
}

/** El riesgo de un producto; `null` sin consumo (no se evalúa). */
export function riesgoDeProducto(
  fila: CoberturaDeProducto,
  plazo: number,
  hoy: FechaISO,
): RiesgoDeProducto | null {
  if (fila.dias === null) {
    return null;
  }
  const nivel = nivelDeRiesgo(fila.dias, plazo);
  return {
    productoId: fila.productoId,
    existencia: fila.existencia,
    enTransito: fila.enTransito,
    consumoDiario: fila.consumoDiario,
    dias: fila.dias,
    nivel,
    sugerida: cantidadSugerida(
      fila.existencia,
      fila.consumoDiario,
      fila.enTransito,
      objetivoConEntrega(plazo),
    ),
    fechaLimite: sumarDias(hoy, Math.max(0, Math.floor(fila.dias - plazo))),
    razon: razonDe(nivel, fila.dias, plazo),
  };
}

/** La tarjeta de un proveedor en la planeación. */
export interface TarjetaDeProveedor {
  proveedorId: string;
  plazo: number;
  /** Del menos al más cubierto. */
  productos: RiesgoDeProducto[];
  criticos: number;
  coberturaPromedio: number;
  /** Cobertura promedio entre (objetivo más entrega), tope 1. */
  barra: number;
  nivel: NivelDeRiesgo;
  /** La menor fecha comprometida de sus pedidos abiertos. */
  proximaLlegada?: FechaISO;
  piezasPorLlegar: number;
}

export interface Planeacion {
  tarjetas: TarjetaDeProveedor[];
  /** Productos con consumo que nunca se han pedido: no tienen proveedor. */
  sinProveedor: number;
}

function peorNivel(niveles: readonly NivelDeRiesgo[]): NivelDeRiesgo {
  return NIVELES_DE_RIESGO.find((n) => niveles.includes(n)) ?? "CUBIERTO";
}

/**
 * Una tarjeta por proveedor con los productos que le tocan (el de su orden
 * más reciente). El nivel del proveedor es el de su peor producto.
 */
export function planeacionDeProveedores(
  filas: readonly CoberturaDeProducto[],
  ordenes: readonly OrdenCompra[],
  seguimientos: readonly DatosDeSeguimiento[],
  hoy: FechaISO,
): Planeacion {
  const porProveedor = new Map<string, CoberturaDeProducto[]>();
  let sinProveedor = 0;
  for (const fila of filas) {
    if (fila.dias === null) continue;
    const proveedorId = proveedorDeProducto(fila.productoId, ordenes);
    if (!proveedorId) {
      sinProveedor += 1;
      continue;
    }
    porProveedor.set(proveedorId, [...(porProveedor.get(proveedorId) ?? []), fila]);
  }
  const abiertos = pedidosAbiertos(ordenes);
  const hasta = sumarDias(hoy, DIAS_POR_LLEGAR);
  const tarjetas = [...porProveedor].map(([proveedorId, propias]): TarjetaDeProveedor => {
    const plazo = plazoDeEntregaDe(proveedorId, ordenes, seguimientos);
    const productos = propias
      .map((fila) => riesgoDeProducto(fila, plazo, hoy))
      .filter((r): r is RiesgoDeProducto => r !== null)
      .sort((a, b) => a.dias - b.dias);
    const coberturaPromedio =
      productos.reduce((s, p) => s + p.dias, 0) / productos.length;
    const suyos = abiertos
      .filter((o) => o.proveedorId === proveedorId)
      .map((orden) => ({ orden, seguimiento: seguimientoDe(orden, seguimientos) }));
    const proximaLlegada = suyos
      .map((s) => s.seguimiento.fechaComprometida)
      .sort()
      .at(0);
    const piezasPorLlegar = piezasEnBackorder(
      suyos.filter((s) => s.seguimiento.eta <= hasta).map((s) => s.orden),
    ).piezas;
    return {
      proveedorId,
      plazo,
      productos,
      criticos: productos.filter((p) => p.nivel === "CRITICO").length,
      coberturaPromedio,
      barra: Math.min(1, coberturaPromedio / objetivoConEntrega(plazo)),
      nivel: peorNivel(productos.map((p) => p.nivel)),
      ...(proximaLlegada ? { proximaLlegada } : {}),
      piezasPorLlegar,
    };
  });
  return { tarjetas: ordenarTarjetas(tarjetas), sinProveedor };
}

/** Del más crítico al más cubierto; en el mismo nivel, la barra más corta primero. */
function ordenarTarjetas(tarjetas: readonly TarjetaDeProveedor[]): TarjetaDeProveedor[] {
  return [...tarjetas].sort(
    (a, b) =>
      NIVELES_DE_RIESGO.indexOf(a.nivel) - NIVELES_DE_RIESGO.indexOf(b.nivel) ||
      a.barra - b.barra ||
      a.proveedorId.localeCompare(b.proveedorId),
  );
}

export type PestanaPlaneacion = "TODOS" | NivelDeRiesgo;

export const PESTANAS_PLANEACION: readonly PestanaPlaneacion[] = [
  "TODOS",
  ...NIVELES_DE_RIESGO,
];

/** Cuántos proveedores hay en cada nivel, y el total. */
export function contarPorNivel(
  tarjetas: readonly Pick<TarjetaDeProveedor, "nivel">[],
): Record<PestanaPlaneacion, number> {
  const conteo: Record<PestanaPlaneacion, number> = {
    TODOS: tarjetas.length,
    CRITICO: 0,
    EN_RIESGO: 0,
    VIGILAR: 0,
    CUBIERTO: 0,
  };
  for (const tarjeta of tarjetas) conteo[tarjeta.nivel] += 1;
  return conteo;
}

/** Las tarjetas de la pestaña que coinciden con el nombre buscado, del más crítico al más cubierto. */
export function filtrarProveedores(
  tarjetas: readonly TarjetaDeProveedor[],
  pestana: PestanaPlaneacion,
  busqueda: string,
  nombres: ReadonlyMap<string, string>,
): TarjetaDeProveedor[] {
  const texto = normalizarBusqueda(busqueda);
  return ordenarTarjetas(
    tarjetas.filter(
      (t) =>
        (pestana === "TODOS" || t.nivel === pestana) &&
        (!texto || normalizarBusqueda(nombres.get(t.proveedorId) ?? "").includes(texto)),
    ),
  );
}

/** Las partidas de la orden sugerida: solo productos críticos o en riesgo, al costo del catálogo. */
export function partidasDeOrdenSugerida(
  tarjeta: Pick<TarjetaDeProveedor, "productos">,
  costos: ReadonlyMap<string, number>,
): PartidaDeReposicion[] {
  return tarjeta.productos
    .filter(
      (p) =>
        (p.nivel === "CRITICO" || p.nivel === "EN_RIESGO") &&
        p.sugerida > 0 &&
        costos.has(p.productoId),
    )
    .map((p) => ({
      productoId: p.productoId,
      cantidad: p.sugerida,
      costoUnitario: costos.get(p.productoId) ?? 0,
    }));
}

/** Una solicitud de reposición que sigue abierta: pendiente de autorizar o autorizada sin orden. */
export interface SolicitudAbierta {
  solicitud: SolicitudDeReposicion;
  estado: "PENDIENTE" | "AUTORIZADA";
}

/** Las solicitudes abiertas, de la más reciente a la más vieja (decisión 15). */
export function solicitudesAbiertas(
  solicitudes: readonly SolicitudDeReposicion[],
  autorizaciones: readonly Autorizacion[],
): SolicitudAbierta[] {
  return solicitudes
    .flatMap((solicitud): SolicitudAbierta[] => {
      const estado = estadoDeReposicion(solicitud, autorizaciones);
      return estado === "PENDIENTE" || estado === "AUTORIZADA"
        ? [{ solicitud, estado }]
        : [];
    })
    .sort(
      (a, b) =>
        b.solicitud.fecha.localeCompare(a.solicitud.fecha) ||
        b.solicitud.folio.localeCompare(a.solicitud.folio),
    );
}
