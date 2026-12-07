import type { Cliente, Producto } from "@/modulos/catalogos";
import { sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import { estadoVisibleCotizacion } from "../dominio/documentos";
import type { Cotizacion, EstadoVisibleCotizacion, Prospecto } from "../dominio/tipos";
import { deVendedor, visiblesPara } from "../dominio/visibilidad";

export type FiltroEstadoCotizacion = EstadoVisibleCotizacion | "TODAS";

export const ESTADOS_FILTRO_COTIZACION: readonly EstadoVisibleCotizacion[] = [
  "BORRADOR",
  "ENVIADA",
  "VENCIDA",
  "ACEPTADA",
  "RECHAZADA",
];

/** Lo que ve quien entra (decisión 7), filtrado por vendedor (solo con ver-equipo). */
export function cotizacionesVisibles(
  cotizaciones: readonly Cotizacion[],
  alcance: { usuarioId: string | undefined; verEquipo: boolean },
  vendedorId: string,
): Cotizacion[] {
  const visibles = visiblesPara(cotizaciones, alcance.usuarioId, alcance.verEquipo);
  return alcance.verEquipo ? deVendedor(visibles, vendedorId) : visibles;
}

/** Cuántas hay en cada estado visible, más el total. */
export function conteoPorEstado(
  cotizaciones: readonly Cotizacion[],
  hoy: FechaISO,
): Record<FiltroEstadoCotizacion, number> {
  const conteo: Record<FiltroEstadoCotizacion, number> = {
    TODAS: cotizaciones.length,
    BORRADOR: 0,
    ENVIADA: 0,
    VENCIDA: 0,
    ACEPTADA: 0,
    RECHAZADA: 0,
  };
  for (const cotizacion of cotizaciones) {
    conteo[estadoVisibleCotizacion(cotizacion, hoy)] += 1;
  }
  return conteo;
}

export function filtrarPorEstado(
  cotizaciones: readonly Cotizacion[],
  estado: FiltroEstadoCotizacion,
  hoy: FechaISO,
): Cotizacion[] {
  return estado === "TODAS"
    ? [...cotizaciones]
    : cotizaciones.filter((c) => estadoVisibleCotizacion(c, hoy) === estado);
}

/** Importe con IVA de las cotizaciones en un estado visible. */
export function importeEnEstado(
  cotizaciones: readonly Cotizacion[],
  estado: EstadoVisibleCotizacion,
  hoy: FechaISO,
): number {
  return sumar(filtrarPorEstado(cotizaciones, estado, hoy).map((c) => c.total));
}

/** A quién va la cotización: el cliente o, si no hay, el prospecto. */
export function nombreDestinatario(
  cotizacion: Pick<Cotizacion, "clienteId" | "prospectoId">,
  clientes: readonly Pick<Cliente, "id" | "nombre">[],
  prospectos: readonly Pick<Prospecto, "id" | "empresa">[],
): string {
  if (cotizacion.clienteId) {
    return (
      clientes.find((c) => c.id === cotizacion.clienteId)?.nombre ??
      "Cliente no encontrado"
    );
  }
  const prospecto = prospectos.find((p) => p.id === cotizacion.prospectoId);
  return prospecto ? `${prospecto.empresa} (prospecto)` : "Prospecto no encontrado";
}

/** Productos que se pueden vender en un documento: activos y en MXN (decisión 17). */
export function productosVendibles(productos: readonly Producto[]): Producto[] {
  return productos
    .filter((p) => p.activo && p.moneda === "MXN")
    .sort((a, b) => a.clave.localeCompare(b.clave));
}
