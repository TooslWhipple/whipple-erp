import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { ErrorDeNegocio, type FechaISO, type MomentoISO } from "@/nucleo/tipos";

import type {
  DanoDeMercancia,
  DisposicionDano,
  EstadoCargo,
  EstatusDano,
  TipoDano,
} from "./tipos";

/*
 * Mercancía dañada (decisiones 2 a 5), con la lógica de foly: dos ejes
 * independientes, el físico (`estatus`) y el financiero (`estadoDeCargo`, que
 * se deduce). Funciones puras: los servicios las aplican y las pantallas las
 * muestran.
 */

export const PREFIJO_FOLIO_DANO = "DAN";

/* ------------------------------------------------------------------ catálogos */

export const ESTATUS_DANO: readonly EstatusDano[] = [
  "POR_REALIZAR",
  "REALIZANDO",
  "FINALIZADA",
  "CANCELADA",
];

export const ETIQUETA_ESTATUS_DANO: Readonly<Record<EstatusDano, string>> = {
  POR_REALIZAR: "Por realizar",
  REALIZANDO: "Realizando",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
};

export const TONO_ESTATUS_DANO: Readonly<Record<EstatusDano, TonoChip>> = {
  POR_REALIZAR: "ambar",
  REALIZANDO: "azul",
  FINALIZADA: "verde",
  CANCELADA: "neutro",
};

export const TIPOS_DANO: readonly TipoDano[] = [
  "ROTO",
  "NO_FUNCIONA",
  "RAYON",
  "GOLPEADO",
  "HUMEDAD",
  "FALTANTE",
];

export const ETIQUETA_TIPO_DANO: Readonly<Record<TipoDano, string>> = {
  ROTO: "Roto",
  NO_FUNCIONA: "No funciona",
  RAYON: "Rayón",
  GOLPEADO: "Golpeado",
  HUMEDAD: "Humedad",
  FALTANTE: "Faltante",
};

/** Las cinco disposiciones, en el orden en que se ofrecen (la primera es la de registro). */
export const DISPOSICIONES_DANO: readonly DisposicionDano[] = [
  "PENDIENTE_DE_EVALUAR",
  "REPARACION_INTERNA",
  "REPARACION_PROVEEDOR",
  "VENTA_DE_LIQUIDACION",
  "DEVOLUCION_A_PROVEEDOR",
];

export const ETIQUETA_DISPOSICION_DANO: Readonly<Record<DisposicionDano, string>> = {
  PENDIENTE_DE_EVALUAR: "Pendiente de evaluar",
  REPARACION_INTERNA: "Reparación interna",
  REPARACION_PROVEEDOR: "Reparación con proveedor",
  VENTA_DE_LIQUIDACION: "Venta de liquidación",
  DEVOLUCION_A_PROVEEDOR: "Devolución al proveedor",
};

export const ETIQUETA_ESTADO_CARGO: Readonly<Record<EstadoCargo, string>> = {
  SIN_CARGO: "Sin cargo",
  PENDIENTE: "Cargo pendiente",
  DESCONTADO: "Descontado",
};

export const TONO_ESTADO_CARGO: Readonly<Record<EstadoCargo, TonoChip>> = {
  SIN_CARGO: "neutro",
  PENDIENTE: "ambar",
  DESCONTADO: "verde",
};

/* ------------------------------------------------------------------ reglas */

/** Las disposiciones que involucran al proveedor y por eso lo exigen (decisión 3). */
export function exigeProveedor(disposicion: DisposicionDano): boolean {
  return (
    disposicion === "REPARACION_PROVEEDOR" || disposicion === "DEVOLUCION_A_PROVEEDOR"
  );
}

/** Abierto: por realizar o realizando. Finalizado o cancelado ya no cambia. */
export function danoAbierto(dano: Pick<DanoDeMercancia, "estatus">): boolean {
  return dano.estatus === "POR_REALIZAR" || dano.estatus === "REALIZANDO";
}

/**
 * Lo que se le cobra al proveedor: las piezas por su costo en una devolución,
 * el costo de reparación en una reparación con proveedor y cero en las demás.
 * Un daño cancelado nunca es cargo.
 */
