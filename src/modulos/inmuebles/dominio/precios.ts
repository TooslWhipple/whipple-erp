import { anioDe } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { inpcDe } from "./inpc";
import { contratoVigenteDe } from "./ocupacion";
import type {
  CambioDePrecio,
  ConceptoPrecio,
  ContratoRenta,
  CuandoAplica,
  Local,
  ModoRegla,
  OrigenRegla,
  RegistroPrecio,
  ReglaActualizacion,
  TipoRegla,
} from "./tipos";

/** Prefijo del motivo de los registros de historial que deja una liberación. */
export const MOTIVO_REPRICING_LIBERAR = "Repricing al liberar";

/** Topes de los parámetros de una regla, en puntos porcentuales. */
export const PUNTOS_MAXIMOS = 10;
export const PORCENTAJE_FIJO_MAXIMO = 20;

export const TIPOS_REGLA = [
  "INPC",
  "INPC_PTS",
  "VALOR_FIJO",
] as const satisfies readonly TipoRegla[];

export const ETIQUETA_TIPO_REGLA: Record<TipoRegla, string> = {
  INPC: "INPC",
  INPC_PTS: "INPC más puntos",
  VALOR_FIJO: "Porcentaje fijo",
};

export const ETIQUETA_MODO_REGLA: Record<ModoRegla, string> = {
  AUTOMATICO: "Automático",
  SEMIAUTOMATICO: "Semiautomático",
};

export const ETIQUETA_CUANDO: Record<CuandoAplica, string> = {
  ENERO: "Cada 1 de enero",
  ANIVERSARIO: "En el aniversario",
};

export const ETIQUETA_ORIGEN_REGLA: Record<OrigenRegla, string> = {
  HEREDADA: "Heredada de la plaza",
  PERSONALIZADA: "Propia del local",
};

/** Porcentaje de incremento que produce la regla con el INPC dado. */
export function incrementoPct(regla: ReglaActualizacion, inpc: number): number {
  switch (regla.tipo) {
    case "INPC":
      return inpc;
    case "INPC_PTS":
      return inpc + regla.puntos;
    case "VALOR_FIJO":
      return regla.porcentajeFijo;
  }
}

/** Aplica la regla a un precio con el INPC dado; redondea al peso. */
export function aplicarRegla(
  precio: number,
  regla: ReglaActualizacion,
  inpc: number,
): number {
  return Math.round(precio * (1 + incrementoPct(regla, inpc) / 100));
}

/** La regla de la plaza llevada a un local: conserva el `cuando` del local. */
export function heredarRegla(
  regla: ReglaActualizacion,
  reglaDefault: ReglaActualizacion,
): ReglaActualizacion {
  return { ...reglaDefault, cuando: regla.cuando };
}

/** Incremento de la regla sin su calendario: «INPC + 2 pts». */
export function describirIncremento(regla: ReglaActualizacion): string {
  switch (regla.tipo) {
    case "INPC":
      return "INPC";
    case "INPC_PTS":
      return `INPC + ${regla.puntos} ${regla.puntos === 1 ? "pt" : "pts"}`;
    case "VALOR_FIJO":
      return `${regla.porcentajeFijo}% fijo`;
  }
}

/** La regla en una línea: «INPC + 2 pts · cada 1 de enero · semiautomático». */
export function describirRegla(regla: ReglaActualizacion): string {
  return [
    describirIncremento(regla),
    ETIQUETA_CUANDO[regla.cuando].toLowerCase(),
    ETIQUETA_MODO_REGLA[regla.modo].toLowerCase(),
  ].join(" · ");
}

/** Motivo por el que una regla no es válida, o `null` si lo es. */
export function errorDeRegla(regla: ReglaActualizacion): string | null {
  if (
    regla.tipo === "INPC_PTS" &&
    !(regla.puntos > 0 && regla.puntos <= PUNTOS_MAXIMOS)
  ) {
    return `Los puntos sobre el INPC van de más de 0 a ${PUNTOS_MAXIMOS}.`;
  }
  if (
    regla.tipo === "VALOR_FIJO" &&
    !(regla.porcentajeFijo > 0 && regla.porcentajeFijo <= PORCENTAJE_FIJO_MAXIMO)
  ) {
    return `El porcentaje fijo va de más de 0 a ${PORCENTAJE_FIJO_MAXIMO}%.`;
  }
  return null;
}

/** Último registro de una serie del historial, por fecha. */
export function ultimoRegistro(
  historial: readonly RegistroPrecio[],
  concepto: ConceptoPrecio,
): RegistroPrecio | undefined {
  return historial
    .filter((r) => r.concepto === concepto)
    .toSorted((a, b) => a.fecha.localeCompare(b.fecha))
    .at(-1);
}

