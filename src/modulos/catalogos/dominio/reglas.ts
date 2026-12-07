import { TASA_IVA } from "@/nucleo/dinero";
import { normalizarRfc } from "@/nucleo/rfc";

import type {
  ClasificacionGasto,
  PartidaObra,
  Producto,
  Proveedor,
  TipoCategoria,
  TipoPersona,
  TipoProducto,
  Unidad,
} from "./tipos";

/** Partidas de obra en el orden del presupuesto (el de `ETIQUETA_PARTIDA`). */
export const PARTIDAS_OBRA: readonly PartidaObra[] = [
  "TERRACERIAS",
  "CIMENTACION",
  "ESTRUCTURA",
  "MUROS",
  "INST_HIDRAULICAS",
  "INST_ELECTRICAS",
  "TECHOS",
  "ACABADOS",
];

export const ETIQUETA_PARTIDA: Record<PartidaObra, string> = {
  TERRACERIAS: "Terracerías",
  CIMENTACION: "Cimentación",
  ESTRUCTURA: "Estructura",
  MUROS: "Muros",
  INST_HIDRAULICAS: "Instalaciones hidráulicas",
  INST_ELECTRICAS: "Instalaciones eléctricas",
  TECHOS: "Techos",
  ACABADOS: "Acabados",
};

/** Clasificaciones de gasto en el orden del presupuesto de un proyecto. */
export const CLASIFICACIONES_GASTO: readonly ClasificacionGasto[] = [
  "MATERIALES",
  "MANO_DE_OBRA",
  "OTROS",
];

export const ETIQUETA_CLASIFICACION: Record<ClasificacionGasto, string> = {
  MATERIALES: "Materiales",
  MANO_DE_OBRA: "Mano de obra",
  OTROS: "Otros",
};

export const UNIDADES: readonly Unidad[] = [
  "PZA",
  "M2",
  "M3",
  "ML",
  "KG",
  "LOTE",
  "SERVICIO",
  "HORA",
];

export const ETIQUETA_UNIDAD: Record<Unidad, string> = {
  PZA: "pza",
  M2: "m²",
  M3: "m³",
  ML: "ml",
  KG: "kg",
  LOTE: "lote",
  SERVICIO: "servicio",
  HORA: "hora",
};

/** Tasas de IVA que admite un producto, como fracción. */
export const TASAS_IVA: readonly number[] = [0, 0.08, TASA_IVA];

export const ETIQUETA_TIPO_PERSONA: Record<TipoPersona, string> = {
  FISICA: "Física",
  MORAL: "Moral",
};

export const ETIQUETA_TIPO_PRODUCTO: Record<TipoProducto, string> = {
  PRODUCTO: "Producto",
  SERVICIO: "Servicio",
};

export const ETIQUETA_TIPO_CATEGORIA: Record<TipoCategoria, string> = {
  INGRESO: "Ingreso",
  EGRESO: "Egreso",
};

/** Clave de producto para comparar y guardar: sin espacios en los extremos y en mayúsculas. */
export function normalizarClave(clave: string): string {
  return clave.trim().toUpperCase();
}

/** ¿Algún registro del padrón, distinto de `idPropio`, ya usa ese RFC? */
export function rfcEnUso(
  rfc: string,
  padron: readonly { id: string; rfc: string }[],
  idPropio?: string,
): boolean {
  const buscado = normalizarRfc(rfc);
  return padron.some(
    (registro) => registro.id !== idPropio && normalizarRfc(registro.rfc) === buscado,
  );
}

/** ¿Algún producto, distinto de `idPropio`, ya usa esa clave? */
export function claveEnUso(
  clave: string,
  productos: readonly Producto[],
  idPropio?: string,
): boolean {
  const buscada = normalizarClave(clave);
  return productos.some(
    (producto) => producto.id !== idPropio && normalizarClave(producto.clave) === buscada,
  );
}

/** Activos, contratistas y con esa partida: los candidatos a invitar a una licitación. */
export function proveedoresDePartida(
  padron: readonly Proveedor[],
  partida: PartidaObra,
): Proveedor[] {
  return padron.filter(
    (proveedor) =>
      proveedor.activo &&
      proveedor.esContratista &&
      proveedor.partidasObra.includes(partida),
  );
}
