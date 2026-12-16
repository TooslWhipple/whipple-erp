import { semillaProyectos } from "@/modulos/proyectos";
import { sumarDias } from "@/nucleo/fechas";
import { coordenadasCercanas, type Coordenadas } from "@/nucleo/geo";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import type { TipoUbicacion, UbicacionOperativa } from "../dominio/tipos";

/*
 * Semilla de ubicaciones operativas: pura y determinista. Ubica seis de los
 * ocho proyectos sembrados y deja sin ubicar uno por sucursal, para que se vea
 * el flujo de Ubicar. Además, una base por sucursal y la oficina corporativa en
 * la matriz. Las zonas no se repiten entre sucursales y todas tienen una obra.
 */

const [SUCURSAL_MATRIZ, SUCURSAL_GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** `Sucursal` solo guarda la ciudad como texto: aquí viven sus coordenadas. */
export const COORDENADAS_SUCURSAL: Readonly<Record<string, Coordenadas>> = {
  [SUCURSAL_MATRIZ]: { lat: 25.67, lng: -100.31 },
  [SUCURSAL_GUADALAJARA]: { lat: 20.67, lng: -103.35 },
};

/** Proyectos que la semilla deja sin ubicar: uno de cada sucursal. */
export const PROYECTOS_SIN_UBICAR: readonly string[] = ["proy-0004", "proy-0008"];

/** Zona de cada proyecto ubicado. */
const ZONA_DE_PROYECTO: Readonly<Record<string, string>> = {
  "proy-0001": "Poniente",
  "proy-0002": "Norte",
  "proy-0003": "Poniente",
  "proy-0005": "Norte",
  "proy-0006": "Occidente",
  "proy-0007": "Sur",
};

interface DefinicionInstalacion {
  tipo: Exclude<TipoUbicacion, "OBRA">;
  sucursalId: string;
  nombre: string;
  zona: string;
}

const INSTALACIONES: readonly DefinicionInstalacion[] = [
  {
    tipo: "OFICINA",
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Oficina corporativa",
    zona: "Poniente",
  },
  {
    tipo: "BASE",
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Base de maquinaria Monterrey",
    zona: "Norte",
  },
  {
    tipo: "BASE",
    sucursalId: SUCURSAL_GUADALAJARA,
    nombre: "Base de maquinaria Guadalajara",
    zona: "Sur",
  },
];

function coordenadasDe(sucursalId: string, semilla: string): Coordenadas {
  const base = COORDENADAS_SUCURSAL[sucursalId];
  if (!base) {
    throw new Error(
      `La sucursal ${sucursalId} no tiene coordenadas en COORDENADAS_SUCURSAL.`,
    );
  }
  return coordenadasCercanas(base, semilla);
}

export function semillaUbicaciones(hoy: FechaISO): UbicacionOperativa[] {
  const obras = semillaProyectos(hoy).flatMap((proyecto) => {
    const zona = ZONA_DE_PROYECTO[proyecto.id];
    if (PROYECTOS_SIN_UBICAR.includes(proyecto.id) || !zona) return [];
    return [
      {
        sucursalId: proyecto.sucursalId,
        tipo: "OBRA" as const,
        nombre: proyecto.nombre,
        zona,
        coordenadas: coordenadasDe(proyecto.sucursalId, proyecto.id),
        proyectoId: proyecto.id,
        creadoEn: proyecto.creadoEn,
        actualizadoEn: proyecto.creadoEn,
      },
    ];
  });
  const alta = `${sumarDias(hoy, -365)}T09:00:00`;
  const instalaciones = INSTALACIONES.map((definicion) => ({
    ...definicion,
    coordenadas: coordenadasDe(definicion.sucursalId, definicion.nombre),
    creadoEn: alta,
    actualizadoEn: alta,
  }));
  return [...instalaciones, ...obras].map((ubicacion, indice) => ({
    id: `ubi-${String(indice + 1).padStart(4, "0")}`,
    ...ubicacion,
  }));
}
