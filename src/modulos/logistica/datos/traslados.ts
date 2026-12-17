import { repoPedidos } from "@/modulos/ventas";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import {
  repoAutorizaciones,
  solicitarAutorizacion,
  type Autorizacion,
} from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { mesDe } from "@/nucleo/fechas";
import { formatMesAnio, formatMoneda } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { unDecimal } from "../dominio/rutas";
import type { ParametrosDeTraslado, RutaDeReparto } from "../dominio/tipos";
import {
  costoDeTraslado,
  resumenDeGasolina,
  validarParametros,
  type ResumenDeGasolina,
} from "../dominio/traslados";
import { TIPO_AUTORIZACION_GASOLINA } from "./demo";
import { repoParametrosDeTraslado, repoRutas } from "./repositorios";
import { kmPlaneadosDe, kmRecorridosDe } from "./ubicacion";

/* Parámetros de traslado, costo de las rutas y gasolina del mes (decisiones 8 a 10). */

/** Permiso de quien autoriza la gasolina adicional. */
export const PERMISO_AUTORIZAR_GASOLINA = "logistica.gasolina.autorizar";

/** La fila única de parámetros de traslado. */
export async function parametrosDeTraslado(): Promise<ParametrosDeTraslado> {
  const [fila] = await repoParametrosDeTraslado.listarTodas();
  if (!fila) {
    throw new ErrorDeNegocio(
      "No hay parámetros de traslado. Restablece los datos de la demo.",
    );
  }
  return fila;
}

/** Valida y guarda los parámetros de traslado en su fila única. */
export async function guardarParametrosDeTraslado(
  cambios: Pick<
    ParametrosDeTraslado,
    "costoPorKm" | "rendimientoKmPorLitro" | "presupuestoGasolinaMes" | "topeGasolinaMes"
  >,
): Promise<ParametrosDeTraslado> {
  const error = validarParametros(cambios);
  if (error) throw new ErrorDeNegocio(error.motivo);
  const actual = await parametrosDeTraslado();
  return repoParametrosDeTraslado.actualizar(actual.id, {
    costoPorKm: cambios.costoPorKm,
    rendimientoKmPorLitro: cambios.rendimientoKmPorLitro,
    presupuestoGasolinaMes: cambios.presupuestoGasolinaMes,
    topeGasolinaMes: cambios.topeGasolinaMes,
  });
}

/** Toda ruta no cancelada cuenta para el costo: una sola regla para todos los totales. */
export function cuentaParaCosto(ruta: Pick<RutaDeReparto, "estado">): boolean {
  return ruta.estado !== "CANCELADA";
}

/** Costo de los km planeados de la ruta con los parámetros vigentes. */
export async function costoDeRuta(
  ruta: Pick<RutaDeReparto, "sucursalId" | "paradas">,
): Promise<number> {
  return costoDeTraslado(kmPlaneadosDe(ruta), await parametrosDeTraslado());
}

/** Costo de traslado de las rutas que cuentan en el periodo, por id de sucursal. */
export async function costoDeTrasladosPorSucursal(
  desde: FechaISO,
  hasta: FechaISO,
): Promise<Record<string, number>> {
  const [rutas, parametros] = await Promise.all([
    repoRutas.listarTodas(),
    parametrosDeTraslado(),
  ]);
  const porSucursal: Record<string, number> = {};
  for (const ruta of rutas) {
    if (!cuentaParaCosto(ruta) || ruta.fecha < desde || ruta.fecha > hasta) continue;
    porSucursal[ruta.sucursalId] = sumar([
      porSucursal[ruta.sucursalId] ?? 0,
      costoDeTraslado(kmPlaneadosDe(ruta), parametros),
    ]);
  }
  return porSucursal;
}

/** Origen de la gasolina adicional: un vendedor en un mes. */
function origenDeGasolina(vendedorId: string, hoy: FechaISO): string {
  return `${vendedorId}:${mesDe(hoy)}`;
}

/** Suma de las gasolinas adicionales autorizadas del vendedor en el mes. */
function topeExtraDe(
  autorizaciones: readonly Autorizacion[],
  vendedorId: string,
  hoy: FechaISO,
): number {
  const origen = origenDeGasolina(vendedorId, hoy);
  return sumar(
    autorizaciones
      .filter(
        (a) =>
          a.tipo === TIPO_AUTORIZACION_GASOLINA &&
          a.estado === "AUTORIZADA" &&
          a.origen.id === origen,
      )
      .map((a) => a.importe ?? 0),
  );
}

