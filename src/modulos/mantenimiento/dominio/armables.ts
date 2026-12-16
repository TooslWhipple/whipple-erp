import type { FechaISO } from "@/nucleo/tipos";

import { ESTATUS_ACTIVO, esComponente, estaEnTaller, estaFuera } from "./activos";
import type { Activo, ComponenteDeTipo, EstatusActivo, TipoDeEquipo } from "./tipos";

/*
 * Equipos en renta (decisión 14): cuántos equipos se pueden armar con el
 * inventario de piezas sueltas, cuál pieza limita, y los conteos de equipos
 * completos listos, operando y en mantenimiento. Armable no significa listo
 * para usar.
 */

export type ModoRenta = "ARMABLES" | "LISTOS" | "OPERANDO" | "MANTENIMIENTO";

export const MODOS_RENTA: readonly ModoRenta[] = [
  "ARMABLES",
  "LISTOS",
  "OPERANDO",
  "MANTENIMIENTO",
];

export const ETIQUETA_MODO_RENTA: Readonly<Record<ModoRenta, string>> = {
  ARMABLES: "Armables con el inventario",
  LISTOS: "Listos y certificados",
  OPERANDO: "Operando",
  MANTENIMIENTO: "En mantenimiento",
};

/** Una pieza en el armado: cuántas hay disponibles y cuántas sobran. */
export interface PiezaDelArmado extends ComponenteDeTipo {
  disponibles: number;
  sueltas: number;
}

export interface Armado {
  /** El mínimo de las piezas disponibles. */
  armables: number;
  /** Lo que sobra de cada pieza, sumado. */
  sueltas: number;
  /** Claves de la pieza o piezas con ese mínimo. */
  limita: string[];
  piezas: PiezaDelArmado[];
}

/** Arma con las piezas disponibles: el mínimo arma, lo demás queda suelto. */
export function armarConInventario(
  componentes: readonly ComponenteDeTipo[],
  disponibles: Readonly<Record<string, number>>,
): Armado {
  const conteos = componentes.map((c) => disponibles[c.clave] ?? 0);
  const armables = conteos.length === 0 ? 0 : Math.min(...conteos);
  const piezas = componentes.map((c, i) => ({
    ...c,
    disponibles: conteos[i],
    sueltas: conteos[i] - armables,
  }));
  return {
    armables,
    sueltas: piezas.reduce((suma, p) => suma + p.sueltas, 0),
    limita: piezas.filter((p) => p.disponibles === armables).map((p) => p.clave),
    piezas,
  };
}

/** Zonas de los activos, en orden alfabético. */
export function zonasDe(activos: readonly Pick<Activo, "zona">[]): string[] {
  return [...new Set(activos.map((a) => a.zona))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}

/** ¿El equipo completo está en la situación del modo? */
function enSituacion(activo: Activo, modo: ModoRenta, hoy: FechaISO): boolean {
  switch (modo) {
    case "ARMABLES":
      return activo.estatus === "DISPONIBLE";
    case "LISTOS":
      return (
        activo.estatus === "DISPONIBLE" &&
        activo.certificacionHasta !== undefined &&
        activo.certificacionHasta >= hoy
      );
    case "OPERANDO":
      return estaFuera(activo.ubicacion);
    case "MANTENIMIENTO":
      return estaEnTaller(activo);
  }
}

/** Piezas disponibles de un tipo armable en una zona, por clave de componente. */
function piezasDisponibles(
  tipo: TipoDeEquipo,
  activos: readonly Activo[],
  zona: string,
): Record<string, number> {
  const conteo: Record<string, number> = {};
  for (const a of activos) {
    if (
      a.tipoClave === tipo.clave &&
      a.componenteClave !== undefined &&
      a.estatus === "DISPONIBLE" &&
      a.zona === zona
    ) {
      conteo[a.componenteClave] = (conteo[a.componenteClave] ?? 0) + 1;
    }
  }
  return conteo;
}

export interface TarjetaDeZona {
  zona: string;
  /** Equipos completos del tipo en la situación del modo. */
  equipos: number;
  /** Solo en el modo armables de un tipo con componentes. */
  armado?: Armado;
}

export interface TarjetaTotal {
  equipos: number;
  armado?: Armado & {
    /** `VARIA` cuando el componente que limita no es el mismo en todas las zonas. */
    limitaTotal: string[] | "VARIA";
  };
}

/**
 * Una tarjeta por zona y una de total para un tipo de equipo y un modo. En el
 * modo armables, un tipo con componentes arma por zona y el total suma las
 * zonas; en los demás modos (o sin componentes) solo cuenta equipos completos.
 */
export function tarjetasDeRenta(
  tipo: TipoDeEquipo,
  activos: readonly Activo[],
  modo: ModoRenta,
  hoy: FechaISO,
): { zonas: TarjetaDeZona[]; total: TarjetaTotal } {
  const zonas = zonasDe(activos).map((zona): TarjetaDeZona => {
    const equipos = activos.filter(
      (a) =>
        a.tipoClave === tipo.clave &&
        !esComponente(a) &&
        a.zona === zona &&
        enSituacion(a, modo, hoy),
    ).length;
    if (modo !== "ARMABLES" || tipo.componentes.length === 0) return { zona, equipos };
    return {
      zona,
      equipos,
      armado: armarConInventario(
        tipo.componentes,
        piezasDisponibles(tipo, activos, zona),
      ),
    };
  });
  const equipos = zonas.reduce((suma, z) => suma + z.equipos, 0);
  const armados = zonas.flatMap((z) => (z.armado ? [z.armado] : []));
  if (armados.length === 0) return { zonas, total: { equipos } };
  return { zonas, total: { equipos, armado: sumarArmados(tipo.componentes, armados) } };
}

/** Suma de las zonas; el limitante total solo es uno si todas las zonas con piezas coinciden. */
function sumarArmados(
  componentes: readonly ComponenteDeTipo[],
  armados: readonly Armado[],
): NonNullable<TarjetaTotal["armado"]> {
  const piezas = componentes.map((c) => {
    const deLaPieza = armados.flatMap((a) => a.piezas.filter((p) => p.clave === c.clave));
    return {
      ...c,
      disponibles: deLaPieza.reduce((suma, p) => suma + p.disponibles, 0),
      sueltas: deLaPieza.reduce((suma, p) => suma + p.sueltas, 0),
    };
  });
  const conPiezas = armados.filter((a) => a.piezas.some((p) => p.disponibles > 0));
  const varia = new Set(conPiezas.map((a) => a.limita.join("|"))).size > 1;
  const limita = varia ? [] : (conPiezas[0]?.limita ?? []);
  return {
    armables: armados.reduce((suma, a) => suma + a.armables, 0),
    sueltas: armados.reduce((suma, a) => suma + a.sueltas, 0),
    limita,
    piezas,
    limitaTotal: varia ? "VARIA" : limita,
  };
}

/** Equipos (sin piezas sueltas) por estatus, con su fracción del total de equipos. */
export function equiposPorEstatus(
  activos: readonly Activo[],
): { estatus: EstatusActivo; equipos: number; fraccion: number }[] {
  const equipos = activos.filter((a) => !esComponente(a));
  return ESTATUS_ACTIVO.map((estatus) => {
    const cantidad = equipos.filter((a) => a.estatus === estatus).length;
    return {
      estatus,
      equipos: cantidad,
      fraccion: equipos.length === 0 ? 0 : cantidad / equipos.length,
    };
  });
}
