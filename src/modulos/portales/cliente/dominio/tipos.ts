import type { Espacio, OcupacionDeSala, ReservaDeSala } from "@/modulos/espacios";
import type { EstadoCuenta, EstadoDeCuentaCliente, LigaDePago } from "@/modulos/finanzas";
import type { CasoDeServicio } from "@/modulos/inmuebles";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

/*
 * Tipos del portal del cliente (sub-plan 12b, decisiones 10 a 16): el mismo
 * portal para el arrendatario de un local y para el cliente de coworking. Cada
 * fila es una proyección con campos explícitos: nada de otro cliente, ni
 * precios de lista o mínimos, ni bitácoras internas.
 */

export type TipoDeCaso = CasoDeServicio["tipo"];
export type EstatusDeCaso = CasoDeServicio["estatus"];

/** Un local rentado o una oficina rentada del cliente. */
export interface InmuebleDelCliente {
  clave: string;
  tipo: "LOCAL" | "OFICINA";
  nombre: string;
  /** "Plaza · Local A-04" o "Sede · Oficina 07". */
  lugar: string;
  rentaMensual: number;
  desde: FechaISO;
  hasta: FechaISO;
  plazaId?: string;
  localId?: string;
  espacioId?: string;
}

/** Campos explícitos de una renta o recargo: nunca la cuenta completa (sin `notas` ni ids internos). */
export interface FilaDeRenta {
  id: string;
  folio: string;
  descripcion: string;
  fechaEmision: FechaISO;
  fechaVencimiento: FechaISO;
  total: number;
  saldo: number;
  sucursalId: string;
  esRecargo: boolean;
  estado: EstadoCuenta;
  liga?: LigaDePago;
}

/** Proyección de un caso: de la bitácora no sale nada; solo los hitos con su fecha. */
export interface CasoDelCliente {
  id: string;
  folio: string;
  plazaId: string;
  localId?: string;
  tipo: TipoDeCaso;
  estatus: EstatusDeCaso;
  calificacion?: number;
  abiertoEl: MomentoISO;
  hitos: { estatus: EstatusDeCaso; fecha: MomentoISO }[];
}

/** Una sala que el cliente puede reservar, con la ocupación de todos sin su identidad. */
export interface SalaReservable {
  sala: Espacio;
  sedeNombre: string;
  ocupacion: OcupacionDeSala[];
}

/** Los campos de las soluciones apagadas llegan vacíos y `estadoDeCuenta` sin valor. */
export interface DatosDelPortalCliente {
  cliente: { id: string; nombre: string };
  inmuebles: InmuebleDelCliente[];
  rentas: FilaDeRenta[];
  estadoDeCuenta?: EstadoDeCuentaCliente;
  casos: CasoDelCliente[];
  reservas: ReservaDeSala[];
  salasReservables: SalaReservable[];
}

/**
 * Qué secciones encienden sus soluciones: locales y casos con `erp-de-plazas`;
 * rentas con `cobranza-de-rentas` o `alta-de-espacio`; pagar con
 * `pagos-y-conciliacion`; oficinas con `alta-de-espacio`; salas con
 * `plano-de-espacios`; estado de cuenta con `credito-y-estado-de-cuenta`.
 */
export interface OpcionesDelPortalCliente {
  locales: boolean;
  oficinas: boolean;
  rentas: boolean;
  pagos: boolean;
  casos: boolean;
  salas: boolean;
  estadoDeCuenta: boolean;
}

export interface EstadoDelPortalCliente {
  /** La sesión ya cargó y no tiene cliente: ni ligado ni por supervisar el portal. */
  sinCliente: boolean;
  cargando: boolean;
  error: Error | null;
  hoy: FechaISO;
  datos?: DatosDelPortalCliente;
  opciones: OpcionesDelPortalCliente;
}