export function cargoAProveedor(dano: DanoDeMercancia): number {
  if (dano.estatus === "CANCELADA") {
    return 0;
  }
  switch (dano.disposicion) {
    case "DEVOLUCION_A_PROVEEDOR":
      return redondearCentavos(dano.cantidad * dano.costoUnitario);
    case "REPARACION_PROVEEDOR":
      return redondearCentavos(dano.costoReparacion ?? 0);
    default:
      return 0;
  }
}

/** Eje financiero: sin cargo, pendiente o descontado. No depende del estatus físico. */
export function estadoDeCargo(dano: DanoDeMercancia): EstadoCargo {
  if (cargoAProveedor(dano) <= 0) {
    return "SIN_CARGO";
  }
  return dano.cargoDescontadoEn ? "DESCONTADO" : "PENDIENTE";
}

/** El estatus al que se puede pasar desde cada uno (decisión 2). */
const DESTINOS: Readonly<Record<EstatusDano, readonly EstatusDano[]>> = {
  POR_REALIZAR: ["REALIZANDO", "CANCELADA"],
  REALIZANDO: ["FINALIZADA", "CANCELADA"],
  FINALIZADA: [],
  CANCELADA: [],
};

/**
 * Por qué no se puede pasar el daño a `destino`, o `null` si se puede. Para
 * avanzar hace falta una disposición evaluada y, si la disposición involucra al
 * proveedor, el proveedor; para cancelar, el motivo y que el cargo no se haya
 * descontado ya.
 */
export function errorDeTransicion(
  dano: DanoDeMercancia,
  destino: EstatusDano,
  motivo?: string,
): string | null {
  if (!DESTINOS[dano.estatus].includes(destino)) {
    return danoAbierto(dano)
      ? `Un daño ${ETIQUETA_ESTATUS_DANO[dano.estatus].toLowerCase()} no pasa a ${ETIQUETA_ESTATUS_DANO[destino].toLowerCase()}.`
      : `El daño ya está ${ETIQUETA_ESTATUS_DANO[dano.estatus].toLowerCase()}: no cambia.`;
  }
  if (destino === "CANCELADA") {
    if (dano.cargoDescontadoEn) {
      return "El cargo ya se descontó al proveedor: el daño no se puede cancelar.";
    }
    if (!motivo?.trim()) {
      return "Escribe el motivo de la cancelación.";
    }
    return null;
  }
  if (dano.disposicion === "PENDIENTE_DE_EVALUAR") {
    return "Evalúa el daño y elige qué se hace con la pieza antes de avanzarlo.";
  }
  if (exigeProveedor(dano.disposicion) && !dano.proveedorId) {
    return `${ETIQUETA_DISPOSICION_DANO[dano.disposicion]} necesita el proveedor.`;
  }
  return null;
}

/** Los cambios que deja una transición válida: el estatus y, al cerrar, el momento y el motivo. */
export function aplicarTransicion(
  dano: DanoDeMercancia,
  destino: EstatusDano,
  momento: MomentoISO,
  motivo?: string,
): Pick<DanoDeMercancia, "estatus"> &
  Partial<Pick<DanoDeMercancia, "cerradoEn" | "motivoCancelacion">> {
  const error = errorDeTransicion(dano, destino, motivo);
  if (error) {
    throw new ErrorDeNegocio(error);
  }
  if (destino === "CANCELADA") {
    return { estatus: destino, cerradoEn: momento, motivoCancelacion: motivo?.trim() };
  }
  return destino === "FINALIZADA"
    ? { estatus: destino, cerradoEn: momento }
    : { estatus: destino };
}

/** Lo que se evalúa o edita de un daño abierto. */
export interface CambiosDeDano {
  disposicion: DisposicionDano;
  proveedorId?: string;
  costoReparacion?: number;
  cantidad: number;
}

/**
 * Por qué no se pueden aplicar esos cambios, o `null`. Solo se edita un daño
 * abierto; uno realizando no vuelve a «pendiente de evaluar»; las disposiciones
 * con proveedor lo exigen; y con el cargo descontado no cambian la
 * disposición, las piezas ni el costo de reparación (decisión 3).
 */
