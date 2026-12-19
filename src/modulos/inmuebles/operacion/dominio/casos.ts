import type { TonoChip } from "@/components/shared";
import type {
  CategoriaMantenimiento,
  CentroDeMantenimiento,
} from "@/modulos/mantenimiento";
import type { MomentoISO } from "@/nucleo/tipos";

import type {
  CanalDeCaso,
  CasoDeServicio,
  EstatusDeCaso,
  PrioridadDeCaso,
  TipoDeCaso,
} from "./tipos";

/*
 * Servicio a clientes (decisión 10 del sub-plan 12): metas de primera
 * respuesta, ciclo del caso, escalamiento a mantenimiento e indicadores. La
 * lógica viene de finco; nada lee el reloj: `ahora` llega por parámetro.
 */

/** Horas para dar la primera respuesta según la prioridad. */
export const META_PRIMERA_RESPUESTA_HORAS: Readonly<Record<PrioridadDeCaso, number>> = {
  ALTA: 4,
  MEDIA: 24,
  BAJA: 72,
};

/** Bajo esta fracción de la meta por consumir, un caso sin respuesta está por vencer. */
const FRACCION_POR_VENCER = 0.25;

/** Días de la ventana de los indicadores de primera respuesta y calificación. */
export const DIAS_VENTANA_DE_CASOS = 30;

const MILISEGUNDOS_POR_HORA = 3_600_000;

export const TIPOS_DE_CASO: readonly TipoDeCaso[] = [
  "FALLA",
  "FUGA",
  "DANO",
  "ACLARACION_FACTURA",
  "CONSULTA",
  "OTRO",
];

export const PRIORIDADES_DE_CASO: readonly PrioridadDeCaso[] = ["ALTA", "MEDIA", "BAJA"];

/** Estatus en el orden del ciclo. */
export const ESTATUS_DE_CASO: readonly EstatusDeCaso[] = [
  "RECIBIDO",
  "EN_ATENCION",
  "RESUELTO",
  "CERRADO",
];

export const CANALES_DE_CASO: readonly CanalDeCaso[] = [
  "TELEFONO",
  "CORREO",
  "WHATSAPP",
  "PRESENCIAL",
  "PORTAL",
];

export const ETIQUETA_TIPO_DE_CASO: Readonly<Record<TipoDeCaso, string>> = {
  FALLA: "Falla",
  FUGA: "Fuga",
  DANO: "Daño",
  ACLARACION_FACTURA: "Aclaración de factura",
  CONSULTA: "Consulta",
  OTRO: "Otro",
};

export const ETIQUETA_PRIORIDAD_DE_CASO: Readonly<Record<PrioridadDeCaso, string>> = {
  ALTA: "Alta",
  MEDIA: "Media",
  BAJA: "Baja",
};

export const TONO_PRIORIDAD_DE_CASO: Readonly<Record<PrioridadDeCaso, TonoChip>> = {
  ALTA: "rojo",
  MEDIA: "ambar",
  BAJA: "neutro",
};

export const ETIQUETA_ESTATUS_DE_CASO: Readonly<Record<EstatusDeCaso, string>> = {
  RECIBIDO: "Recibido",
  EN_ATENCION: "En atención",
  RESUELTO: "Resuelto",
  CERRADO: "Cerrado",
};

export const TONO_ESTATUS_DE_CASO: Readonly<Record<EstatusDeCaso, TonoChip>> = {
  RECIBIDO: "azul",
  EN_ATENCION: "ambar",
  RESUELTO: "verde",
  CERRADO: "neutro",
};

export const ETIQUETA_CANAL_DE_CASO: Readonly<Record<CanalDeCaso, string>> = {
  TELEFONO: "Teléfono",
  CORREO: "Correo",
  WHATSAPP: "WhatsApp",
  PRESENCIAL: "Presencial",
  PORTAL: "Portal del cliente",
};

export type EstadoDeMeta = "EN_TIEMPO" | "POR_VENCER" | "FUERA_DE_TIEMPO";

