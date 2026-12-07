import { finDeMes, mesDe, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  diasParaVencer,
  estadoDeCumplimiento,
  etiquetaPeriodo,
  fechaLimiteDe,
  inicioDeObligacion,
  periodosConVencimientoEntre,
  type EstadoCumplimiento,
} from "../dominio/cumplimiento";
import type { Cumplimiento, Obligacion } from "../dominio/tipos";

/*
 * Vista-modelo del semáforo de cumplimiento. Los periodos sin registro son
 * pendientes virtuales: se calculan al leer y no se guarda nada; solo
 * "Marcar como presentada" escribe.
 */

export interface FilaCumplimiento {
  /** "<obligación>:<periodo>". */
  id: string;
  obligacion: Obligacion;
  periodo: string;
  etiquetaPeriodo: string;
  /** Con los días de gracia aplicados. */
  fechaLimite: FechaISO;
  /** Días naturales que faltan (negativos: de atraso). */
  dias: number;
  estado: EstadoCumplimiento;
  cumplimiento?: Cumplimiento;
  /** No hay registro guardado: es un pendiente calculado. */
  virtual: boolean;
  /** Vence antes del mes elegido (un pendiente atrasado de otro periodo). */
  deOtroMes: boolean;
}

export type FiltroEstadoCumplimiento = "TODOS" | EstadoCumplimiento;

function fila(
  obligacion: Obligacion,
  periodo: string,
  registros: ReadonlyMap<string, Cumplimiento>,
  hoy: FechaISO,
  deOtroMes: boolean,
): FilaCumplimiento {
  const id = `${obligacion.id}:${periodo}`;
  const cumplimiento = registros.get(id);
  return {
    id,
    obligacion,
    periodo,
    etiquetaPeriodo: etiquetaPeriodo(periodo),
    fechaLimite: fechaLimiteDe(obligacion, periodo),
    dias: diasParaVencer(obligacion, periodo, hoy),
    estado: estadoDeCumplimiento(cumplimiento, obligacion, periodo, hoy),
    cumplimiento,
    virtual: cumplimiento === undefined,
    deOtroMes,
  };
}

/**
 * Las obligaciones que vencen en `mes` ("AAAA-MM") más los pendientes
 * atrasados de periodos anteriores, por fecha límite. Solo cuentan los
 * periodos que vencen desde el alta de cada obligación.
 */
export function filasDeCumplimiento(
  obligaciones: readonly Obligacion[],
  cumplimientos: readonly Cumplimiento[],
  mes: string,
  hoy: FechaISO,
): FilaCumplimiento[] {
  const registros = new Map(
    cumplimientos.map((cumplimiento) => [
      `${cumplimiento.obligacionId}:${cumplimiento.periodo}`,
      cumplimiento,
    ]),
  );
  const inicioDelMes = `${mes}-01`;
  const finDelMes = finDeMes(inicioDelMes);
  const filas: FilaCumplimiento[] = [];
  for (const obligacion of obligaciones) {
    const alta = inicioDeObligacion(obligacion);
    const desde = alta > inicioDelMes ? alta : inicioDelMes;
    for (const periodo of periodosConVencimientoEntre(obligacion, desde, finDelMes)) {
      filas.push(fila(obligacion, periodo, registros, hoy, false));
    }
    const antesDelMes = sumarDias(inicioDelMes, -1);
    if (alta <= antesDelMes) {
      for (const periodo of periodosConVencimientoEntre(obligacion, alta, antesDelMes)) {
        const anterior = fila(obligacion, periodo, registros, hoy, true);
        if (anterior.estado === "ATRASADA") {
          filas.push(anterior);
        }
      }
    }
  }
  return filas.sort(
    (a, b) =>
      a.fechaLimite.localeCompare(b.fechaLimite) ||
      a.obligacion.nombre.localeCompare(b.obligacion.nombre, "es-MX"),
  );
}

/** Días que se revisan hacia adelante para encontrar el próximo vencimiento. */
const HORIZONTE_DIAS = 400;

/**
 * El mes del próximo vencimiento pendiente desde hoy; si no hay ninguno, el
 * mes en curso. Es el mes con que abre la pantalla.
 */
export function mesDelProximoVencimiento(
  obligaciones: readonly Obligacion[],
  cumplimientos: readonly Cumplimiento[],
  hoy: FechaISO,
): string {
  const presentados = new Set(
    cumplimientos
      .filter((cumplimiento) => cumplimiento.fechaPresentacion)
      .map((cumplimiento) => `${cumplimiento.obligacionId}:${cumplimiento.periodo}`),
  );
  const proximos = obligaciones.flatMap((obligacion) => {
    const alta = inicioDeObligacion(obligacion);
    return periodosConVencimientoEntre(
      obligacion,
      alta > hoy ? alta : hoy,
      sumarDias(hoy, HORIZONTE_DIAS),
    )
      .filter((periodo) => !presentados.has(`${obligacion.id}:${periodo}`))
      .map((periodo) => fechaLimiteDe(obligacion, periodo));
  });
  const primero = proximos.sort()[0];
  return mesDe(primero ?? hoy);
}

export function filtrarPorEstado(
  filas: readonly FilaCumplimiento[],
  estado: FiltroEstadoCumplimiento,
): FilaCumplimiento[] {
  return estado === "TODOS" ? [...filas] : filas.filter((f) => f.estado === estado);
}
