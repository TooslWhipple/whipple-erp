import type { Proyecto } from "@/modulos/proyectos";
import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import type { FechaISO } from "@/nucleo/tipos";

import { alertasObra, type AlertaObra } from "./dominio/obra";
import type { ContratoObra, CorteSemanal, EstimacionObra } from "./dominio/tipos";

const REGLA = "obra.alerta-de-obra";

type ProyectoDeAlerta = Pick<Proyecto, "id" | "clave" | "nombre" | "sucursalId">;

/**
 * Adapta las alertas de un proyecto a la forma de la bandeja: ROJO es URGENTE
 * y AMBAR es ATENCION. Sus ids (`spi`, `cpi`, `fecha`) se repiten entre
 * proyectos, así que el id de la alerta lleva el del proyecto.
 */
export function adaptarAlertasObra(
  proyecto: ProyectoDeAlerta,
  alertas: readonly AlertaObra[],
  hoy: FechaISO,
): Alerta[] {
  return alertas.map((alerta) => ({
    id: `${REGLA}:${proyecto.id}:${alerta.id}`,
    regla: REGLA,
    etiquetaRegla: "Alertas de obra",
    modulo: "obra",
    severidad: alerta.nivel === "ROJO" ? "URGENTE" : "ATENCION",
    titulo: `${proyecto.clave} · ${proyecto.nombre}`,
    detalle: alerta.texto,
    fecha: hoy,
    ruta: `/obra/${proyecto.id}`,
    permiso: "obra.control.ver",
    sucursalId: proyecto.sucursalId,
  }));
}

/** Las alertas de obra de cada proyecto, calculadas con la función que ya existe. */
export function alertasDeProyectos(
  proyectos: readonly ProyectoDeAlerta[],
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): Alerta[] {
  return proyectos.flatMap((proyecto) => {
    const propios = contratos.filter((c) => c.proyectoId === proyecto.id);
    return adaptarAlertasObra(
      proyecto,
      alertasObra(propios, cortes, estimaciones, hoy),
      hoy,
    );
  });
}

/** Lo que carga el manifiesto: las alertas de los proyectos de la sucursal activa. */
export async function alertasDeObraActiva(): Promise<Alerta[]> {
  const [{ repoProyectos }, { repoContratosObra, repoCortes, repoEstimaciones }] =
    await Promise.all([import("@/modulos/proyectos"), import("./datos/repositorios")]);
  const { hoy } = contextoDatos();
  const [proyectos, contratos, cortes, estimaciones] = await Promise.all([
    repoProyectos.listar(),
    repoContratosObra.listar(),
    repoCortes.listar(),
    repoEstimaciones.listar(),
  ]);
  return alertasDeProyectos(proyectos, contratos, cortes, estimaciones, hoy);
}