export const ETIQUETA_ESTADO_DE_META: Readonly<Record<EstadoDeMeta, string>> = {
  EN_TIEMPO: "En tiempo",
  POR_VENCER: "Por vencer",
  FUERA_DE_TIEMPO: "Fuera de tiempo",
};

export const TONO_ESTADO_DE_META: Readonly<Record<EstadoDeMeta, TonoChip>> = {
  EN_TIEMPO: "verde",
  POR_VENCER: "ambar",
  FUERA_DE_TIEMPO: "rojo",
};

function horasEntre(desde: MomentoISO, hasta: MomentoISO): number {
  return (Date.parse(hasta) - Date.parse(desde)) / MILISEGUNDOS_POR_HORA;
}

/** Un caso sigue abierto mientras no se resuelve. */
export function casoAbierto(caso: Pick<CasoDeServicio, "estatus">): boolean {
  return caso.estatus === "RECIBIDO" || caso.estatus === "EN_ATENCION";
}

/** Horas que tardó la primera respuesta; `undefined` si aún no la hay. */
export function horasDePrimeraRespuesta(
  caso: Pick<CasoDeServicio, "abiertoEl" | "primeraRespuestaEl">,
): number | undefined {
  return caso.primeraRespuestaEl === undefined
    ? undefined
    : horasEntre(caso.abiertoEl, caso.primeraRespuestaEl);
}

/**
 * Meta de primera respuesta. Con respuesta: en tiempo si tardó hasta la meta.
 * Sin respuesta: fuera de tiempo si ya pasó la meta y por vencer si queda
 * menos del 25% de ella por consumir.
 */
export function estadoDeMeta(
  caso: Pick<CasoDeServicio, "prioridad" | "abiertoEl" | "primeraRespuestaEl">,
  ahora: MomentoISO,
): EstadoDeMeta {
  const meta = META_PRIMERA_RESPUESTA_HORAS[caso.prioridad];
  const tardo = horasDePrimeraRespuesta(caso);
  if (tardo !== undefined) return tardo <= meta ? "EN_TIEMPO" : "FUERA_DE_TIEMPO";
  const transcurridas = horasEntre(caso.abiertoEl, ahora);
  if (transcurridas > meta) return "FUERA_DE_TIEMPO";
  return meta - transcurridas < meta * FRACCION_POR_VENCER ? "POR_VENCER" : "EN_TIEMPO";
}

/**
 * Destinos de cada estatus. `RECIBIDO` solo sale al responder, que lo pasa a
 * `EN_ATENCION`; resolver y cerrar son lineales y un caso no se reabre.
 */
const TRANSICIONES: Readonly<Record<EstatusDeCaso, readonly EstatusDeCaso[]>> = {
  RECIBIDO: ["EN_ATENCION"],
  EN_ATENCION: ["RESUELTO"],
  RESUELTO: ["CERRADO"],
  CERRADO: [],
};

export function transicionesDe(estatus: EstatusDeCaso): readonly EstatusDeCaso[] {
  return TRANSICIONES[estatus];
}

/** Una calificación válida es un entero de 1 a 5. */
export function esCalificacionValida(valor: number | undefined): valor is number {
  return valor !== undefined && Number.isInteger(valor) && valor >= 1 && valor <= 5;
}

/**
 * Por qué el caso no puede pasar a `destino`, o `undefined` si puede. Cerrar
 * exige la calificación del locatario (entero de 1 a 5).
 */
export function errorDeTransicion(
  caso: Pick<CasoDeServicio, "estatus">,
  destino: EstatusDeCaso,
  calificacion?: number,
): string | undefined {
  if (!transicionesDe(caso.estatus).includes(destino)) {
    return `Un caso ${ETIQUETA_ESTATUS_DE_CASO[caso.estatus].toLowerCase()} no puede pasar a ${ETIQUETA_ESTATUS_DE_CASO[destino].toLowerCase()}.`;
  }
  if (destino === "CERRADO" && !esCalificacionValida(calificacion)) {
    return "Para cerrar el caso registra la calificación del 1 al 5.";
  }
  return undefined;
}

/**
 * Categoría de mantenimiento de un caso escalable (deducido, por validar con
 * Allan): fuga a plomería, falla a eléctrica y daño a pintura.
 */
