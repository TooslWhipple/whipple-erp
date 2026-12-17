import type { ArchivoAdjunto } from "@/nucleo/archivos";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Tipos de espacios (coworking: oficinas y salas), sub-plan 12b del catálogo
 * 88. Diseño propio, por validar con Allan, salvo lo que muestran las capturas
 * del plano de disponibilidad y del alta de oficina.
 */

export type TipoDeEspacio = "OFICINA_PRIVADA" | "OFICINA_COMPARTIDA" | "SALA_DE_JUNTAS";

/** Se deriva de los contratos y apartados; nunca se guarda (decisión 3). */
export type EstadoDeOficina = "LIBRE" | "APARTADA" | "RENTADA";

export type EstadoDePublicacion = "BORRADOR" | "PUBLICADO";

/** Un rectángulo fijo del lienzo del piso donde puede vivir un espacio (decisión 2). */
export interface LugarDeSede {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PisoDeSede {
  id: string;
  nombre: string;
  lugares: LugarDeSede[];
}

export interface SedeDeEspacios extends EntidadDeSucursal {
  nombre: string;
  ciudad: string;
  pisos: PisoDeSede[];
}

/** Las tres casillas de publicación de la captura del alta. */
export interface Publicacion {
  enDisponibilidad: boolean;
  enLinkProspectos: boolean;
  reservableEnApp: boolean;
}

export interface Espacio extends EntidadDeSucursal {
  sedeId: string;
  pisoId: string;
  lugarId: string;
  tipo: TipoDeEspacio;
  nombre: string;
  capacidad: number;
  superficieM2: number;
  servicios: string[];
  fotos: ArchivoAdjunto[];
  publicacion: Publicacion;
  estado: EstadoDePublicacion;
}

/** Tarifario por sede y tipo: mensual para oficinas, por hora para salas. */
export interface TarifaDeEspacio extends EntidadDeSucursal {
  sedeId: string;
  tipo: TipoDeEspacio;
  monto: number;
  unidad: "MES" | "HORA";
}

export interface ApartadoDeOficina extends EntidadDeSucursal {
  espacioId: string;
  prospecto: { nombre: string; contacto?: string };
  apartadoEl: MomentoISO;
  venceEl: MomentoISO;
  liberadoEl?: MomentoISO;
}

export interface ContratoDeOficina extends EntidadDeSucursal {
  /** COF-AAAA-NNNN. */
  folio: string;
  espacioId: string;
  clienteId: string;
  inicio: FechaISO;
  fin: FechaISO;
  rentaMensual: number;
  depositoMeses: number;
  estado: "VIGENTE" | "TERMINADO";
  terminadoEl?: FechaISO;
}

export type EstadoDeReserva = "RESERVADA" | "EN_CURSO" | "COMPLETADA" | "CANCELADA";

/** Una reserva de sala: horas enteras contiguas de un día (decisión 5). */
export interface ReservaDeSala extends EntidadDeSucursal {
  espacioId: string;
  clienteId: string;
  fecha: FechaISO;
  horaInicio: number;
  horaFin: number;
  estado: EstadoDeReserva;
  checkInEl?: MomentoISO;
  checkOutEl?: MomentoISO;
}

/** Lo único que el portal ve de una reserva ajena: sin cliente. */
export type OcupacionDeSala = Pick<
  ReservaDeSala,
  "espacioId" | "fecha" | "horaInicio" | "horaFin" | "estado"
>;

/** Un visitante registrado en la recepción de una sede (decisión 9). */
export interface VisitaDeRecepcion extends EntidadDeSucursal {
  sedeId: string;
  nombre: string;
  empresa?: string;
  /** A quién visita. */
  anfitrion: string;
  motivo: string;
  /** Número de gafete entregado. */
  gafete?: string;
  llegadaEl: MomentoISO;
  salidaEl?: MomentoISO;
}
