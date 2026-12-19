import type { TonoChip } from "@/components/shared";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { diasSinConsumo, maizDelCierre, precioVigente } from "./alimentacion";
import {
  alcanzaObjetivo,
  consumoNormalPonderado,
  costoDeRacion,
  mermaDePeso,
  PARAMETROS_POR_CLASE,
  toleranciaDeMerma,
  VENTANA_DE_CONSUMO,
} from "./parametros";
import {
  accionesSugeridas,
  margenProyectado,
  pesoFinalProyectado,
  sensibilidad,
  type EntradaDeMargen,
} from "./proyeccion";
import type {
  CicloDeEngorda,
  ClaseDeGanado,
  ConsumoDiario,
  Corral,
  ListaDePrecio,
  Pesaje,
  ProveedorDeGanado,
} from "./tipos";

/*
 * Cierre de ciclo (decisiones 4 a 9 del sub-plan 19b, captura p25-3): qué
 * ciclos están por cerrar, el checklist de seis puntos, las tarjetas «por qué
 * y qué hacer» y el histórico de cerrados. Los seis puntos son literales de la
 * captura; colores y umbrales, diseño propio por validar con Allan. Un punto
 * rojo impide cerrar y uno ámbar pide comentario (decisión 58 del paraguas).
 */

/** Un ciclo abierto a esta cantidad de días (o menos) de su último día está por cerrar. */
export const DIAS_PARA_CIERRE = 7;

export type EstadoDePunto = "OK" | "AMBAR" | "ROJO" | "PENDIENTE";

export const ETIQUETA_ESTADO_DE_PUNTO: Readonly<Record<EstadoDePunto, string>> = {
  OK: "OK",
  AMBAR: "Revisar",
  ROJO: "Bloquea",
  PENDIENTE: "Pendiente",
};

export const TONO_ESTADO_DE_PUNTO: Readonly<Record<EstadoDePunto, TonoChip>> = {
  OK: "verde",
  AMBAR: "ambar",
  ROJO: "rojo",
  PENDIENTE: "neutro",
};

export type IdDePunto =
  "MERMA" | "TICKET" | "ID_DUPLICADO" | "DIAS_SIN_ALIMENTO" | "REMISION" | "RASTRO";

/** Los seis puntos de p25-3 con su etiqueta; `checklistDeCierre` los da en este orden. */
export const PUNTOS_DEL_CHECKLIST: Readonly<Record<IdDePunto, string>> = {
  MERMA: "Merma dentro de tolerancia",
  TICKET: "Ticket de báscula",
  ID_DUPLICADO: "ID duplicado",
  DIAS_SIN_ALIMENTO: "Días sin registro de alimento",
  REMISION: "Remisión",
  RASTRO: "Sacrificio rancho contra rastro",
};

export interface PuntoDelChecklist {
  id: IdDePunto;
  etiqueta: string;
  estado: EstadoDePunto;
  texto: string;
}

/** Último día del ciclo: su inicio más sus días. */
export function ultimoDiaDelCiclo(
  ciclo: Pick<CicloDeEngorda, "inicio" | "diasDelCiclo">,
): FechaISO {
  return sumarDias(ciclo.inicio, ciclo.diasDelCiclo);
}

/** Días de hoy al último día del ciclo; negativo si ya pasó. */
export function diasParaElFin(
  ciclo: Pick<CicloDeEngorda, "inicio" | "diasDelCiclo">,
  hoy: FechaISO,
): number {
  return diasEntre(hoy, ultimoDiaDelCiclo(ciclo));
}

/**
 * Ciclos abiertos a 7 días o menos de su último día, o pasados de él, del
 * más próximo (o más vencido) al más lejano.
 */
export function porCerrar(
  ciclos: readonly CicloDeEngorda[],
  hoy: FechaISO,
): CicloDeEngorda[] {
  return ciclos
    .filter((c) => c.estado === "ABIERTO" && diasParaElFin(c, hoy) <= DIAS_PARA_CIERRE)
    .sort((a, b) => diasParaElFin(a, hoy) - diasParaElFin(b, hoy));
}

/** El pesaje de salida (ticket de báscula) del ciclo, el último si hubiera dos. */
export function pesajeDeSalida(
  ciclo: Pick<CicloDeEngorda, "id">,
  pesajes: readonly Pesaje[],
): Pesaje | undefined {
  return pesajes.findLast((p) => p.cicloId === ciclo.id && p.tipo === "SALIDA");
}

/**
 * Días sin consumo registrado dentro de la ventana que siembra la bitácora:
 * de `max(inicio, hoy − 13)` a `min(ayer, último día)`. Fuera de ella no se
 * juzga; si el rango queda vacío son cero.
 */
export function diasSinRegistroDeAlimento(
  ciclo: CicloDeEngorda,
  consumos: readonly ConsumoDiario[],
  hoy: FechaISO,
): number {
  const inicioDeVentana = sumarDias(hoy, -(VENTANA_DE_CONSUMO - 1));
  const desde = inicioDeVentana < ciclo.inicio ? ciclo.inicio : inicioDeVentana;
  const ayer = sumarDias(hoy, -1);
  const ultimo = ultimoDiaDelCiclo(ciclo);
  const hasta = ayer < ultimo ? ayer : ultimo;
  if (desde > hasta) return 0;
  return diasSinConsumo(ciclo, consumos, desde, hasta);
}

