import type { Entidad, FechaISO } from "@/nucleo/tipos";

/** Los productos a los que se exporta (decisión 2 del 20c): nombres de producto, no de clientes. */
export type DestinoErp = "DYNAMICS_365" | "SAP_BUSINESS_ONE" | "ODOO";

/** Lo que se puede mandar al ERP externo. */
export type EntidadSincronizable = "POLIZAS" | "CLIENTES" | "PROVEEDORES";

/** `SIN_DATOS`: no había registros que mandar; `CON_RECHAZOS`: alguno no pasó la validación. */
export type EstadoDeLote = "ENVIADO" | "CON_RECHAZOS" | "SIN_DATOS";

/** Configuración de la sincronización: una sola fila de empresa (decisión 6). */
export interface ConfiguracionDeIntegracion extends Entidad {
  destino: DestinoErp;
  /** Las entidades que manda el envío automático. */
  entidadesActivas: EntidadSincronizable[];
  /** Si sincroniza sola cada día. */
  automatica: boolean;
}

/** Un registro que no se exportó y por qué. */
export interface RechazoDeSincronizacion {
  /** El folio de la póliza o el nombre del tercero. */
  referencia: string;
  motivo: string;
}

/** Una sincronización: lo que se mandó, lo que se rechazó y quién la corrió (decisión 5). */
export interface LoteDeSincronizacion extends Entidad {
  destino: DestinoErp;
  entidad: EntidadSincronizable;
  /** «AAAA-MM»; solo en pólizas. */
  periodo?: string;
  /** La sucursal activa al sincronizar; solo en pólizas. */
  sucursalId?: string;
  fecha: FechaISO;
  /** Pólizas o terceros, no renglones del CSV. */
  enviados: number;
  rechazados: number;
  /** Los primeros rechazos con su motivo. */
  motivosDeRechazo: RechazoDeSincronizacion[];
  estado: EstadoDeLote;
  automatico: boolean;
  usuarioId: string;
}
