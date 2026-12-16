import type { MomentoISO } from "../tipos";

/** Tema de una foto del catálogo de demostración: giros de locales y trabajos de mantenimiento. */
export type CategoriaFoto =
  | "local-alimentos"
  | "local-bienestar"
  | "local-moda"
  | "local-salud"
  | "local-servicios"
  | "local-vacio"
  | "mantenimiento-clima"
  | "mantenimiento-electrico"
  | "mantenimiento-impermeabilizacion"
  | "mantenimiento-limpieza"
  | "mantenimiento-pintura"
  | "mantenimiento-plomeria";

/** Referencia a un archivo: el contenido vive en `public/` (catálogo) o en IndexedDB (subido), nunca en una colección. */
export interface ArchivoAdjunto {
  id: string;
  nombre: string;
  tipo: string;
  tamano: number;
  origen: "CATALOGO" | "SUBIDO";
  /** Solo en los de catálogo: dirección pública de la foto. */
  ruta?: string;
  creadoEn: MomentoISO;
}
