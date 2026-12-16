import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatFecha } from "@/nucleo/formato";

import { ETIQUETA_ESTADO_CIERRE, type CierreDiario } from "../dominio/cierres";
import { semillaCierresDiarios } from "./semillas-cierres";

/* Cierres diarios de los asesores (sub-plan 07, decisión 16): por sucursal. */
export const repoCierresDiarios: Repositorio<CierreDiario> =
  crearRepositorio<CierreDiario>({
    coleccion: "finanzas.cierresDiarios",
    etiqueta: "Cierres diarios",
    prefijoId: "cie",
    porSucursal: true,
    semilla: semillaCierresDiarios,
    describir: (cierre) =>
      `Cierre del ${formatFecha(cierre.fecha)} (${ETIQUETA_ESTADO_CIERRE[cierre.estado].toLowerCase()})`,
  });
