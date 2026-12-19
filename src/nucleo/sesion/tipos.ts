import type { Entidad } from "../tipos";

export interface Empresa extends Entidad {
  razonSocial: string;
  rfc: string;
  regimenFiscal: string;
  codigoPostal: string;
  activa: boolean;
}

export interface Sucursal extends Entidad {
  empresaId: string;
  codigo: string;
  nombre: string;
  ciudad: string;
  activa: boolean;
}

export interface Rol extends Entidad {
  nombre: string;
  descripcion: string;
  alcance: "SUCURSAL" | "GLOBAL";
  deSistema: boolean;
  permisos: string[];
  rutaInicial: string;
}

export interface Usuario extends Entidad {
  nombre: string;
  correo: string;
  cargo: string;
  rolId: string;
  sucursalId: string;
  activo: boolean;
  esVendedor: boolean;
  proveedorId?: string;
  /** El cliente de un usuario del portal del cliente (sub-plan 12b). */
  clienteId?: string;
  /** El inversionista ligado, sub-plan 20 del catálogo 88. */
  inversionistaId?: string;
  /** El paciente ligado, sub-plan 20b del catálogo 88. */
  pacienteId?: string;
}
