import type { Categoria } from "@/modulos/catalogos";
import type { CuentaBase, CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import type { Proyecto } from "@/modulos/proyectos";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Resultado operativo por proyecto con la regla de resultado consolidado:
 * ingreso y egreso sobre el subtotal (sin
 * IVA, comparable con el estado de resultados), solo cuentas en MXN y no
 * canceladas, emitidas en el periodo. Cobrado y pagado son la suma de
 * `pagado` (con IVA). El desglose por categoría es de cada proyecto.
 */

export interface DesgloseCategoria {
  /** `null`: cuentas sin categoría. */
  categoriaId: string | null;
  nombre: string;
  tipo: "INGRESO" | "EGRESO";
  monto: number;
}

export interface ResultadoProyecto {
  proyectoId: string;
  clave: string;
  nombre: string;
  ingreso: number;
  egreso: number;
  utilidad: number;
  /** Fracción: utilidad / ingreso; cero sin ingreso. */
  margen: number;
  /** Con IVA. */
  cobrado: number;
  /** Con IVA. */
  pagado: number;
  categorias: DesgloseCategoria[];
}

export const SIN_CATEGORIA = "Sin categoría";

function cuentaQueCuenta(cuenta: CuentaBase, desde: FechaISO, hasta: FechaISO): boolean {
  return (
    !cuenta.cancelada &&
    cuenta.moneda === "MXN" &&
    cuenta.fechaEmision >= desde &&
    cuenta.fechaEmision <= hasta
  );
}

function desglose(
  cuentas: readonly CuentaBase[],
  tipo: DesgloseCategoria["tipo"],
  nombreCategoria: ReadonlyMap<string, string>,
): DesgloseCategoria[] {
  const montos = new Map<string | null, number[]>();
  for (const cuenta of cuentas) {
    const categoriaId = cuenta.categoriaId ?? null;
    montos.set(categoriaId, [...(montos.get(categoriaId) ?? []), cuenta.subtotal]);
  }
  return [...montos].map(([categoriaId, importes]) => ({
    categoriaId,
    nombre:
      categoriaId === null
        ? SIN_CATEGORIA
        : (nombreCategoria.get(categoriaId) ?? SIN_CATEGORIA),
    tipo,
    monto: sumar(importes),
  }));
}

/**
 * Un renglón por proyecto con cuentas en el periodo, ordenados por clave.
 * Los proyectos sin cuentas en el periodo no aparecen.
 */
export function resultadoPorProyecto(
  proyectos: readonly Proyecto[],
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  categorias: readonly Categoria[],
  desde: FechaISO,
  hasta: FechaISO,
): ResultadoProyecto[] {
  const nombreCategoria = new Map(
    categorias.map((categoria) => [categoria.id, categoria.nombre]),
  );
  const deProyecto = <T extends CuentaBase>(cuentas: readonly T[], proyectoId: string) =>
    cuentas.filter(
      (cuenta) =>
        cuenta.proyectoId === proyectoId && cuentaQueCuenta(cuenta, desde, hasta),
    );

  return proyectos
    .map((proyecto): ResultadoProyecto | null => {
      const porCobrar = deProyecto(cuentasPorCobrar, proyecto.id);
      const porPagar = deProyecto(cuentasPorPagar, proyecto.id);
      if (porCobrar.length === 0 && porPagar.length === 0) {
        return null;
      }
      const ingreso = sumar(porCobrar.map((cuenta) => cuenta.subtotal));
      const egreso = sumar(porPagar.map((cuenta) => cuenta.subtotal));
      const utilidad = redondearCentavos(ingreso - egreso);
      return {
        proyectoId: proyecto.id,
        clave: proyecto.clave,
        nombre: proyecto.nombre,
        ingreso,
        egreso,
        utilidad,
        margen: ingreso === 0 ? 0 : utilidad / ingreso,
        cobrado: sumar(porCobrar.map((cuenta) => cuenta.pagado)),
        pagado: sumar(porPagar.map((cuenta) => cuenta.pagado)),
        categorias: [
          ...desglose(porCobrar, "INGRESO", nombreCategoria),
          ...desglose(porPagar, "EGRESO", nombreCategoria),
        ],
      };
    })
    .filter((renglon): renglon is ResultadoProyecto => renglon !== null)
    .sort((a, b) => a.clave.localeCompare(b.clave, "es-MX"));
}
