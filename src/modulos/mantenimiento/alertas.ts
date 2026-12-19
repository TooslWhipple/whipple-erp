import type { Alerta } from "@/nucleo/alertas/tipos";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { formatFecha, formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { porId } from "./dominio/activos";
import { estadoVisible } from "./dominio/ordenes";
import { consumoDelCentro, fraccionUsada, nivelPresupuesto } from "./dominio/presupuesto";
import {
  DIAS_ROJO,
  ETIQUETA_CONCEPTO_VENCIMIENTO,
  filasDeTaller,
  vencimientos,
} from "./dominio/talleres";
import type {
  Activo,
  CentroDeMantenimiento,
  IngresoATaller,
  OrdenDeMantenimiento,
  PresupuestoDeMantenimiento,
  Sede,
} from "./dominio/tipos";

/*
 * Alertas de mantenimiento (decisión 17): cada una lleva a la pantalla (la de
 * órdenes vencidas, además, abre su orden con `?id=`) y la ve quien tiene el permiso `.ver` de esa pantalla.
 */

const REGLA_ORDEN_VENCIDA = "mantenimiento.orden-vencida";
const REGLA_PRESUPUESTO = "mantenimiento.presupuesto-en-alerta";
const REGLA_DETENIDO = "mantenimiento.equipo-detenido-en-taller";
const REGLA_VENCIMIENTO = "mantenimiento.vencimiento-proximo";
/** Una garantía o certificación avisa a 30 días o menos. */
const DIAS_AVISO_VENCIMIENTO = 30;

/** Órdenes programadas con fecha anterior a hoy. */
export function alertasOrdenesVencidas(
  ordenes: readonly OrdenDeMantenimiento[],
  hoy: FechaISO,
): Alerta[] {
  return ordenes
    .filter((orden) => estadoVisible(orden, hoy) === "VENCIDA")
    .map((orden) => ({
      id: `${REGLA_ORDEN_VENCIDA}:${orden.id}`,
      regla: REGLA_ORDEN_VENCIDA,
      etiquetaRegla: "Órdenes de mantenimiento vencidas",
      modulo: "mantenimiento",
      severidad: "ATENCION",
      titulo: `${orden.folio} venció el ${formatFecha(orden.fechaProgramada)}`,
      detalle: `${orden.titulo} · ${orden.equipo}`,
      fecha: orden.fechaProgramada,
      ruta: `/mantenimiento/ordenes?id=${orden.id}`,
      permiso: "mantenimiento.ordenes.ver",
      sucursalId: orden.sucursalId,
    }));
}

/** Presupuestos del año de hoy al 80% o más (ATENCION) o en sobregiro (URGENTE). */
export function alertasPresupuesto(
  presupuestos: readonly PresupuestoDeMantenimiento[],
  centros: readonly CentroDeMantenimiento[],
  ordenes: readonly OrdenDeMantenimiento[],
  autorizaciones: readonly Autorizacion[],
  hoy: FechaISO,
): Alerta[] {
  const anio = anioDe(hoy);
  return presupuestos
    .filter((p) => p.anio === anio)
    .flatMap((presupuesto): Alerta[] => {
      const centro = porId(centros, presupuesto.centroId, "Centro");
      const consumo = consumoDelCentro(centro.id, anio, ordenes, autorizaciones);
      const nivel = nivelPresupuesto(presupuesto.monto, consumo);
      if (nivel === "NORMAL") return [];
      const usado = formatPorcentaje(fraccionUsada(presupuesto.monto, consumo), 0);
      return [
        {
          id: `${REGLA_PRESUPUESTO}:${presupuesto.id}`,
          regla: REGLA_PRESUPUESTO,
          etiquetaRegla: "Presupuestos de mantenimiento en alerta",
          modulo: "mantenimiento",
          severidad: nivel === "SOBREGIRO" ? "URGENTE" : "ATENCION",
          titulo:
            nivel === "SOBREGIRO"
              ? `${centro.nombre} pasó su presupuesto (${usado})`
              : `${centro.nombre} lleva ${usado} de su presupuesto`,
          detalle: `${formatMoneda(consumo)} de ${formatMoneda(presupuesto.monto)} en ${anio}.`,
          fecha: hoy,
          ruta: "/mantenimiento/presupuestos",
          permiso: "mantenimiento.presupuestos.ver",
          sucursalId: centro.sucursalId,
        },
      ];
    });
}

/** Equipos con más de 60 días en un taller. */
export function alertasEquiposDetenidos(
  activos: readonly Activo[],
  ingresos: readonly IngresoATaller[],
  ordenes: readonly OrdenDeMantenimiento[],
  sedes: readonly Sede[],
  hoy: FechaISO,
): Alerta[] {
  return filasDeTaller(activos, ingresos, ordenes, hoy)
    .filter((fila) => fila.dias > DIAS_ROJO)
    .map((fila) => ({
      id: `${REGLA_DETENIDO}:${fila.ingreso.id}`,
      regla: REGLA_DETENIDO,
      etiquetaRegla: "Equipos detenidos en taller",
      modulo: "mantenimiento",
      severidad: "ATENCION",
      titulo: `${fila.activo.serie} lleva ${fila.dias} días en taller`,
      detalle: `${fila.activo.descripcion} en ${porId(sedes, fila.ingreso.sedeId, "Sede").nombre}: ${fila.ingreso.motivo}`,
      fecha: fila.ingreso.fechaEntrada,
      ruta: "/mantenimiento/talleres",
      permiso: "mantenimiento.talleres.ver",
      sucursalId: fila.activo.sucursalId,
    }));
}

/** Garantías y certificaciones a 30 días o menos (ATENCION) o ya vencidas (URGENTE). */
export function alertasVencimientos(activos: readonly Activo[], hoy: FechaISO): Alerta[] {
  return vencimientos(activos, hoy, DIAS_AVISO_VENCIMIENTO).map((v) => {
    const concepto = ETIQUETA_CONCEPTO_VENCIMIENTO[v.concepto];
    return {
      id: `${REGLA_VENCIMIENTO}:${v.activo.id}:${v.concepto.toLowerCase()}`,
      regla: REGLA_VENCIMIENTO,
      etiquetaRegla: "Garantías y certificaciones por vencer",
      modulo: "mantenimiento",
      severidad: v.dias < 0 ? "URGENTE" : "ATENCION",
      titulo:
        v.dias < 0
          ? `${concepto} de ${v.activo.serie} vencida hace ${-v.dias} días`
          : `${concepto} de ${v.activo.serie} vence en ${v.dias} días`,
      detalle: `${v.activo.descripcion}; vence el ${formatFecha(v.fecha)}.`,
      fecha: v.fecha,
      ruta: "/mantenimiento/activos",
      permiso: "mantenimiento.activos.ver",
      sucursalId: v.activo.sucursalId,
    } satisfies Alerta;
  });
}

/** Las alertas de mantenimiento de todas las sucursales; es lo que carga el manifiesto. */
export async function alertasDeMantenimiento(): Promise<Alerta[]> {
  const [
    { repoActivos, repoCentros, repoIngresos, repoOrdenes, repoPresupuestos, repoSedes },
    { repoAutorizaciones },
  ] = await Promise.all([
    import("./datos/repositorios"),
    import("@/nucleo/autorizaciones"),
  ]);
  const { hoy } = contextoDatos();
  const [activos, centros, ingresos, ordenes, presupuestos, sedes, autorizaciones] =
    await Promise.all([
      repoActivos.listarTodas(),
      repoCentros.listarTodas(),
      repoIngresos.listarTodas(),
      repoOrdenes.listarTodas(),
      repoPresupuestos.listarTodas(),
      repoSedes.listarTodas(),
      repoAutorizaciones.listarTodas(),
    ]);
  return [
    ...alertasOrdenesVencidas(ordenes, hoy),
    ...alertasPresupuesto(presupuestos, centros, ordenes, autorizaciones, hoy),
    ...alertasEquiposDetenidos(activos, ingresos, ordenes, sedes, hoy),
    ...alertasVencimientos(activos, hoy),
  ];
}
