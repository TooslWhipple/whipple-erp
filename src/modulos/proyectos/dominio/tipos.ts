import type { ClasificacionGasto } from "@/modulos/catalogos";
import type { EntidadDeSucursal, FechaISO } from "@/nucleo/tipos";

export type EstadoProyecto =
  "PLANEACION" | "EN_CURSO" | "PAUSADO" | "TERMINADO" | "CANCELADO";

export interface Proyecto extends EntidadDeSucursal {
  /** "PRY-<código de sucursal>-AAAA-NNNN". */
  clave: string;
  nombre: string;
  clienteId: string;
  responsableId: string;
  estado: EstadoProyecto;
  fechaInicio: FechaISO;
  fechaFinEstimada?: FechaISO;
  ubicacion?: string;
  descripcion?: string;
  /** Venta sin IVA. */
  subtotalVenta: number;
  ivaVenta: number;
  /** Venta con IVA: subtotal más IVA. */
  valorVenta: number;
  /** Presupuesto de costo, sin IVA, por clasificación de gasto. */
  presupuesto: Record<ClasificacionGasto, number>;
}
