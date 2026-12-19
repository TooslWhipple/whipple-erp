import type { TipoDeContenedor } from "./tipos";

/*
 * Listas fijas de la captura de embarques (decisión 4): la captura y los
 * filtros leen de aquí, así que no se contradicen.
 */

/** Navieras con el prefijo de sus contenedores (código del propietario, ISO 6346). */
export const NAVIERAS: readonly { nombre: string; prefijo: string }[] = [
  { nombre: "MSC Mediterranean Shipping", prefijo: "MEDU" },
  { nombre: "Maersk Line", prefijo: "MAEU" },
  { nombre: "COSCO Shipping", prefijo: "COSU" },
  { nombre: "Hapag-Lloyd", prefijo: "HLCU" },
  { nombre: "Evergreen Marine", prefijo: "EGLV" },
  { nombre: "CMA CGM", prefijo: "CMAU" },
  { nombre: "ONE Ocean Network Express", prefijo: "ONEU" },
  { nombre: "TS Lines", prefijo: "TSLU" },
];

/** Puertos de carga en Asia. */
export const PUERTOS_DE_ORIGEN: readonly string[] = [
  "Guangzhou",
  "Shenzhen",
  "Ningbo",
  "Shanghái",
  "Qingdao",
  "Port Klang",
  "Busan",
  "Kaohsiung",
];

/** Puertos de llegada en México. */
export const PUERTOS_DE_DESTINO: readonly string[] = [
  "Manzanillo",
  "Lázaro Cárdenas",
  "Veracruz",
  "Altamira",
  "Mazatlán",
];

export const TIPOS_DE_CONTENEDOR: readonly TipoDeContenedor[] = ["20", "40", "40HC"];

export const ETIQUETA_TIPO_CONTENEDOR: Record<TipoDeContenedor, string> = {
  "20": "20'",
  "40": "40'",
  "40HC": "40' HC",
};