/**
 * Último año aplicado a un local: el del último `CambioDePrecio` aprobado o, si
 * no hay, el de su último registro de lista. Los rechazados y pendientes no
 * cuentan. `undefined` si no hay de dónde partir.
 */
export function ultimoAnioAplicado(
  local: Pick<Local, "id" | "historial">,
  cambios: readonly CambioDePrecio[],
): number | undefined {
  const aprobados = cambios
    .filter((c) => c.localId === local.id && c.estado === "APROBADO")
    .map((c) => c.anio);
  if (aprobados.length > 0) return Math.max(...aprobados);
  const lista = ultimoRegistro(local.historial, "LISTA");
  return lista ? anioDe(lista.fecha) : undefined;
}

/** Variación de la lista en %, con dos decimales. */
export function variacionPct(actual: number, propuesto: number): number {
  return actual > 0 ? Math.round((propuesto / actual - 1) * 10_000) / 100 : 0;
}

export interface PasoRepricing {
  anio: number;
  incrementoPct: number;
  precioAnterior: number;
  minimoAnterior: number;
  /** Lista tras aplicar la regla; nunca queda bajo el mínimo nuevo. */
  precio: number;
  minimo: number;
}

/** Un año de la regla sobre la lista y el mínimo dados. */
function pasoDeRegla(
  precio: number,
  minimo: number,
  regla: ReglaActualizacion,
  anio: number,
): PasoRepricing {
  const inpc = inpcDe(anio);
  const minimoNuevo = aplicarRegla(minimo, regla, inpc);
  return {
    anio,
    incrementoPct: incrementoPct(regla, inpc),
    precioAnterior: precio,
    minimoAnterior: minimo,
    precio: Math.max(aplicarRegla(precio, regla, inpc), minimoNuevo),
    minimo: minimoNuevo,
  };
}

export interface Repricing {
  pasos: PasoRepricing[];
  precioBase: number;
  minimoBase: number;
  precioFinal: number;
  minimoFinal: number;
}

/**
 * Repricing de un local al liberarse: aplica su regla, encadenada, a cada año
 * desde el siguiente al último aplicado hasta el de `fecha`. Sin años
 * pendientes, no hay pasos y los precios no cambian.
 */
export function repricingAlLiberar(
  local: Pick<Local, "id" | "historial" | "precioVigente" | "precioMinimo" | "regla">,
  cambios: readonly CambioDePrecio[],
  fecha: FechaISO,
): Repricing {
  const ultimo = ultimoAnioAplicado(local, cambios);
  const hasta = anioDe(fecha);
  const pasos: PasoRepricing[] = [];
  let precio = local.precioVigente;
  let minimo = local.precioMinimo;
  for (let anio = (ultimo ?? hasta) + 1; anio <= hasta; anio++) {
    const paso = pasoDeRegla(precio, minimo, local.regla, anio);
    pasos.push(paso);
    precio = paso.precio;
    minimo = paso.minimo;
  }
  return {
    pasos,
    precioBase: local.precioVigente,
    minimoBase: local.precioMinimo,
    precioFinal: precio,
    minimoFinal: minimo,
  };
}

export type PropuestaCambio = Pick<
  CambioDePrecio,
  | "localId"
  | "anio"
  | "precioActual"
  | "precioPropuesto"
  | "minimoActual"
  | "minimoPropuesto"
  | "variacionPct"
>;

/** Propuesta anual de un local: la regla sube lista y mínimo; la lista nueva nunca queda bajo el mínimo nuevo. */
export function proponerCambio(
  local: Pick<Local, "id" | "precioVigente" | "precioMinimo" | "regla">,
  anio: number,
): PropuestaCambio {
  const paso = pasoDeRegla(local.precioVigente, local.precioMinimo, local.regla, anio);
  return {
    localId: local.id,
    anio,
    precioActual: local.precioVigente,
    precioPropuesto: paso.precio,
    minimoActual: local.precioMinimo,
    minimoPropuesto: paso.minimo,
    variacionPct: variacionPct(local.precioVigente, paso.precio),
  };
}

/**
 * Locales que la actualización toca en `fecha`: los que no tienen contrato
 * vigente (un vencido cuenta como vigente) ni un `CambioDePrecio` del año de esa
 * fecha, en cualquier estado.
 */
export function localesPorActualizar<T extends Pick<Local, "id">>(
  locales: readonly T[],
  contratos: readonly ContratoRenta[],
  cambios: readonly CambioDePrecio[],
  fecha: FechaISO,
): T[] {
  const anio = anioDe(fecha);
  const conCambio = new Set(cambios.filter((c) => c.anio === anio).map((c) => c.localId));
  return locales.filter(
    (local) =>
      !conCambio.has(local.id) &&
      contratoVigenteDe(local.id, contratos, fecha) === undefined,
  );
}
