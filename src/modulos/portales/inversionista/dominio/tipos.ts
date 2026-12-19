import type { Entidad, FechaISO } from "@/nucleo/tipos";

/*
 * Modelo del portal de inversionistas (sub-plan 20 del catálogo 88, decisión
 * 3): diseño propio, por validar con Allan. Todo es de empresa (sin
 * sucursal) y el inversionista solo lee.
 */

export type TipoDeMovimiento = "APORTACION" | "DISTRIBUCION";

export interface Inversionista extends Entidad {
  nombre: string;
  correo: string;
  activo: boolean;
}

export interface Fondo extends Entidad {
  nombre: string;
  estrategia: string;
  fechaDeInicio: FechaISO;
  /** En pesos. */
  capitalObjetivo: number;
}

export interface CompromisoDeCapital extends Entidad {
  inversionistaId: string;
  fondoId: string;
  /** En pesos. */
  montoComprometido: number;
  fecha: FechaISO;
}

export interface MovimientoDeCapital extends Entidad {
  inversionistaId: string;
  fondoId: string;
  tipo: TipoDeMovimiento;
  /** En pesos, siempre positivo: el tipo dice si entra o sale. */
  monto: number;
  fecha: FechaISO;
  concepto: string;
}

export interface ReporteDeFondo extends Entidad {
  fondoId: string;
  /** «AAAA-T1» a «AAAA-T4». */
  trimestre: string;
  fechaDeCorte: FechaISO;
  /** Valor neto de todo el fondo al corte, en pesos. */
  valorNeto: number;
  comentario: string;
}

/** Lo que lee el portal de un inversionista; todo recortado a él. */
export interface DatosDelPortalInversionista {
  inversionista: Inversionista;
  fondos: Fondo[];
  compromisos: CompromisoDeCapital[];
  /** Solo los suyos. */
  movimientos: MovimientoDeCapital[];
  reportes: ReporteDeFondo[];
  /** fondoId → trimestre → aportaciones acumuladas de todos al corte. */
  aportadoDelFondo: Record<string, Record<string, number>>;
}

export interface PosicionEnFondo {
  fondoId: string;
  comprometido: number;
  aportado: number;
  porLlamar: number;
  distribuido: number;
  participacion: number;
  valorParticipacion: number;
  /** `null` sin aportaciones. */
  multiplo: number | null;
}

export interface ResumenDelInversionista {
  comprometido: number;
  aportado: number;
  porLlamar: number;
  distribuido: number;
  valorActual: number;
  multiplo: number | null;
}

export interface PuntoDeValor {
  trimestre: string;
  valor: number;
}

export interface EstadoDeCuentaTrimestral {
  valorInicial: number;
  aportaciones: number;
  distribuciones: number;
  plusvalia: number;
  valorFinal: number;
}

export type FiltroDeTipo = "TODOS" | TipoDeMovimiento;

export interface FiltroDeMovimientos {
  tipo: FiltroDeTipo;
  fondoId?: string;
}

export interface TotalesDeMovimientos {
  aportaciones: number;
  distribuciones: number;
}
