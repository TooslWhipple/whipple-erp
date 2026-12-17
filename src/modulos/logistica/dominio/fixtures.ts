import type { PuntoMapa } from "@/nucleo/geo";

import type { EstadoParada, ParadaDeRuta, RutaDeReparto } from "./tipos";

/** Constructores de datos mínimos para las pruebas del módulo de logística. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

/** Base de prueba: la Matriz de Monterrey. */
export const BASE_PRUEBA = { lat: 25.6866, lng: -100.3161 };

/** Un punto a `km` kilómetros al norte de la base (aprox. 111 km por grado). */
export function puntoAlNorte(id: string, km: number): PuntoMapa {
  return { id, coordenadas: { lat: BASE_PRUEBA.lat + km / 111.2, lng: BASE_PRUEBA.lng } };
}

/** Parada pendiente número `orden`, del cliente `cli-<orden>`. */
export function crearParada(
  orden: number,
  parcial: Partial<ParadaDeRuta> = {},
): ParadaDeRuta {
  return {
    id: `p-${orden}`,
    orden,
    clienteId: `cli-${orden}`,
    motivo: "Visita de seguimiento",
    estado: "PENDIENTE",
    ...parcial,
  };
}

/** Paradas numeradas desde 1 con los estados dados. */
export function paradasCon(estados: readonly EstadoParada[]): ParadaDeRuta[] {
  return estados.map((estado, i) => crearParada(i + 1, { estado }));
}

/** Ruta de visitas programada de hoy con dos paradas pendientes. */
export function crearRuta(parcial: Partial<RutaDeReparto> = {}): RutaDeReparto {
  return {
    id: "rut-1",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: "RUT-2026-0001",
    tipo: "VISITAS",
    fecha: "2026-01-01",
    nombre: "Ruta de prueba",
    estado: "PROGRAMADA",
    salida: "09:00",
    operadorId: "usr-010",
    paradas: paradasCon(["PENDIENTE", "PENDIENTE"]),
    ...parcial,
  };
}