/** Diferencia de rastro contra rancho con signo: "−1 cab". */
function diferenciaDeCabezas(diferencia: number): string {
  const signo = diferencia < 0 ? "−" : "+";
  return `${signo}${formatNumero(Math.abs(diferencia))} cab`;
}

function punto(id: IdDePunto, estado: EstadoDePunto, texto: string): PuntoDelChecklist {
  return { id, etiqueta: PUNTOS_DEL_CHECKLIST[id], estado, texto };
}

/**
 * Los seis puntos del pre-cierre (decisión 5). Sin `cabezasEnRastro`, el de
 * rancho contra rastro queda pendiente: se captura al cerrar y no bloquea.
 */
export function checklistDeCierre(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
  consumos: readonly ConsumoDiario[],
  hoy: FechaISO,
  cabezasEnRastro?: number,
): PuntoDelChecklist[] {
  const merma = mermaDePeso(ciclo.pesoOrigen, ciclo.pesoJaula);
  const tolerancia = toleranciaDeMerma(ciclo.horasEnRuta);
  const textoMerma = `${formatPorcentaje(merma)} contra ${formatPorcentaje(tolerancia)}`;
  const salida = pesajeDeSalida(ciclo, pesajes);
  const sinAlimento = diasSinRegistroDeAlimento(ciclo, consumos, hoy);

  let rastro: PuntoDelChecklist;
  if (cabezasEnRastro === undefined) {
    rastro = punto("RASTRO", "PENDIENTE", "Se captura al cerrar");
  } else if (cabezasEnRastro === ciclo.cabezas) {
    rastro = punto("RASTRO", "OK", "Coinciden");
  } else {
    rastro = punto(
      "RASTRO",
      "AMBAR",
      `${diferenciaDeCabezas(cabezasEnRastro - ciclo.cabezas)} · evidencia`,
    );
  }

  return [
    merma <= tolerancia
      ? punto("MERMA", "OK", textoMerma)
      : punto("MERMA", "AMBAR", textoMerma),
    salida
      ? punto("TICKET", "OK", "Registrado")
      : punto("TICKET", "ROJO", "Falta el pesaje de salida"),
    ciclo.idsDuplicados === 0
      ? punto("ID_DUPLICADO", "OK", "Sin duplicados")
      : punto(
          "ID_DUPLICADO",
          "ROJO",
          formatCantidad(ciclo.idsDuplicados, "pendiente", "pendientes"),
        ),
    sinAlimento === 0
      ? punto("DIAS_SIN_ALIMENTO", "OK", "Sin huecos")
      : punto("DIAS_SIN_ALIMENTO", "AMBAR", formatCantidad(sinAlimento, "día", "días")),
    ciclo.remisionRecibida
      ? punto("REMISION", "OK", "Recibida")
      : punto("REMISION", "ROJO", "Falta la remisión"),
    rastro,
  ];
}

export function puntosEnEstado(
  checklist: readonly PuntoDelChecklist[],
  estado: EstadoDePunto,
): PuntoDelChecklist[] {
  return checklist.filter((p) => p.estado === estado);
}

/** Si el ciclo puede cerrarse: no, mientras haya un punto rojo (el motivo los nombra). */
export function puedeCerrarse(
  checklist: readonly PuntoDelChecklist[],
): { puede: true } | { puede: false; motivo: string } {
  const rojos = puntosEnEstado(checklist, "ROJO");
  if (rojos.length === 0) return { puede: true };
  return {
    puede: false,
    motivo: `Resuelve antes de cerrar: ${rojos.map((p) => p.etiqueta).join(", ")}.`,
  };
}

/** Un punto ámbar obliga a explicar el cierre en el comentario. */
export function pideComentario(checklist: readonly PuntoDelChecklist[]): boolean {
  return puntosEnEstado(checklist, "AMBAR").length > 0;
}

export type IdDeTarjeta = "CONCILIACION" | "BAJO_MARGEN" | "OPORTUNIDAD";

export interface TarjetaDeCierre {
  id: IdDeTarjeta;
  tono: TonoChip;
  titulo: string;
  porQue: string;
  queHacer: string;
}

/**
 * Tarjetas «por qué y qué hacer» (decisión 7). La de conciliación solo con
 * cabezas en rastro capturadas que no cuadran; las de margen, solo con la
 * entrada del margen del ciclo.
 */
