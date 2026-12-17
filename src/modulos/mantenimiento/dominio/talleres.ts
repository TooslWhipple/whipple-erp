import type { TonoChip } from "@/components/shared";
import { diasEntre, lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { esComponente, estaEnTaller, porId, tipoDe } from "./activos";
import { estaAbierta } from "./ordenes";
import type {
  Activo,
  IngresoATaller,
  OrdenDeMantenimiento,
  Sede,
  TipoDeEquipo,
  UbicacionActivo,
} from "./tipos";

/*
 * Talleres (decisión 11): el paso de un activo por un taller, la antigüedad
 * con su semáforo, el riesgo diario y las pestañas de la pantalla.
 */

/** Más de estos días en taller es amarillo. */
export const DIAS_AMARILLO = 30;
/** Más de estos días en taller es rojo (y alerta de equipo detenido). */
export const DIAS_ROJO = 60;
/** Ventana de la pestaña Vencimientos. */
export const DIAS_VENCIMIENTO = 60;
/** Semanas de la gráfica de entradas. */
export const SEMANAS_DE_ENTRADAS = 12;
/** Componente que hace de un activo un cilindro. */
export const COMPONENTE_CILINDRO = "cilindro";

export type Semaforo = "VERDE" | "AMARILLO" | "ROJO";

export const TONO_SEMAFORO: Readonly<Record<Semaforo, TonoChip>> = {
  VERDE: "verde",
  AMARILLO: "ambar",
  ROJO: "rojo",
};

/** Verde hasta 30 días, amarillo de 31 a 60 y rojo con más de 60. */
export function semaforo(dias: number): Semaforo {
  if (dias > DIAS_ROJO) return "ROJO";
  return dias > DIAS_AMARILLO ? "AMARILLO" : "VERDE";
}

/** Días desde la entrada al taller. */
export function antiguedad(
  ingreso: Pick<IngresoATaller, "fechaEntrada">,
  hoy: FechaISO,
): number {
  return diasEntre(ingreso.fechaEntrada, hoy);
}

/** El ingreso abierto (sin salida) de un activo, si está en un taller. */
export function ingresoAbierto(
  activoId: string,
  ingresos: readonly IngresoATaller[],
): IngresoATaller | undefined {
  return ingresos.find((i) => i.activoId === activoId && i.fechaSalida === undefined);
}

function ubicacionDeSede(sede: Sede): UbicacionActivo {
  return { tipo: sede.tipo, id: sede.id, nombre: sede.nombre };
}

/** Lo que cambia en un activo al moverlo a una sede. */
function moverA(
  activo: Activo,
  sede: Sede,
  fecha: FechaISO,
  motivo: string,
): Pick<Activo, "ubicacion" | "zona" | "movimientos"> {
  const destino = ubicacionDeSede(sede);
  return {
    ubicacion: destino,
    zona: sede.zona,
    movimientos: [
      ...activo.movimientos,
      { fecha, de: activo.ubicacion, a: destino, motivo },
    ],
  };
}

/* ------------------------------------------------------------ Transiciones */

/** Solo se ingresa a un taller un activo disponible u operando. */
export function errorAlIngresar(
  activo: Activo,
  sede: Sede,
  motivo: string,
): string | null {
  if (sede.tipo !== "TALLER") return "Elige un taller: un almacén no recibe ingresos.";
  if (estaEnTaller(activo)) return `El activo ${activo.serie} ya está en un taller.`;
  if (!motivo.trim()) return "Escribe el motivo del ingreso.";
  return null;
}

/** El activo queda por diagnosticar en el taller, y se abre su ingreso. */
export function ingresar(
  activo: Activo,
  sede: Sede,
  fecha: FechaISO,
  motivo: string,
): {
  activo: Pick<Activo, "estatus" | "ubicacion" | "zona" | "movimientos">;
  ingreso: Pick<IngresoATaller, "activoId" | "sedeId" | "fechaEntrada" | "motivo">;
} {
  return {
    activo: {
      estatus: "POR_DIAGNOSTICAR",
      ...moverA(activo, sede, fecha, motivo.trim()),
    },
    ingreso: {
      activoId: activo.id,
      sedeId: sede.id,
      fechaEntrada: fecha,
      motivo: motivo.trim(),
    },
  };
}

export function errorAlDiagnosticar(activo: Activo, diagnostico: string): string | null {
  if (activo.estatus !== "POR_DIAGNOSTICAR") {
    return `El activo ${activo.serie} no está por diagnosticar.`;
  }
  if (!diagnostico.trim()) return "Escribe el diagnóstico.";
  return null;
}

/** Abrir la orden solo procede con el activo ya diagnosticado. */
export function errorAlAbrirOrden(activo: Activo): string | null {
  return activo.estatus === "DIAGNOSTICADO"
    ? null
    : `Diagnostica el activo ${activo.serie} antes de abrir su orden.`;
}

/**
 * La salida exige el activo ya diagnosticado (con o sin orden), sin una orden
 * abierta y un almacén destino.
 */
export function errorAlDarSalida(
  activo: Activo,
  ordenes: readonly Pick<OrdenDeMantenimiento, "activoId" | "estatus">[],
  almacen: Sede | undefined,
): string | null {
  if (activo.estatus !== "DIAGNOSTICADO" && activo.estatus !== "EN_TALLER") {
    return `El activo ${activo.serie} no está listo para salir del taller.`;
  }
  if (ordenes.some((o) => o.activoId === activo.id && estaAbierta(o))) {
    return "El activo tiene una orden abierta: termínala o cancélala antes de darle salida.";
  }
  if (!almacen || almacen.tipo !== "ALMACEN") return "Elige el almacén al que regresa.";
  return null;
}

/** El activo regresa disponible al almacén y se cierra su ingreso. */
export function darSalida(
  activo: Activo,
  almacen: Sede,
  fecha: FechaISO,
): Pick<Activo, "estatus" | "ubicacion" | "zona" | "movimientos"> {
  return {
    estatus: "DISPONIBLE",
    ...moverA(activo, almacen, fecha, "Salida del taller"),
  };
}

/** El último almacén en el que estuvo el activo, para proponerlo al dar salida. */
export function ultimoAlmacen(activo: Activo, sedes: readonly Sede[]): Sede | undefined {
  const almacenes = new Map(
    sedes.filter((s) => s.tipo === "ALMACEN").map((s) => [s.id, s]),
  );
  const visitados = activo.movimientos.flatMap((m) =>
    [m.de, m.a].flatMap((u) => (u.tipo === "ALMACEN" && u.id ? [u.id] : [])),
  );
  const ultimo = visitados.reverse().find((id) => almacenes.has(id));
  return ultimo ? almacenes.get(ultimo) : undefined;
}

/* --------------------------------------------------------------- Pantalla */

/** Un activo dentro de un taller, con su ingreso abierto y su orden. */
export interface FilaTaller {
  activo: Activo;
  ingreso: IngresoATaller;
  dias: number;
  semaforo: Semaforo;
  orden?: OrdenDeMantenimiento;
}

/** Los activos de los talleres (o de uno), con su antigüedad, del más antiguo al más reciente. */
export function filasDeTaller(
  activos: readonly Activo[],
  ingresos: readonly IngresoATaller[],
  ordenes: readonly OrdenDeMantenimiento[],
  hoy: FechaISO,
  sedeId?: string,
): FilaTaller[] {
  return ingresos
    .filter((i) => i.fechaSalida === undefined && (!sedeId || i.sedeId === sedeId))
    .map((ingreso): FilaTaller => {
      const activo = porId(activos, ingreso.activoId, "Activo");
      const dias = antiguedad(ingreso, hoy);
      return {
        activo,
        ingreso,
        dias,
        semaforo: semaforo(dias),
        ...(ingreso.ordenId ? { orden: porId(ordenes, ingreso.ordenId, "Orden") } : {}),
      };
    })
    .sort((a, b) => b.dias - a.dias);
}

/**
 * Renta diaria de un activo: la tarifa de su tipo. Una pieza suelta o un
 * tipo sin tarifa valen 0. Una sola regla para el riesgo de Talleres y el
 * riesgo económico de proyectos.
 */
export function tarifaDeActivo(
  activo: Pick<Activo, "tipoClave" | "componenteClave">,
  tipos: readonly TipoDeEquipo[],
): number {
  return esComponente(activo) ? 0 : (tipoDe(tipos, activo.tipoClave).tarifaDiaria ?? 0);
}

export interface ResumenTaller {
  equipos: number;
  antiguedadPromedio: number;
  mas30: number;
  mas60: number;
  riesgoDiario: number;
}

/**
 * Indicadores de un taller. «Más de 30 días» incluye a los de más de 60.
 * Riesgo diario = la tarifa de los equipos detenidos (las piezas sueltas y los
 * tipos sin tarifa no suman).
 */
export function resumenDeTaller(
  filas: readonly FilaTaller[],
  tipos: readonly TipoDeEquipo[],
): ResumenTaller {
  const total = filas.reduce((suma, f) => suma + f.dias, 0);
  return {
    equipos: filas.length,
    antiguedadPromedio: filas.length === 0 ? 0 : Math.round(total / filas.length),
    mas30: filas.filter((f) => f.dias > DIAS_AMARILLO).length,
    mas60: filas.filter((f) => f.dias > DIAS_ROJO).length,
    riesgoDiario: filas.reduce((suma, f) => suma + tarifaDeActivo(f.activo, tipos), 0),
  };
}

/** Entradas por semana (lunes) de las últimas `semanas`, la actual incluida. */
export function entradasPorSemana(
  ingresos: readonly Pick<IngresoATaller, "fechaEntrada">[],
  hoy: FechaISO,
  semanas: number = SEMANAS_DE_ENTRADAS,
): { semana: FechaISO; entradas: number }[] {
  const actual = lunesDeSemana(hoy);
  return Array.from({ length: semanas }, (_, i) => {
    const semana = sumarDias(actual, -7 * (semanas - 1 - i));
    const fin = sumarDias(semana, 6);
    return {
      semana,
      entradas: ingresos.filter((x) => x.fechaEntrada >= semana && x.fechaEntrada <= fin)
        .length,
    };
  });
}

/** Cuántos activos de cada tipo hay en el taller, por estatus. */
export function resumenPorTipo(
  filas: readonly FilaTaller[],
  tipos: readonly TipoDeEquipo[],
): {
  tipo: TipoDeEquipo;
  total: number;
  porDiagnosticar: number;
  enMantenimiento: number;
}[] {
  return tipos
    .map((tipo) => {
      const delTipo = filas.filter((f) => f.activo.tipoClave === tipo.clave);
      const porDiagnosticar = delTipo.filter(
        (f) => f.activo.estatus === "POR_DIAGNOSTICAR",
      ).length;
      return {
        tipo,
        total: delTipo.length,
        porDiagnosticar,
        enMantenimiento: delTipo.length - porDiagnosticar,
      };
    })
    .filter((fila) => fila.total > 0);
}

/** Pestaña «Por diagnosticar». */
export function filasPorDiagnosticar(filas: readonly FilaTaller[]): FilaTaller[] {
  return filas.filter((f) => f.activo.estatus === "POR_DIAGNOSTICAR");
}

/** Pestaña «Mantenimiento»: diagnosticados y en taller, con su orden. */
export function filasEnMantenimiento(filas: readonly FilaTaller[]): FilaTaller[] {
  return filas.filter(
    (f) => f.activo.estatus === "DIAGNOSTICADO" || f.activo.estatus === "EN_TALLER",
  );
}

/** Pestaña Cilindros: los de familia cilindros o que son el componente cilindro, con su certificación. */
export function cilindros(
  activos: readonly Activo[],
  tipos: readonly TipoDeEquipo[],
): Activo[] {
  const deCilindros = new Set(
    tipos.filter((t) => t.familia === "CILINDROS").map((t) => t.clave),
  );
  return activos.filter(
    (a) =>
      a.certificacionHasta !== undefined &&
      (deCilindros.has(a.tipoClave) || a.componenteClave === COMPONENTE_CILINDRO),
  );
}

export type ConceptoVencimiento = "GARANTIA" | "CERTIFICACION";

export const ETIQUETA_CONCEPTO_VENCIMIENTO: Readonly<
  Record<ConceptoVencimiento, string>
> = {
  GARANTIA: "Garantía",
  CERTIFICACION: "Certificación",
};

export interface Vencimiento {
  activo: Activo;
  concepto: ConceptoVencimiento;
  fecha: FechaISO;
  /** Días que faltan; negativo si ya venció. */
  dias: number;
}

/** Garantías y certificaciones que vencen en `ventana` días o menos, o ya vencidas; las más urgentes primero. */
export function vencimientos(
  activos: readonly Activo[],
  hoy: FechaISO,
  ventana: number = DIAS_VENCIMIENTO,
): Vencimiento[] {
  return activos
    .flatMap((activo) =>
      (
        [
          ["GARANTIA", activo.garantiaHasta],
          ["CERTIFICACION", activo.certificacionHasta],
        ] as const
      ).flatMap(([concepto, fecha]): Vencimiento[] => {
        if (fecha === undefined) return [];
        const dias = diasEntre(hoy, fecha);
        return dias <= ventana ? [{ activo, concepto, fecha, dias }] : [];
      }),
    )
    .sort((a, b) => a.dias - b.dias);
}
