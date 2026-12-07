import type { TonoChip } from "@/components/shared";
import type { Cliente } from "@/modulos/catalogos";
import type { EstadoProyecto, Proyecto } from "@/modulos/proyectos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  alertasObra,
  indicadoresObra,
  presupuestoProyecto,
  semaforoDeObra,
} from "../dominio/obra";
import type {
  ContratoObra,
  CorteSemanal,
  EstimacionObra,
  Semaforo,
} from "../dominio/tipos";

/** Texto del semáforo de una obra: nada se comunica solo con color. */
export const ETIQUETA_SEMAFORO: Readonly<Record<Semaforo, string>> = {
  VERDE: "En control",
  AMARILLO: "Atención",
  ROJO: "Crítica",
};

export const TONO_SEMAFORO: Readonly<Record<Semaforo, TonoChip>> = {
  VERDE: "verde",
  AMARILLO: "ambar",
  ROJO: "rojo",
};

/** Un renglón de la lista de control de obra: un proyecto con sus indicadores. */
export interface FilaControl {
  proyecto: Proyecto;
  cliente: string;
  contratos: number;
  /** Suma de los contratos de obra del proyecto. */
  montoContratado: number;
  /** `null` si el proyecto no tiene contratos. */
  avanceFisico: number | null;
  avancePlaneado: number | null;
  spi: number | null;
  cpi: number | null;
  semaforo: Semaforo | null;
  alertas: number;
}

/** Proyectos con los indicadores de su obra a `hoy`, en el orden de su clave. */
export function filasControl(
  proyectos: readonly Proyecto[],
  clientes: readonly Pick<Cliente, "id" | "nombre">[],
  contratos: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): FilaControl[] {
  const nombreCliente = new Map(clientes.map((c) => [c.id, c.nombre]));
  return [...proyectos]
    .sort((a, b) => a.clave.localeCompare(b.clave))
    .map((proyecto) => {
      const propios = contratos.filter((c) => c.proyectoId === proyecto.id);
      const indicadores = indicadoresObra(propios, cortes, estimaciones, hoy);
      return {
        proyecto,
        cliente: nombreCliente.get(proyecto.clienteId) ?? "Cliente no encontrado",
        contratos: propios.length,
        montoContratado: presupuestoProyecto(propios),
        avanceFisico: indicadores?.avanceFisico ?? null,
        avancePlaneado: indicadores?.avancePlaneado ?? null,
        spi: indicadores?.spi ?? null,
        cpi: indicadores?.cpi ?? null,
        semaforo: semaforoDeObra(indicadores),
        alertas: alertasObra(propios, cortes, estimaciones, hoy).length,
      };
    });
}

/** Filtro por semáforo: además de los tres colores, los proyectos sin contratos. */
export type FiltroSemaforo = "todos" | Semaforo | "SIN_CONTRATOS";

function coincideSemaforo(fila: FilaControl, filtro: FiltroSemaforo): boolean {
  if (filtro === "todos") return true;
  if (filtro === "SIN_CONTRATOS") return fila.contratos === 0;
  return fila.semaforo === filtro;
}

export function filtrarControl(
  filas: readonly FilaControl[],
  semaforo: FiltroSemaforo,
  estado: EstadoProyecto | undefined,
): FilaControl[] {
  return filas.filter(
    (f) =>
      coincideSemaforo(f, semaforo) &&
      (estado === undefined || f.proyecto.estado === estado),
  );
}

export function conteoSemaforo(
  filas: readonly FilaControl[],
): Record<FiltroSemaforo, number> {
  const contar = (filtro: FiltroSemaforo) =>
    filas.filter((f) => coincideSemaforo(f, filtro)).length;
  return {
    todos: contar("todos"),
    VERDE: contar("VERDE"),
    AMARILLO: contar("AMARILLO"),
    ROJO: contar("ROJO"),
    SIN_CONTRATOS: contar("SIN_CONTRATOS"),
  };
}

export interface KpisControl {
  /** Proyectos en curso con contratos de obra. */
  obrasEnCurso: number;
  montoContratado: number;
  /** Avance físico promedio ponderado por monto contratado; `null` sin contratos. */
  avancePonderado: number | null;
  obrasEnRojo: number;
}

export function kpisControl(filas: readonly FilaControl[]): KpisControl {
  const conObra = filas.filter((f) => f.contratos > 0);
  const monto = conObra.reduce((s, f) => s + f.montoContratado, 0);
  const ganado = conObra.reduce(
    (s, f) => s + (f.avanceFisico ?? 0) * f.montoContratado,
    0,
  );
  return {
    obrasEnCurso: conObra.filter((f) => f.proyecto.estado === "EN_CURSO").length,
    montoContratado: monto,
    avancePonderado: monto > 0 ? ganado / monto : null,
    obrasEnRojo: conObra.filter((f) => f.semaforo === "ROJO").length,
  };
}
