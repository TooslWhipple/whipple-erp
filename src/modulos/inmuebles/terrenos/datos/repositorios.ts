import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { Desarrollo, Geocerca, Lote } from "../dominio/tipos";
import { semillaDesarrollos, semillaGeocercas, semillaLotes } from "./semillas";

/* Desarrollos y lotes son de sucursal: `listar` muestra los de la sucursal activa (o todos con «Todas»). */

export const repoDesarrollos: Repositorio<Desarrollo> = crearRepositorio<Desarrollo>({
  coleccion: "inmuebles.desarrollos",
  etiqueta: "Desarrollos",
  prefijoId: "des",
  porSucursal: true,
  semilla: semillaDesarrollos,
  describir: (desarrollo) => desarrollo.nombre,
});

export const repoLotes: Repositorio<Lote> = crearRepositorio<Lote>({
  coleccion: "inmuebles.lotes",
  etiqueta: "Lotes",
  prefijoId: "lot",
  porSucursal: true,
  semilla: semillaLotes,
  describir: (lote) => `Lote ${lote.clave}`,
});

/* Las geocercas no son de sucursal: un terreno se evalúa contra todas. */

export const repoGeocercas: Repositorio<Geocerca> = crearRepositorio<Geocerca>({
  coleccion: "inmuebles.geocercas",
  etiqueta: "Geocercas",
  prefijoId: "geo",
  semilla: semillaGeocercas,
  describir: (geocerca) => geocerca.nombre,
});