const CATEGORIA_POR_TIPO: Partial<Record<TipoDeCaso, CategoriaMantenimiento>> = {
  FUGA: "PLOMERIA",
  FALLA: "ELECTRICA",
  DANO: "PINTURA",
};

export function categoriaDeCaso(tipo: TipoDeCaso): CategoriaMantenimiento | undefined {
  return CATEGORIA_POR_TIPO[tipo];
}

/** Solo una falla, fuga o daño sin cerrar que aún no se escaló. */
export function puedeEscalar(
  caso: Pick<CasoDeServicio, "tipo" | "estatus" | "ordenId">,
): boolean {
  return (
    categoriaDeCaso(caso.tipo) !== undefined &&
    caso.ordenId === undefined &&
    caso.estatus !== "CERRADO"
  );
}

/**
 * El centro de mantenimiento de una plaza (decisión 11): el `INMUEBLE` cuya
 * referencia es la plaza. Ahí se escalan sus casos y de ahí salen sus últimos
 * mantenimientos.
 */
export function esCentroDePlaza(
  centro: Pick<CentroDeMantenimiento, "tipo" | "referencia">,
  plazaId: string,
): boolean {
  return (
    centro.tipo === "INMUEBLE" &&
    centro.referencia?.modulo === "inmuebles" &&
    centro.referencia.id === plazaId
  );
}

export interface IndicadoresDeCasos {
  /** Casos recibidos o en atención, hoy. */
  abiertos: number;
  /** De los abiertos, los que tienen la meta de primera respuesta vencida. */
  fueraDeTiempo: number;
  /** Casos abiertos en la ventana de 30 días. */
  recibidos: number;
  /** Fracción (0 a 1) de primera respuesta en tiempo en la ventana; `null` sin casos que medir. */
  enTiempo: number | null;
  /** Horas promedio de primera respuesta en la ventana. */
  horasPrimeraRespuesta: number | null;
  /** Calificación promedio de los casos de la ventana que la tienen. */
  calificacionPromedio: number | null;
}

function promedio(valores: readonly number[]): number | null {
  return valores.length === 0
    ? null
    : valores.reduce((suma, valor) => suma + valor, 0) / valores.length;
}

/**
 * Indicadores de servicio a clientes. Abiertos y fuera de tiempo son del
 * momento; los demás, de los casos abiertos en los últimos 30 días. Regla de
 * finco para el porcentaje en tiempo: los respondidos en tiempo sobre los
 * respondidos más los sin responder que ya están fuera de tiempo (los que aún
 * pueden cumplir no cuentan).
 */
export function indicadoresDeCasos(
  casos: readonly CasoDeServicio[],
  ahora: MomentoISO,
): IndicadoresDeCasos {
  const abiertos = casos.filter(casoAbierto);
  const ventana = casos.filter((caso) => {
    const horas = horasEntre(caso.abiertoEl, ahora);
    return horas >= 0 && horas <= DIAS_VENTANA_DE_CASOS * 24;
  });
  let medidos = 0;
  let respondidosEnTiempo = 0;
  for (const caso of ventana) {
    const meta = estadoDeMeta(caso, ahora);
    if (caso.primeraRespuestaEl !== undefined) {
      medidos++;
      if (meta === "EN_TIEMPO") respondidosEnTiempo++;
    } else if (meta === "FUERA_DE_TIEMPO") {
      medidos++;
    }
  }
  return {
    abiertos: abiertos.length,
    fueraDeTiempo: abiertos.filter(
      (caso) => estadoDeMeta(caso, ahora) === "FUERA_DE_TIEMPO",
    ).length,
    recibidos: ventana.length,
    enTiempo: medidos === 0 ? null : respondidosEnTiempo / medidos,
    horasPrimeraRespuesta: promedio(
      ventana.flatMap((caso) => {
        const horas = horasDePrimeraRespuesta(caso);
        return horas === undefined ? [] : [horas];
      }),
    ),
    calificacionPromedio: promedio(
      ventana.flatMap((caso) =>
        caso.calificacion === undefined ? [] : [caso.calificacion],
      ),
    ),
  };
}
