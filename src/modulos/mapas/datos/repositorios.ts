import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import { ETIQUETA_TIPO_UBICACION } from "../dominio/operativo";
import type { UbicacionOperativa } from "../dominio/tipos";
import { semillaUbicaciones } from "./semillas";

/** Ubicaciones por sucursal: `listar` muestra las de la sucursal activa (o todas con "Todas"). */
export const repoUbicaciones: Repositorio<UbicacionOperativa> =
  crearRepositorio<UbicacionOperativa>({
    coleccion: "mapas.ubicaciones",
    etiqueta: "Ubicaciones operativas",
    prefijoId: "ubi",
    porSucursal: true,
    semilla: semillaUbicaciones,
    describir: (ubicacion) =>
      `${ETIQUETA_TIPO_UBICACION[ubicacion.tipo]} ${ubicacion.nombre} · zona ${ubicacion.zona}`,
  });
