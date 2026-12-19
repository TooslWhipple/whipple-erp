import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatFecha } from "@/nucleo/formato";

import {
  ETIQUETA_TEMA_DE_ENCUESTA,
  type EncuestaDeSatisfaccion,
} from "../dominio/encuestas";
import { semillaEncuestas } from "./semillas";

export const repoEncuestas: Repositorio<EncuestaDeSatisfaccion> =
  crearRepositorio<EncuestaDeSatisfaccion>({
    coleccion: "copiloto.encuestas",
    etiqueta: "Encuestas de satisfacción",
    prefijoId: "enc",
    porSucursal: true,
    semilla: semillaEncuestas,
    describir: (encuesta) =>
      `${ETIQUETA_TEMA_DE_ENCUESTA[encuesta.tema]} · calificación ${encuesta.calificacion} del ${formatFecha(encuesta.fecha)}`,
  });
