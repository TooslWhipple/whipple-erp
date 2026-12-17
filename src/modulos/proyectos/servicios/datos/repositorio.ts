import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { ServicioContratado } from "../dominio/tipos";
import { semillaServicios } from "./semillas";

/** Servicios contratados por sucursal: `listar` muestra los de la sucursal activa (o todos con "Todas"). */
export const repoServicios: Repositorio<ServicioContratado> =
  crearRepositorio<ServicioContratado>({
    coleccion: "proyectos.servicios",
    etiqueta: "Servicios contratados",
    prefijoId: "srv",
    porSucursal: true,
    semilla: semillaServicios,
    describir: (servicio) => `${servicio.folio} ${servicio.nombre}`,
  });
