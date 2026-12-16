import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { Desarrollo, Lote } from "../dominio/tipos";
import { semillaDesarrollos, semillaLotes } from "./semillas";

/* Ambas son de sucursal: `listar` muestra las de la sucursal activa (o todas con «Todas»). */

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
