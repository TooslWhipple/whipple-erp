import type { Entidad, Moneda } from "@/nucleo/tipos";

/** Partida de obra que atiende un contratista, en el orden del presupuesto. */
export type PartidaObra =
  | "TERRACERIAS"
  | "CIMENTACION"
  | "ESTRUCTURA"
  | "MUROS"
  | "INST_HIDRAULICAS"
  | "INST_ELECTRICAS"
  | "TECHOS"
  | "ACABADOS";

/** Clasificación de un gasto: alimenta el presupuesto de un proyecto. */
export type ClasificacionGasto = "MATERIALES" | "MANO_DE_OBRA" | "OTROS";

export type Unidad = "PZA" | "M2" | "M3" | "ML" | "KG" | "LOTE" | "SERVICIO" | "HORA";

export type TipoPersona = "FISICA" | "MORAL";

export type TipoProducto = "PRODUCTO" | "SERVICIO";

export type TipoCategoria = "INGRESO" | "EGRESO";

export interface Cliente extends Entidad {
  nombre: string;
  rfc: string;
  tipoPersona: TipoPersona;
  correo?: string;
  telefono?: string;
  contacto?: string;
  diasCredito: number;
  vendedorId?: string;
  activo: boolean;
  notas?: string;
}

export interface Proveedor extends Entidad {
  nombre: string;
  rfc: string;
  correo?: string;
  telefono?: string;
  contacto?: string;
  diasCredito: number;
  banco?: string;
  cuentaBancaria?: string;
  esContratista: boolean;
  partidasObra: PartidaObra[];
  activo: boolean;
  notas?: string;
}

export interface Producto extends Entidad {
  clave: string;
  descripcion: string;
  tipo: TipoProducto;
  unidad: Unidad;
  precioVenta: number;
  costo: number;
  moneda: Moneda;
  /** Fracción: 0, 0.08 o 0.16. */
  tasaIva: number;
  marca?: string;
  modelo?: string;
  inventariable: boolean;
  activo: boolean;
}

export interface Categoria extends Entidad {
  nombre: string;
  tipo: TipoCategoria;
  /** Solo en las de egreso. */
  clasificacion?: ClasificacionGasto;
  activa: boolean;
}