export function errorDeCambios(
  dano: DanoDeMercancia,
  cambios: CambiosDeDano,
): string | null {
  if (!danoAbierto(dano)) {
    return `El daño está ${ETIQUETA_ESTATUS_DANO[dano.estatus].toLowerCase()}: ya no se edita.`;
  }
  if (!Number.isInteger(cambios.cantidad) || cambios.cantidad <= 0) {
    return "Las piezas deben ser un número entero mayor que cero.";
  }
  if (
    cambios.costoReparacion !== undefined &&
    (!Number.isFinite(cambios.costoReparacion) || cambios.costoReparacion < 0)
  ) {
    return "El costo de reparación no puede ser negativo.";
  }
  if (dano.estatus === "REALIZANDO" && cambios.disposicion === "PENDIENTE_DE_EVALUAR") {
    return "Un daño que ya se está realizando no vuelve a pendiente de evaluar.";
  }
  if (exigeProveedor(cambios.disposicion) && !cambios.proveedorId) {
    return `${ETIQUETA_DISPOSICION_DANO[cambios.disposicion]} necesita el proveedor.`;
  }
  if (
    dano.cargoDescontadoEn &&
    (cambios.disposicion !== dano.disposicion ||
      cambios.cantidad !== dano.cantidad ||
      (cambios.costoReparacion ?? 0) !== (dano.costoReparacion ?? 0))
  ) {
    return "El cargo ya se descontó al proveedor: no cambian la disposición, las piezas ni el costo de reparación.";
  }
  return null;
}

/** Por qué no se puede registrar el descuento del cargo, o `null`: solo con cargo pendiente. */
export function errorDeDescuento(dano: DanoDeMercancia): string | null {
  const estado = estadoDeCargo(dano);
  if (estado === "DESCONTADO") {
    return "El cargo de este daño ya se descontó.";
  }
  if (estado === "SIN_CARGO") {
    return "Este daño no tiene cargo al proveedor.";
  }
  return null;
}

/**
 * ¿Finalizar el daño da de baja la pieza? Sí si sale del almacén: devolución
 * al proveedor o venta de liquidación (decisión 4). Las reparaciones no.
 */
export function bajaAlFinalizar(dano: Pick<DanoDeMercancia, "disposicion">): boolean {
  return (
    dano.disposicion === "DEVOLUCION_A_PROVEEDOR" ||
    dano.disposicion === "VENTA_DE_LIQUIDACION"
  );
}

/** Motivo del ajuste de baja que deja un daño al finalizarse. */
export function motivoDeBaja(dano: Pick<DanoDeMercancia, "folio">): string {
  return `Mercancía dañada ${dano.folio}`;
}

/* ------------------------------------------------------------------ tiempo */

export interface TiempoTranscurrido {
  dias: number;
  horas: number;
  minutos: number;
  /** Minutos totales, para ordenar. */
  totalMinutos: number;
}

/**
 * Tiempo desde el registro (`creadoEn`) hasta el cierre o, si sigue abierto,
 * hasta `ahora` (decisión 5). Resta de momentos, como `haceCuanto`.
 */
export function tiempoTranscurrido(
  dano: Pick<DanoDeMercancia, "creadoEn" | "cerradoEn">,
  ahora: MomentoISO,
): TiempoTranscurrido {
  const fin = dano.cerradoEn ?? ahora;
  const totalMinutos = Math.max(
    0,
    Math.floor((Date.parse(fin) - Date.parse(dano.creadoEn)) / 60_000),
  );
  return {
    dias: Math.floor(totalMinutos / 1_440),
    horas: Math.floor((totalMinutos % 1_440) / 60),
    minutos: totalMinutos % 60,
    totalMinutos,
  };
}

/** «3 d 4 h 12 min», sin las unidades mayores en cero. */
export function formatTiempo(tiempo: TiempoTranscurrido): string {
  if (tiempo.dias > 0) {
    return `${tiempo.dias} d ${tiempo.horas} h ${tiempo.minutos} min`;
  }
  if (tiempo.horas > 0) {
    return `${tiempo.horas} h ${tiempo.minutos} min`;
  }
  return `${tiempo.minutos} min`;
}

