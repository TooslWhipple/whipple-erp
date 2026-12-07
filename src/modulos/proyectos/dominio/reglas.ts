import type { TonoChip } from "@/components/shared";
import { CLASIFICACIONES_GASTO, type ClasificacionGasto } from "@/modulos/catalogos";
import { TASA_IVA, redondearCentavos, sumar } from "@/nucleo/dinero";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO } from "@/nucleo/tipos";

import type { EstadoProyecto, Proyecto } from "./tipos";

/** Estados en el orden de vida de un proyecto. */
export const ESTADOS_PROYECTO: readonly EstadoProyecto[] = [
  "PLANEACION",
  "EN_CURSO",
  "PAUSADO",
  "TERMINADO",
  "CANCELADO",
];

export const ETIQUETA_ESTADO_PROYECTO: Record<EstadoProyecto, string> = {
  PLANEACION: "En planeación",
  EN_CURSO: "En curso",
  PAUSADO: "Pausado",
  TERMINADO: "Terminado",
  CANCELADO: "Cancelado",
};

export const TONO_ESTADO_PROYECTO: Record<EstadoProyecto, TonoChip> = {
  PLANEACION: "morado",
  EN_CURSO: "azul",
  PAUSADO: "ambar",
  TERMINADO: "verde",
  CANCELADO: "neutro",
};

/** Suma de las tres clasificaciones del presupuesto. */
export function presupuestoTotal(proyecto: Pick<Proyecto, "presupuesto">): number {
  return sumar(
    CLASIFICACIONES_GASTO.map((clasificacion) => proyecto.presupuesto[clasificacion]),
  );
}

/** Venta sin IVA menos el presupuesto total: el IVA no es ingreso de la empresa. */
export function rentabilidadEsperada(
  proyecto: Pick<Proyecto, "subtotalVenta" | "presupuesto">,
): number {
  return redondearCentavos(proyecto.subtotalVenta - presupuestoTotal(proyecto));
}

/** Rentabilidad esperada entre la venta sin IVA, como fracción; 0 sin venta. */
export function margenEsperado(proyecto: Proyecto): number {
  return proyecto.subtotalVenta > 0
    ? rentabilidadEsperada(proyecto) / proyecto.subtotalVenta
    : 0;
}

/** Suma de la venta sin IVA de los proyectos en curso. */
export function valorContratado(proyectos: readonly Proyecto[]): number {
  return sumar(
    proyectos
      .filter((proyecto) => proyecto.estado === "EN_CURSO")
      .map((proyecto) => proyecto.subtotalVenta),
  );
}

/** IVA y total de una venta a partir de su subtotal, a la tasa general. */
export function importesDeVenta(
  subtotalVenta: number,
): Pick<Proyecto, "subtotalVenta" | "ivaVenta" | "valorVenta"> {
  const ivaVenta = redondearCentavos(subtotalVenta * TASA_IVA);
  return { subtotalVenta, ivaVenta, valorVenta: sumar([subtotalVenta, ivaVenta]) };
}

/** Cada clasificación con su monto y su parte del presupuesto total (fracción; 0 sin presupuesto). */
export function repartoPresupuesto(
  proyecto: Pick<Proyecto, "presupuesto">,
): { clasificacion: ClasificacionGasto; monto: number; fraccion: number }[] {
  const total = presupuestoTotal(proyecto);
  return CLASIFICACIONES_GASTO.map((clasificacion) => {
    const monto = proyecto.presupuesto[clasificacion];
    return { clasificacion, monto, fraccion: total > 0 ? monto / total : 0 };
  });
}

/**
 * Siguiente clave de proyecto de la sucursal en el año: "PRY-MTY-2026-0003".
 * Recibe las claves de todas las sucursales (`listarTodas`); solo cuentan las
 * de la misma sucursal y año.
 */
export function siguienteClaveProyecto(
  codigoSucursal: string,
  clavesExistentes: readonly string[],
  anio: number,
): string {
  return siguienteFolio(`PRY-${codigoSucursal}`, clavesExistentes, anio);
}

/** El fin estimado, si lo hay, no puede ser anterior al inicio. */
export function fechasCoherentes(
  fechaInicio: FechaISO,
  fechaFinEstimada?: FechaISO,
): boolean {
  return fechaFinEstimada === undefined || fechaFinEstimada >= fechaInicio;
}
