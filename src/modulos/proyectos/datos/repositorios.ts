import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { Proyecto } from "../dominio/tipos";
import { semillaProyectos } from "./semillas";

/** Proyectos por sucursal: `listar` muestra los de la sucursal activa (o todos con "Todas"). */
export const repoProyectos: Repositorio<Proyecto> = crearRepositorio<Proyecto>({
  coleccion: "proyectos.proyectos",
  etiqueta: "Proyectos",
  prefijoId: "proy",
  porSucursal: true,
  semilla: semillaProyectos,
  describir: (proyecto) => `${proyecto.clave} ${proyecto.nombre}`,
});