/* ------------------------------------------------------------------ pestañas */

export type PestanaDano =
  "TODOS" | "POR_REALIZAR" | "REALIZANDO" | "FINALIZADAS" | "CANCELADAS";

export const PESTANAS_DANO: readonly PestanaDano[] = [
  "TODOS",
  "POR_REALIZAR",
  "REALIZANDO",
  "FINALIZADAS",
  "CANCELADAS",
];

export const ETIQUETA_PESTANA_DANO: Readonly<Record<PestanaDano, string>> = {
  TODOS: "Todos",
  POR_REALIZAR: "Por realizar",
  REALIZANDO: "Realizando",
  FINALIZADAS: "Finalizadas",
  CANCELADAS: "Canceladas",
};

const ESTATUS_DE_PESTANA: Readonly<Record<Exclude<PestanaDano, "TODOS">, EstatusDano>> = {
  POR_REALIZAR: "POR_REALIZAR",
  REALIZANDO: "REALIZANDO",
  FINALIZADAS: "FINALIZADA",
  CANCELADAS: "CANCELADA",
};

/** Los daños de una pestaña: todos, o los de su estatus. */
export function filtrarDanos(
  danos: readonly DanoDeMercancia[],
  pestana: PestanaDano,
): DanoDeMercancia[] {
  if (pestana === "TODOS") {
    return [...danos];
  }
  const estatus = ESTATUS_DE_PESTANA[pestana];
  return danos.filter((dano) => dano.estatus === estatus);
}

/* ------------------------------------------------------------------ por proveedor */

/** Los daños ligados a un proveedor, en cualquier estatus. */
export function danosDeProveedor(
  danos: readonly DanoDeMercancia[],
  proveedorId: string,
): DanoDeMercancia[] {
  return danos.filter((dano) => dano.proveedorId === proveedorId);
}

export interface CargosDeProveedor {
  registros: number;
  pendiente: number;
  descontado: number;
}

/** Daños de un proveedor sin contar los cancelados, y sus cargos pendientes y descontados. */
export function cargosDeProveedor(
  danos: readonly DanoDeMercancia[],
  proveedorId: string,
): CargosDeProveedor {
  const vigentes = danosDeProveedor(danos, proveedorId).filter(
    (dano) => dano.estatus !== "CANCELADA",
  );
  const cargoEn = (estado: EstadoCargo) =>
    sumar(vigentes.filter((d) => estadoDeCargo(d) === estado).map(cargoAProveedor));
  return {
    registros: vigentes.length,
    pendiente: cargoEn("PENDIENTE"),
    descontado: cargoEn("DESCONTADO"),
  };
}

export interface IndiceDeDanos {
  registros: number;
  piezas: number;
  /** Piezas por costo unitario. */
  importe: number;
}

/**
 * Daños de un proveedor registrados entre dos fechas (inclusive), sin los
 * cancelados: los que cuentan para su índice. Quien desglosa ese índice (el
 * scorecard de compras) parte de aquí para que el total y el desglose cuadren.
 */
export function danosDelPeriodo(
  danos: readonly DanoDeMercancia[],
  proveedorId: string,
  desde: FechaISO,
  hasta: FechaISO,
): DanoDeMercancia[] {
  return danosDeProveedor(danos, proveedorId).filter(
    (dano) => dano.estatus !== "CANCELADA" && dano.fecha >= desde && dano.fecha <= hasta,
  );
}

/** El índice de los daños de un proveedor del periodo (`danosDelPeriodo`). */
export function indiceDeDanos(
  danos: readonly DanoDeMercancia[],
  proveedorId: string,
  desde: FechaISO,
  hasta: FechaISO,
): IndiceDeDanos {
  const delPeriodo = danosDelPeriodo(danos, proveedorId, desde, hasta);
  return {
    registros: delPeriodo.length,
    piezas: delPeriodo.reduce((suma, dano) => suma + dano.cantidad, 0),
    importe: sumar(delPeriodo.map((dano) => dano.cantidad * dano.costoUnitario)),
  };
}
