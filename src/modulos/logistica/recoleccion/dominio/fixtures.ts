import type { HitoDeServicio, ServicioDeRecoleccion } from "./tipos";

/** Constructores de datos mínimos para las pruebas de las rutas de recolección. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

/** Servicio pendiente de cartón del cliente `cli-0001` en la Matriz. */
export function crearServicio(
  parcial: Partial<ServicioDeRecoleccion> = {},
): ServicioDeRecoleccion {
  return {
    id: "rco-1",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: "REC-2026-0001",
    clienteId: "cli-0001",
    fecha: "2026-01-01",
    tiposDeResiduo: ["carton"],
    partidas: [],
    estado: "PENDIENTE",
    hitos: [],
    ...parcial,
  };
}

/** Hito con el momento a las `hora` de `fecha`. */
export function hito(
  estado: HitoDeServicio["estado"],
  fecha: string,
  hora = "10:00",
): HitoDeServicio {
  return { estado, momento: `${fecha}T${hora}:00-06:00` };
}

/**
 * Servicio recolectado el `fecha` con esos kilos de cada tipo, con su hito
 * `RECOLECTADO`.
 */
export function recolectado(
  id: string,
  fecha: string,
  partidas: ServicioDeRecoleccion["partidas"],
  parcial: Partial<ServicioDeRecoleccion> = {},
): ServicioDeRecoleccion {
  return crearServicio({
    id,
    folio: `REC-2026-${id}`,
    fecha,
    tiposDeResiduo: partidas.map((p) => p.tipo),
    partidas,
    estado: "RECOLECTADO",
    hitos: [hito("RECOLECTADO", fecha)],
    ...parcial,
  });
}
