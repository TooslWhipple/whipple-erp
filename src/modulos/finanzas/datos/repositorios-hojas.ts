import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import {
  ETIQUETA_ESTADO_HOJA,
  type HojaDeRecuperacion,
} from "../dominio/hojas-recuperacion";
import { semillaHojasRecuperacion } from "./semillas-hojas";

/* Hojas de recuperación (sub-plan 09 del catálogo 88, decisión 24): de sucursal. */

export const repoHojasRecuperacion: Repositorio<HojaDeRecuperacion> =
  crearRepositorio<HojaDeRecuperacion>({
    coleccion: "finanzas.hojasRecuperacion",
    etiqueta: "Hojas de recuperación",
    prefijoId: "hoj",
    porSucursal: true,
    semilla: semillaHojasRecuperacion,
    describir: (hoja) =>
      `${hoja.folio} ${hoja.concepto} (${ETIQUETA_ESTADO_HOJA[hoja.estado]})`,
  });
