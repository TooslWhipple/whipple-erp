import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import { enviarMensaje } from "@/nucleo/mensajeria";
import type { TareaProgramada } from "@/nucleo/programador";
import { repoRoles, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { cargarDatosDeReporte } from "../reportes/cargar-datos";
import { reporteDisponible } from "../reportes/definiciones";
import { repoReportesProgramados } from "./datos/repositorio";
import { contenidoDelDiario, reporteDiarioDeDireccion } from "./diario";
import {
  TIPO_DIARIO_DE_DIRECCION,
  asuntoDeReporte,
  contenidoDeResultado,
  cuerpoDeReporte,
  definicionDeTipo,
  nombreDeTipo,
  periodoDeReporte,
  rolPuedeRecibir,
  tocaHoy,
  type ContenidoDeCorreo,
  type ReporteProgramado,
} from "./dominio";
import { leerEntradaDelDiario } from "./lectura-del-diario";

/*
 * Tareas de los reportes programados (decisiones 9 a 11 del sub-plan 17 del
 * catálogo 88): una por definición activa. El programador la corre una vez
 * por día y por sucursal activa; cada destinatario recibe un correo con el
 * resumen de esa sucursal. «Enviar ahora» la fuerza.
 */

export const RESUMEN_MODULO_APAGADO = "Módulo apagado";
export const RESUMEN_NO_TOCA_HOY = "No toca hoy";

/** Clave de la tarea de una definición: así se ubican sus ejecuciones. */
export function claveDeReporte(id: string): string {
  return `tablero.reporte-${id}`;
}

/** Nombre de la sucursal de la corrida (la activa); «Todas las sucursales» sin una. */
async function nombreDeSucursalEnTurno(): Promise<string> {
  const { sucursalActivaId } = contextoDatos();
  const sucursal =
    sucursalActivaId === null
      ? undefined
      : await repoSucursales.obtener(sucursalActivaId);
  return sucursal?.nombre ?? "Todas las sucursales";
}

/** El reporte del tipo está calculable con los módulos y soluciones prendidos; el diario siempre. */
async function disponible(reporte: ReporteProgramado): Promise<boolean> {
  const definicion = definicionDeTipo(reporte.tipo);
  if (!definicion) return true;
  const { storeConfiguracion } = await import("@/nucleo/modulos/configuracion");
  const { modulosActivos, solucionesActivas } = storeConfiguracion.getState();
  return reporteDisponible(definicion, modulosActivos, solucionesActivas);
}

async function contenidoDe(
  reporte: ReporteProgramado,
  hoy: FechaISO,
): Promise<{ titulo: string; contenido: ContenidoDeCorreo }> {
  const definicion = definicionDeTipo(reporte.tipo);
  if (!definicion) {
    return {
      titulo: nombreDeTipo(TIPO_DIARIO_DE_DIRECCION),
      contenido: contenidoDelDiario(
        reporteDiarioDeDireccion(await leerEntradaDelDiario(hoy)),
      ),
    };
  }
  const datos = await cargarDatosDeReporte(definicion.necesita, hoy);
  return {
    titulo: definicion.titulo,
    contenido: contenidoDeResultado(
      definicion.calcular(datos, periodoDeReporte(reporte.frecuencia, hoy)),
    ),
  };
}

interface ConteoDeEnvio {
  enviados: number;
  fallidos: number;
  sinPermiso: number;
}

/** «2 enviados» o «1 enviado · 2 fallidos (1 sin permiso)». */
export function textoDeEnvio({ enviados, fallidos, sinPermiso }: ConteoDeEnvio): string {
  const partes = [formatCantidad(enviados, "enviado", "enviados")];
  if (fallidos > 0) {
    partes.push(
      `${formatCantidad(fallidos, "fallido", "fallidos")}${
        sinPermiso > 0 ? ` (${formatNumero(sinPermiso)} sin permiso)` : ""
      }`,
    );
  }
  return partes.join(" · ");
}

/** Envía el correo a cada destinatario con permiso; un fallo no detiene a los demás. */
async function enviarATodos(
  reporte: ReporteProgramado,
  asunto: string,
  cuerpo: string,
): Promise<ConteoDeEnvio> {
  const [usuarios, roles] = await Promise.all([
    repoUsuarios.listarTodas(),
    repoRoles.listarTodas(),
  ]);
  const conteo: ConteoDeEnvio = { enviados: 0, fallidos: 0, sinPermiso: 0 };
  for (const id of reporte.destinatarioIds) {
    const usuario = usuarios.find((u) => u.id === id && u.activo);
    if (!usuario) {
      conteo.fallidos += 1;
      continue;
    }
    if (
      !rolPuedeRecibir(
        roles.find((r) => r.id === usuario.rolId),
        reporte.tipo,
      )
    ) {
      conteo.fallidos += 1;
      conteo.sinPermiso += 1;
      continue;
    }
    try {
      const mensaje = await enviarMensaje({
        canal: "CORREO",
        destinatario: { nombre: usuario.nombre, contacto: usuario.correo },
        asunto,
        cuerpo,
        origen: { modulo: "tablero", id: reporte.id, etiqueta: reporte.nombre },
        automatico: true,
      });
      if (mensaje.estado === "ENVIADO") conteo.enviados += 1;
      else conteo.fallidos += 1;
    } catch (error) {
      if (!(error instanceof ErrorDeNegocio)) throw error;
      conteo.fallidos += 1;
    }
  }
  return conteo;
}

/**
 * La tarea de una definición: «Módulo apagado» si su reporte no se puede
 * calcular, «No toca hoy» si no le toca y no se forzó; si no, arma el
 * resumen de la sucursal en turno y lo envía por correo.
 */
export function tareaDeReporte(
  reporte: ReporteProgramado,
  { forzar }: { forzar: boolean },
): TareaProgramada {
  return {
    clave: claveDeReporte(reporte.id),
    etiqueta: `Reporte programado: ${reporte.nombre}`,
    modulo: "tablero",
    solucion: "reportes-programados",
    async ejecutar(hoy) {
      if (!(await disponible(reporte))) return RESUMEN_MODULO_APAGADO;
      if (!forzar && !tocaHoy(reporte, hoy)) return RESUMEN_NO_TOCA_HOY;
      const [sucursal, { titulo, contenido }] = await Promise.all([
        nombreDeSucursalEnTurno(),
        contenidoDe(reporte, hoy),
      ]);
      const conteo = await enviarATodos(
        reporte,
        asuntoDeReporte(reporte.nombre, sucursal, hoy),
        cuerpoDeReporte(titulo, sucursal, hoy, contenido),
      );
      return textoDeEnvio(conteo);
    },
  };
}

/** Una tarea por definición activa, sin forzar; es lo que carga el aporte. */
export async function tareasDeReportesProgramados(): Promise<TareaProgramada[]> {
  return (await repoReportesProgramados.listarTodas())
    .filter((reporte) => reporte.activo)
    .map((reporte) => tareaDeReporte(reporte, { forzar: false }));
}