export function tarjetasDeCierre({
  ciclo,
  margen,
  cabezasEnRastro,
}: {
  ciclo: Pick<CicloDeEngorda, "cabezas" | "clase">;
  margen?: EntradaDeMargen;
  cabezasEnRastro?: number;
}): TarjetaDeCierre[] {
  const tarjetas: TarjetaDeCierre[] = [];
  if (cabezasEnRastro !== undefined && cabezasEnRastro !== ciclo.cabezas) {
    tarjetas.push({
      id: "CONCILIACION",
      tono: "rojo",
      titulo: "Conciliación pendiente",
      porQue: `Rancho ${formatNumero(ciclo.cabezas)} cab contra rastro ${formatNumero(cabezasEnRastro)} cab (${diferenciaDeCabezas(cabezasEnRastro - ciclo.cabezas)}).`,
      queHacer: "Explica la diferencia en el comentario del cierre: evidencia o ajuste.",
    });
  }
  if (margen) {
    const { margen: proyectado } = margenProyectado(margen);
    if (!alcanzaObjetivo(proyectado, ciclo.clase)) {
      tarjetas.push({
        id: "BAJO_MARGEN",
        tono: "ambar",
        titulo: "Bajo margen proyectado",
        porQue: `${formatPorcentaje(proyectado)} contra ${formatPorcentaje(PARAMETROS_POR_CLASE[ciclo.clase].margenObjetivo)} objetivo de clase ${ciclo.clase}.`,
        queHacer: accionesSugeridas(proyectado, ciclo.clase).join(" · "),
      });
    }
    const ahorro = sensibilidad(margen).alimentoMenos5;
    if (ahorro > 0) {
      tarjetas.push({
        id: "OPORTUNIDAD",
        tono: "verde",
        titulo: "Oportunidad",
        porQue: `Alimento −5 % → +${formatMoneda(ahorro)}`,
        queHacer: "Negociar el alimento o buscar una fórmula equivalente más barata.",
      });
    }
  }
  return tarjetas;
}

export interface FilaDeHistorico {
  cicloId: string;
  folio: string;
  corral: string;
  proveedor: string;
  /** Fecha de cierre. */
  fecha: FechaISO;
  clase: ClaseDeGanado;
  cabezas: number;
  cabezasEnRastro: number;
  /** Fracción. */
  margenReal: number;
  /** Margen de la curva original con el precio del cierre; `undefined` sin maíz en las listas. */
  margenOriginal?: number;
  /** Margen real menos el original, en fracción. */
  contraReal?: number;
}

/** Margen de la curva original de un ciclo cerrado, con el precio de venta de su cierre (decisión 9). */
function margenOriginal(
  ciclo: CicloDeEngorda,
  precioVenta: number,
  pesajes: readonly Pesaje[],
  listas: readonly ListaDePrecio[],
  fecha: FechaISO,
): number | undefined {
  if (!listas.some((l) => l.tipo === "MAIZ")) return undefined;
  return margenProyectado({
    cabezas: ciclo.cabezas,
    pesoFinal: pesoFinalProyectado(ciclo, pesajes).antes,
    precioVenta,
    pesoOrigen: ciclo.pesoOrigen,
    precioCompra: ciclo.precioCompraPorKilo,
    consumoPorCabezaDia: consumoNormalPonderado(ciclo.diasDelCiclo),
    dias: ciclo.diasDelCiclo,
    costoRacion: costoDeRacion(maizDelCierre(listas, fecha)),
  }).margen;
}

/**
 * El histórico de ciclos cerrados (decisión 9): con la clave del corral, el
 * nombre del proveedor y la proyección contra real, del cierre más reciente
 * al más antiguo.
 */
export function filasDeHistorico({
  ciclos,
  corrales,
  proveedores,
  pesajes,
  listas,
}: {
  ciclos: readonly CicloDeEngorda[];
  corrales: readonly Corral[];
  proveedores: readonly ProveedorDeGanado[];
  pesajes: readonly Pesaje[];
  listas: readonly ListaDePrecio[];
}): FilaDeHistorico[] {
  const filas: FilaDeHistorico[] = [];
  for (const ciclo of ciclos) {
    const { cierre } = ciclo;
    if (ciclo.estado !== "CERRADO" || !cierre) continue;
    const original = margenOriginal(
      ciclo,
      cierre.precioVentaPorKilo,
      pesajes,
      listas,
      cierre.fecha,
    );
    filas.push({
      cicloId: ciclo.id,
      folio: ciclo.folio,
      corral: corrales.find((c) => c.id === ciclo.corralId)?.clave ?? ciclo.corralId,
      proveedor:
        proveedores.find((p) => p.id === ciclo.proveedorId)?.nombre ?? ciclo.proveedorId,
      fecha: cierre.fecha,
      clase: ciclo.clase,
      cabezas: ciclo.cabezas,
      cabezasEnRastro: cierre.cabezasEnRastro,
      margenReal: cierre.margenReal,
      margenOriginal: original,
      contraReal: original === undefined ? undefined : cierre.margenReal - original,
    });
  }
  return filas.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
}

/** Valores por omisión del cierre: el peso del ticket de báscula y el precio de venta vigente de la clase. */
export function valoresPorOmisionDeCierre(
  ciclo: CicloDeEngorda,
  pesajes: readonly Pesaje[],
  listas: readonly ListaDePrecio[],
  hoy: FechaISO,
): { pesoFinal?: number; precioVenta?: number } {
  return {
    pesoFinal: pesajeDeSalida(ciclo, pesajes)?.pesoPromedio,
    precioVenta: precioVigente(listas, { tipo: "VENTA", clase: ciclo.clase }, hoy),
  };
}
