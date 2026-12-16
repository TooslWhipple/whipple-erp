import { contextoDatos } from "../datos/contexto";
import { crearRepositorio } from "../datos/repositorio";
import { misSolicitudes, porResolver } from "../autorizaciones/reglas";
import type { Autorizacion } from "../autorizaciones/tipos";
import type { IdModulo, ManifiestoModulo } from "../modulos/tipos";
import { puede } from "../sesion/permisos";
import type { Rol } from "../sesion/tipos";
import type { Entidad } from "../tipos";

import type { Alerta, SeveridadAlerta } from "./tipos";

/** Regla de alerta que alguien apagó para toda la empresa. */
export interface ReglaApagada extends Entidad {
  regla: string;
  /** Se guarda para poder mostrar la regla aunque ya no tenga casos. */
  etiquetaRegla: string;
  modulo: IdModulo;
}

export const repoReglasApagadas = crearRepositorio<ReglaApagada>({
  coleccion: "nucleo.reglasDeAlertaApagadas",
  etiqueta: "Reglas de alerta apagadas",
  prefijoId: "rap",
  semilla: () => [],
  describir: (fila) => `${fila.etiquetaRegla} (${fila.regla})`,
});

/** Apaga una regla para todos; apagarla dos veces deja una sola fila. */
export async function apagarRegla(
  alerta: Pick<Alerta, "regla" | "etiquetaRegla" | "modulo">,
): Promise<ReglaApagada> {
  const existente = (await repoReglasApagadas.listarTodas()).find(
    (fila) => fila.regla === alerta.regla,
  );
  if (existente) {
    return existente;
  }
  return repoReglasApagadas.crear({
    regla: alerta.regla,
    etiquetaRegla: alerta.etiquetaRegla,
    modulo: alerta.modulo,
  });
}

/** Prende de nuevo una regla: elimina su fila si la había. */
export async function prenderRegla(regla: string): Promise<void> {
  const existente = (await repoReglasApagadas.listarTodas()).find(
    (fila) => fila.regla === regla,
  );
  if (existente) {
    await repoReglasApagadas.eliminar(existente.id);
  }
}

export const PESO_SEVERIDAD: Record<SeveridadAlerta, number> = {
  URGENTE: 0,
  ATENCION: 1,
  INFO: 2,
};

/** Por severidad (urgentes primero) y, dentro de cada una, la fecha más antigua primero. */
export function ordenarAlertas(alertas: readonly Alerta[]): Alerta[] {
  return [...alertas].sort(
    (a, b) =>
      PESO_SEVERIDAD[a.severidad] - PESO_SEVERIDAD[b.severidad] ||
      a.fecha.localeCompare(b.fecha) ||
      a.id.localeCompare(b.id),
  );
}

const REGLA_FUENTE_CON_ERROR = "bandeja.fuente-con-error";

function alertaDeFuenteConError(modulo: ManifiestoModulo, hoy: string): Alerta {
  return {
    id: `${REGLA_FUENTE_CON_ERROR}:${modulo.id}`,
    regla: REGLA_FUENTE_CON_ERROR,
    etiquetaRegla: "Fuente de alertas con error",
    modulo: "bandeja",
    severidad: "INFO",
    titulo: `No se pudieron calcular las alertas de ${modulo.nombre}`,
    detalle: `Las alertas del módulo ${modulo.nombre} se omiten hasta que vuelva a funcionar.`,
    fecha: hoy,
    ruta: "/bandeja/alertas",
    permiso: "bandeja.alertas.configurar",
  };
}

/**
 * Junta las alertas de cada módulo activo que las aporte. Si un módulo falla,
 * sus alertas se omiten y en su lugar sale una alerta de fuente con error.
 */
export async function reunirAlertas(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
): Promise<Alerta[]> {
  const { hoy } = contextoDatos();
  const fuentes = modulos.filter((m) => m.alertas && activos.includes(m.id));
  const resultados = await Promise.all(
    fuentes.map(async (modulo) => {
      try {
        return (await modulo.alertas?.()) ?? [];
      } catch {
        return [alertaDeFuenteConError(modulo, hoy)];
      }
    }),
  );
  return ordenarAlertas(resultados.flat());
}

/**
 * Las alertas que ese rol ve: con el permiso de la alerta, de la sucursal activa
 * (o sin sucursal, o con «Todas») y de una regla que no esté apagada.
 */
export function alertasVisibles(
  alertas: readonly Alerta[],
  rol: Rol,
  sucursalActivaId: string | null,
  reglasApagadas: readonly string[],
): Alerta[] {
  return alertas.filter(
    (alerta) =>
      puede(rol, alerta.permiso) &&
      (sucursalActivaId === null ||
        alerta.sucursalId === undefined ||
        alerta.sucursalId === sucursalActivaId) &&
      !reglasApagadas.includes(alerta.regla),
  );
}

/** Deja solo las alertas cuya ruta es accesible para quien las mira. */
export function alertasAccesibles(
  alertas: readonly Alerta[],
  esAccesible: (ruta: string) => boolean,
): Alerta[] {
  return alertas.filter((alerta) => esAccesible(alerta.ruta));
}

/**
 * El número del menú: autorizaciones por resolver, mis solicitudes pendientes y
 * alertas urgentes accesibles. Sin la solución de autorizaciones, quien llama
 * pasa `autorizaciones` vacío.
 */
export function contarPendientes(entrada: {
  autorizaciones: readonly Autorizacion[];
  /** Ya filtradas con `alertasVisibles`. */
  alertas: readonly Alerta[];
  usuarioId: string;
  rol: Pick<Rol, "permisos"> | undefined;
  esAccesible: (ruta: string) => boolean;
}): number {
  const { autorizaciones, alertas, usuarioId, rol, esAccesible } = entrada;
  const urgentes = alertasAccesibles(alertas, esAccesible).filter(
    (alerta) => alerta.severidad === "URGENTE",
  );
  return (
    porResolver(autorizaciones, usuarioId, rol).length +
    misSolicitudes(autorizaciones, usuarioId).length +
    urgentes.length
  );
}
