import { sumar } from "@/nucleo/dinero";

import type {
  ClasificacionDeResiduo,
  IdResiduo,
  PartidaDeResiduo,
  TipoDeResiduo,
} from "./tipos";

/*
 * Catálogo fijo de residuos (decisión 6) y su factor de CO2e (decisión 7).
 * Los factores son deducidos de la captura, por validar con Allan: no hay
 * fórmula oficial y la pantalla no los presenta como certificados.
 */

/** Kg de CO2e por kg recolectado de cada tipo: la única fuente de los factores. */
export const FACTOR_CO2E_POR_TIPO: Readonly<Record<IdResiduo, number>> = {
  carton: 0.23,
  basura: 0.25,
  plastico: 0.28,
  madera: 0.24,
  "aceite-usado": 0.27,
  solventes: 0.26,
  estopas: 0.25,
};

export const ETIQUETA_CLASIFICACION: Readonly<Record<ClasificacionDeResiduo, string>> = {
  MANEJO_ESPECIAL: "Manejo especial",
  PELIGROSO: "Peligrosos",
};

export const CLASIFICACIONES: readonly ClasificacionDeResiduo[] = [
  "MANEJO_ESPECIAL",
  "PELIGROSO",
];

function tipo(
  id: IdResiduo,
  nombre: string,
  clasificacion: ClasificacionDeResiduo,
): TipoDeResiduo {
  return { id, nombre, clasificacion, factorCo2e: FACTOR_CO2E_POR_TIPO[id] };
}

/** Cada tipo por su id, con el factor tomado de `FACTOR_CO2E_POR_TIPO`. */
export const TIPO_DE_RESIDUO: Readonly<Record<IdResiduo, TipoDeResiduo>> = {
  carton: tipo("carton", "Cartón", "MANEJO_ESPECIAL"),
  basura: tipo("basura", "Basura", "MANEJO_ESPECIAL"),
  plastico: tipo("plastico", "Plástico", "MANEJO_ESPECIAL"),
  madera: tipo("madera", "Madera", "MANEJO_ESPECIAL"),
  "aceite-usado": tipo("aceite-usado", "Aceite usado", "PELIGROSO"),
  solventes: tipo("solventes", "Solventes", "PELIGROSO"),
  estopas: tipo("estopas", "Estopas contaminadas", "PELIGROSO"),
};

/** Los siete tipos de residuo, manejo especial primero. */
export const TIPOS_DE_RESIDUO: readonly TipoDeResiduo[] = Object.values(TIPO_DE_RESIDUO);

/** Los ids del catálogo, en el mismo orden. */
export const IDS_DE_RESIDUO: readonly IdResiduo[] = TIPOS_DE_RESIDUO.map((t) => t.id);

/** Kg de CO2e de unas partidas: kilos por el factor de cada tipo, sumados a centavos. */
export function co2eDe(partidas: readonly PartidaDeResiduo[]): number {
  return sumar(partidas.map((p) => p.kg * FACTOR_CO2E_POR_TIPO[p.tipo]));
}
