import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { ParametrosDePersonal } from "../dominio/tipos";
import { repoParametrosDePersonal } from "./repositorios";

/*
 * Parámetros de personal (decisión 9 del sub-plan 16b): una sola fila de
 * empresa con las cargas sociales. Su dueño es este módulo; la pantalla
 * «Reglas» del tablero (sub-plan 17) las edita con `guardarParametrosDePersonal`.
 */

/** La fila única de parámetros de personal. */
export async function parametrosDePersonal(): Promise<ParametrosDePersonal> {
  const [fila] = await repoParametrosDePersonal.listarTodas();
  if (!fila) {
    throw new ErrorDeNegocio(
      "No hay parámetros de personal. Restablece los datos de la demo.",
    );
  }
  return fila;
}

/** Guarda las cargas sociales, en fracción de 0 a 1. */
export async function guardarParametrosDePersonal(parametros: {
  cargasSociales: number;
}): Promise<ParametrosDePersonal> {
  const { cargasSociales } = parametros;
  if (!(Number.isFinite(cargasSociales) && cargasSociales >= 0 && cargasSociales <= 1)) {
    throw new ErrorDeNegocio("Las cargas sociales deben estar entre 0 % y 100 %.");
  }
  const actual = await parametrosDePersonal();
  return repoParametrosDePersonal.actualizar(actual.id, { cargasSociales });
}
