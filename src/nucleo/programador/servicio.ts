import { conContextoDatos, contextoDatos, USUARIO_SISTEMA } from "../datos/contexto";
import { crearRepositorio } from "../datos/repositorio";
import type { IdSolucion } from "../modulos/soluciones";
import type { IdModulo, ManifiestoModulo } from "../modulos/tipos";
import { repoSucursales } from "../sesion/repositorios";

import { reunirTareas, tareasPendientes } from "./pendientes";
import type { EjecucionTarea, TareaProgramada } from "./tipos";

/** Ejecuciones que se conservan: las más recientes, para no llenar el almacenamiento. */
const MAXIMO_EJECUCIONES = 300;

const CLAVE_FALLO = "programador.error";
const SIN_SUCURSALES = "Sin sucursales activas";

export const repoEjecuciones = crearRepositorio<EjecucionTarea>({
  coleccion: "nucleo.ejecucionesTareas",
  etiqueta: "Ejecuciones de tareas",
  prefijoId: "eje",
  maximoFilas: MAXIMO_EJECUCIONES,
  semilla: () => [],
  describir: (fila) => `${fila.clave}: ${fila.resumen}`,
});

function textoDeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Corre la tarea en cada sucursal activa, con el contexto fijado a ella y al usuario `sistema`. */
async function resumenPorSucursal(tarea: TareaProgramada): Promise<string> {
  const { hoy } = contextoDatos();
  const sucursales = (await repoSucursales.listarTodas()).filter((s) => s.activa);
  if (sucursales.length === 0) {
    return SIN_SUCURSALES;
  }
  const partes: string[] = [];
  for (const sucursal of sucursales) {
    try {
      const resumen = await conContextoDatos(
        { sucursalActivaId: sucursal.id, usuarioId: USUARIO_SISTEMA },
        () => tarea.ejecutar(hoy),
      );
      partes.push(`${sucursal.nombre}: ${resumen}`);
    } catch (error) {
      partes.push(`${sucursal.nombre}: error: ${textoDeError(error)}`);
    }
  }
  return partes.join("; ");
}

async function correrTarea(
  tarea: TareaProgramada,
  automatica: boolean,
): Promise<EjecucionTarea> {
  const resumen = await resumenPorSucursal(tarea);
  const guardar = () =>
    repoEjecuciones.crear({
      clave: tarea.clave,
      fecha: contextoDatos().hoy,
      resumen,
      automatica,
    });
  // Una corrida automática queda a nombre de `sistema`; «Ejecutar ahora», de quien la pulsó.
  return automatica
    ? conContextoDatos({ usuarioId: USUARIO_SISTEMA }, guardar)
    : guardar();
}

/** Cola de módulo: una corrida automática y un «Ejecutar ahora» nunca se pisan el contexto. */
let cola: Promise<unknown> = Promise.resolve();

/**
 * Ejecuta la tarea una vez por sucursal activa y guarda una sola `EjecucionTarea`
 * con el resumen de cada una. Una tarea que lanza en una sucursal no detiene las demás.
 */
export function ejecutarTarea(
  tarea: TareaProgramada,
  automatica: boolean,
): Promise<EjecucionTarea> {
  const turno = cola.then(() => correrTarea(tarea, automatica));
  cola = turno.catch(() => undefined);
  return turno;
}

let corridaDeEstaCarga: Promise<EjecucionTarea[]> | undefined;

async function correrPendientes(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
  soluciones: readonly IdSolucion[],
): Promise<EjecucionTarea[]> {
  try {
    const tareas = await reunirTareas(modulos, activos, soluciones);
    const previas = await repoEjecuciones.listarTodas();
    const pendientes = tareasPendientes(tareas, previas, contextoDatos().hoy);
    const hechas: EjecucionTarea[] = [];
    for (const tarea of pendientes) {
      hechas.push(await ejecutarTarea(tarea, true));
    }
    return hechas;
  } catch (error) {
    // El programador nunca detiene la aplicación: el fallo queda como una ejecución.
    return [await registrarFallo(error)];
  }
}

async function registrarFallo(error: unknown): Promise<EjecucionTarea> {
  return conContextoDatos({ usuarioId: USUARIO_SISTEMA }, () =>
    repoEjecuciones.crear({
      clave: CLAVE_FALLO,
      fecha: contextoDatos().hoy,
      resumen: `error: ${textoDeError(error)}`,
      automatica: true,
    }),
  );
}

/**
 * Corre las tareas del día que faltan, una sola vez por carga de la aplicación: una
 * segunda llamada, en curso o ya resuelta, devuelve la misma promesa (cubre el Strict Mode).
 */
export function ejecutarPendientes(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
  soluciones: readonly IdSolucion[],
): Promise<EjecucionTarea[]> {
  corridaDeEstaCarga ??= correrPendientes(modulos, activos, soluciones);
  return corridaDeEstaCarga;
}
