import { normalizarBusqueda } from "@/nucleo/formato";

import type { Cliente } from "../dominio/tipos";
import {
  situacionDeRegistro,
  type RegistroDeFuente,
  type SituacionDeRegistro,
} from "./dominio/coincidencia";

/** Pestañas de la pantalla: la cola, los vinculados, los sin coincidencia y lo ya decidido. */
export type PestanaIdentidad =
  "POR_REVISAR" | "VINCULADOS" | "SIN_COINCIDENCIA" | "HISTORIAL";

export interface FilaDeRegistro {
  registro: RegistroDeFuente;
  situacion: SituacionDeRegistro;
}

export function filasDeRegistros(
  registros: readonly RegistroDeFuente[],
  clientes: readonly Cliente[],
): FilaDeRegistro[] {
  return registros.map((registro) => ({
    registro,
    situacion: situacionDeRegistro(registro, clientes),
  }));
}

/** El mejor puntaje de un registro por revisar; 0 en cualquier otra situación. */
export function puntajeDeFila(fila: FilaDeRegistro): number {
  return fila.situacion.tipo === "POR_REVISAR" ? fila.situacion.candidatos[0].puntaje : 0;
}

function enPestana(fila: FilaDeRegistro, pestana: PestanaIdentidad): boolean {
  switch (pestana) {
    case "POR_REVISAR":
      return fila.situacion.tipo === "POR_REVISAR";
    case "VINCULADOS":
      return fila.situacion.tipo === "VINCULADO";
    case "SIN_COINCIDENCIA":
      return fila.situacion.tipo === "SIN_COINCIDENCIA";
    case "HISTORIAL":
      return fila.registro.decision !== undefined;
  }
}

/** Las filas de una pestaña: la cola con los cruces fuertes primero; el historial, lo más reciente primero. */
export function registrosDePestana(
  filas: readonly FilaDeRegistro[],
  pestana: PestanaIdentidad,
): FilaDeRegistro[] {
  const deLaPestana = filas.filter((fila) => enPestana(fila, pestana));
  if (pestana === "POR_REVISAR") {
    return deLaPestana.sort(
      (a, b) =>
        puntajeDeFila(b) - puntajeDeFila(a) ||
        a.registro.nombre.localeCompare(b.registro.nombre),
    );
  }
  if (pestana === "HISTORIAL") {
    return deLaPestana.sort((a, b) =>
      (b.registro.decision?.decididoEn ?? "").localeCompare(
        a.registro.decision?.decididoEn ?? "",
      ),
    );
  }
  return deLaPestana.sort((a, b) => a.registro.nombre.localeCompare(b.registro.nombre));
}

export function conteoPorPestana(
  filas: readonly FilaDeRegistro[],
): Record<PestanaIdentidad, number> {
  return {
    POR_REVISAR: filas.filter((f) => enPestana(f, "POR_REVISAR")).length,
    VINCULADOS: filas.filter((f) => enPestana(f, "VINCULADOS")).length,
    SIN_COINCIDENCIA: filas.filter((f) => enPestana(f, "SIN_COINCIDENCIA")).length,
    HISTORIAL: filas.filter((f) => enPestana(f, "HISTORIAL")).length,
  };
}

/** Búsqueda por nombre o RFC, sin acentos ni mayúsculas. */
export function buscarRegistros(
  filas: readonly FilaDeRegistro[],
  texto: string,
): FilaDeRegistro[] {
  const buscado = normalizarBusqueda(texto);
  if (buscado === "") {
    return [...filas];
  }
  return filas.filter((fila) =>
    normalizarBusqueda(`${fila.registro.nombre} ${fila.registro.rfc ?? ""}`).includes(
      buscado,
    ),
  );
}
