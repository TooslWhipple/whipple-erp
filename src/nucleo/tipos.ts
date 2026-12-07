/** Fecha de calendario sin hora: "AAAA-MM-DD". */
export type FechaISO = string;

/** Instante con hora en ISO 8601 (con el desfase local). */
export type MomentoISO = string;

export type Moneda = "MXN" | "USD";

export interface Entidad {
  id: string;
  creadoEn: MomentoISO;
  actualizadoEn: MomentoISO;
}

export interface EntidadDeSucursal extends Entidad {
  sucursalId: string;
}

/**
 * Lo que recibe `crear`: la entidad sin los campos que pone el repositorio. En
 * una entidad de sucursal, `sucursalId` es opcional (se toma la activa).
 */
export type DatosNuevos<T extends Entidad> = T extends EntidadDeSucursal
  ? Omit<T, "id" | "creadoEn" | "actualizadoEn" | "sucursalId"> & { sucursalId?: string }
  : Omit<T, "id" | "creadoEn" | "actualizadoEn">;

/** Error de una regla de negocio: su mensaje se muestra tal cual al usuario. */
export class ErrorDeNegocio extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeNegocio";
  }
}
