import type { IdModulo } from "../modulos/tipos";
import type { FechaISO } from "../tipos";

export type SeveridadAlerta = "INFO" | "ATENCION" | "URGENTE";

/** Aviso calculado al consultarlo; no se guarda. */
export interface Alerta {
  /** Estable: `"<regla>:<id del registro>"`. */
  id: string;
  /** `"<modulo>.<nombre>"`, p. ej. `"finanzas.cuenta-vencida"`. */
  regla: string;
  etiquetaRegla: string;
  modulo: IdModulo;
  severidad: SeveridadAlerta;
  titulo: string;
  detalle: string;
  fecha: FechaISO;
  /** Adónde lleva. */
  ruta: string;
  /** Quién la ve. */
  permiso: string;
  sucursalId?: string;
}