export interface GasolinaDelMes {
  parametros: ParametrosDeTraslado;
  /** La ruta de visitas de hoy del vendedor, si la tiene. */
  rutaDeHoy?: RutaDeReparto;
  /** Km de toda la ruta de hoy (el plan). */
  kmDelPlan: number;
  /** Km ya recorridos hoy. */
  kmDeHoy: number;
  kmQueFaltan: number;
  topeExtra: number;
  resumen: ResumenDeGasolina;
}

/**
 * Gasolina del mes de un vendedor: los km planeados de sus rutas de visitas de
 * días anteriores del mes más los km recorridos hoy, sin contar dos veces los
 * de hoy (decisión 10).
 */
export async function gasolinaDelMes(
  vendedorId: string,
  hoy: FechaISO,
): Promise<GasolinaDelMes> {
  const [rutas, parametros, autorizaciones] = await Promise.all([
    repoRutas.listarTodas(),
    parametrosDeTraslado(),
    repoAutorizaciones.listarTodas(),
  ]);
  const delMes = rutas.filter(
    (r) =>
      r.tipo === "VISITAS" &&
      r.operadorId === vendedorId &&
      mesDe(r.fecha) === mesDe(hoy) &&
      r.fecha <= hoy &&
      cuentaParaCosto(r),
  );
  const anteriores = delMes.filter((r) => r.fecha < hoy);
  const rutaDeHoy = delMes.find((r) => r.fecha === hoy);
  const kmDelPlan = rutaDeHoy ? kmPlaneadosDe(rutaDeHoy) : 0;
  const kmDeHoy = rutaDeHoy ? kmRecorridosDe(rutaDeHoy) : 0;
  const kmQueFaltan = Math.max(0, unDecimal(kmDelPlan - kmDeHoy));
  const gastado = sumar([
    ...anteriores.map((r) => costoDeTraslado(kmPlaneadosDe(r), parametros)),
    costoDeTraslado(kmDeHoy, parametros),
  ]);
  const topeExtra = topeExtraDe(autorizaciones, vendedorId, hoy);
  return {
    parametros,
    ...(rutaDeHoy ? { rutaDeHoy } : {}),
    kmDelPlan,
    kmDeHoy,
    kmQueFaltan,
    topeExtra,
    resumen: resumenDeGasolina({ gastado, parametros, kmQueFaltan, topeExtra }),
  };
}

/** Venta del día del vendedor: subtotal (sin IVA) de sus pedidos no cancelados de hoy. */
export async function ventaDelDiaDeVendedor(
  vendedorId: string,
  hoy: FechaISO,
): Promise<number> {
  const pedidos = await repoPedidos.listarTodas();
  return sumar(
    pedidos
      .filter(
        (p) => p.vendedorId === vendedorId && p.estado !== "CANCELADO" && p.fecha === hoy,
      )
      .map((p) => p.subtotal),
  );
}

/**
 * Pide gasolina adicional para el mes en curso: una autorización que, al
 * autorizarse, sube el tope del mes del vendedor en ese importe.
 */
export async function solicitarGasolinaAdicional(entrada: {
  vendedorId: string;
  monto: number;
  motivo: string;
}): Promise<Autorizacion> {
  if (!(entrada.monto > 0)) {
    throw new ErrorDeNegocio(
      "El importe de la gasolina adicional debe ser mayor que cero.",
    );
  }
  const { hoy } = contextoDatos();
  const importe = redondearCentavos(entrada.monto);
  const mes = formatMesAnio(mesDe(hoy));
  const vendedor = await repoUsuarios.obtener(entrada.vendedorId);
  const nombre = vendedor?.nombre ?? entrada.vendedorId;
  return solicitarAutorizacion({
    tipo: TIPO_AUTORIZACION_GASOLINA,
    titulo: `Gasolina adicional · ${nombre}`,
    detalle: `${formatMoneda(importe)} más sobre el tope de gasolina de ${mes}.`,
    importe,
    motivo: entrada.motivo,
    origen: {
      id: origenDeGasolina(entrada.vendedorId, hoy),
      ruta: "/logistica/ruta-del-dia",
      etiqueta: `Gasolina de ${mes}`,
    },
    pasos: [
      { permiso: PERMISO_AUTORIZAR_GASOLINA, etiqueta: "Autorizar gasolina adicional" },
    ],
  });
}
