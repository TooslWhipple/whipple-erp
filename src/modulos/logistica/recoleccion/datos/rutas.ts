import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { repoRutas } from "../../datos/repositorios";
import { coordenadasDeCliente, ubicacionDeSucursalSiExiste } from "../../datos/ubicacion";
import type { RutaDeReparto } from "../../dominio/tipos";
import { llegadasDeRuta, type LlegadaEstimada } from "../dominio/llegada";
import type { ServicioDeRecoleccion } from "../dominio/tipos";
import { asignarARuta, servicioParaEscribir } from "./servicios";

/*
 * Enlace con las rutas del sub-plan 11 (decisiones 2, 9, 10 y 21). Junto con
 * `dominio/llegada.ts`, es el único archivo del hijo que toca sus símbolos: si
 * el 11 cambia un nombre, se corrige aquí. Un servicio se asigna solo a una
 * ruta de reparto abierta (programada o en curso) de su sucursal y del día.
 */

/** La ruta del 11, para quien la muestra sin tocar el módulo de rutas. */
export type { RutaDeReparto };

type ResumenDeRuta = Pick<RutaDeReparto, "tipo" | "estado">;

/** Abierta: de reparto y programada o en curso. Sin ruta, no. */
export function estaAbierta(ruta: ResumenDeRuta | undefined): boolean {
  return (
    ruta !== undefined &&
    ruta.tipo === "REPARTO" &&
    (ruta.estado === "PROGRAMADA" || ruta.estado === "EN_CURSO")
  );
}

/** Las rutas abiertas de ese día y sucursal, por folio. */
export async function rutasDeLaFecha(
  fecha: FechaISO,
  sucursalId: string,
): Promise<RutaDeReparto[]> {
  return (await repoRutas.listarTodas())
    .filter((r) => r.fecha === fecha && r.sucursalId === sucursalId && estaAbierta(r))
    .sort((a, b) => a.folio.localeCompare(b.folio));
}

/**
 * Se puede asignar (o reasignar): pendiente, o asignado a una ruta que ya no
 * existe, ya no está abierta o es de un día anterior a `hoy`.
 */
export function esReasignable(
  servicio: Pick<ServicioDeRecoleccion, "estado">,
  ruta: Pick<RutaDeReparto, "tipo" | "estado" | "fecha"> | undefined,
  hoy: FechaISO,
): boolean {
  if (servicio.estado === "PENDIENTE") return true;
  if (servicio.estado !== "ASIGNADO") return false;
  return ruta === undefined || !estaAbierta(ruta) || ruta.fecha < hoy;
}

/** De unos servicios, los reasignables con fecha igual o anterior a `hoy`: los que toma la tarea diaria. */
export async function reasignablesHasta(
  servicios: readonly ServicioDeRecoleccion[],
  hoy: FechaISO,
): Promise<ServicioDeRecoleccion[]> {
  const rutaPorId = new Map((await repoRutas.listarTodas()).map((r) => [r.id, r]));
  return servicios.filter(
    (s) =>
      s.fecha <= hoy &&
      esReasignable(s, s.rutaId === undefined ? undefined : rutaPorId.get(s.rutaId), hoy),
  );
}

/** La ruta de un servicio, o `undefined` si no tiene o ya no existe. */
export async function rutaDeServicio(
  rutaId: string | undefined,
): Promise<RutaDeReparto | undefined> {
  return rutaId === undefined ? undefined : repoRutas.obtener(rutaId);
}

/** Cómo se nombra la ruta en la pantalla: su folio. */
export function etiquetaDeRuta(ruta: Pick<RutaDeReparto, "folio">): string {
  return ruta.folio;
}

/** La fecha de las rutas que valen para un servicio: la suya o hoy, la que sea mayor. */
export function fechaDeAsignacion(
  servicio: Pick<ServicioDeRecoleccion, "fecha">,
  hoy: FechaISO,
): FechaISO {
  return servicio.fecha > hoy ? servicio.fecha : hoy;
}

/**
 * La única vía para asignar desde el panel y desde la tarea: el servicio debe
 * ser reasignable y la ruta, una de `rutasDeLaFecha` de su fecha de asignación.
 */
export async function asignarARutaDeReparto(
  servicioId: string,
  rutaId: string,
  hoy: FechaISO,
): Promise<ServicioDeRecoleccion> {
  const servicio = await servicioParaEscribir(servicioId);
  if (!esReasignable(servicio, await rutaDeServicio(servicio.rutaId), hoy)) {
    throw new ErrorDeNegocio(
      "El servicio ya está en una ruta abierta o ya salió a recolección.",
    );
  }
  const fecha = fechaDeAsignacion(servicio, hoy);
  const rutas = await rutasDeLaFecha(fecha, servicio.sucursalId);
  if (!rutas.some((r) => r.id === rutaId)) {
    throw new ErrorDeNegocio(
      "Elige una ruta de reparto programada o en curso del día del servicio.",
    );
  }
  return asignarARuta(servicio.id, rutaId);
}

/**
 * Por id de servicio, su orden y su hora estimada en cada ruta: la base es la
 * sucursal de la ruta y el punto de cada cliente, el del sub-plan 11. Una ruta
 * de una sucursal sin ubicación no da llegadas.
 */
export function llegadasDelDia(
  servicios: readonly ServicioDeRecoleccion[],
  rutas: readonly RutaDeReparto[],
): Map<string, LlegadaEstimada> {
  const llegadas = new Map<string, LlegadaEstimada>();
  for (const ruta of rutas) {
    const base = ubicacionDeSucursalSiExiste(ruta.sucursalId);
    if (base === null) continue;
    const deLaRuta = llegadasDeRuta(servicios, ruta, base, (s) =>
      coordenadasDeCliente(s.clienteId, ruta.sucursalId),
    );
    for (const [id, llegada] of deLaRuta) llegadas.set(id, llegada);
  }
  return llegadas;
}
