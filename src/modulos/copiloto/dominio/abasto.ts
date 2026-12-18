import type { TonoChip } from "@/components/shared";
import {
  REGLA_ETA_VENCIDA,
  alertaDeEmbarque,
  esActivo,
  type Embarque,
} from "@/modulos/comercio-exterior";
import type { SemaforoDeCredito } from "@/modulos/finanzas";
import {
  OBJETIVO_COBERTURA_DIAS,
  TONO_NIVEL_COBERTURA,
  claveDeTransito,
  type CoberturaDeProducto,
} from "@/modulos/inventario";
import type { Pedido } from "@/modulos/ventas";
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Reglas del copiloto de abasto (decisión 6 del sub-plan 18): qué está bajo el
 * objetivo de cobertura, qué contenedores vienen y qué pedidos están detenidos
 * y por qué. Diseño propio, por validar con Allan.
 */

/* ------------------------------------------------------------------ cobertura */

export interface ProductoBajoObjetivo {
  cobertura: CoberturaDeProducto;
  dias: number;
  /** Qué parte de `OBJETIVO_COBERTURA_DIAS` cubre, de 0 a 1. */
  fraccion: number;
  tono: TonoChip;
}

/** Los productos por reponer o por vigilar, del que cubre menos días al que cubre más. */
export function productosBajoObjetivo(
  coberturas: readonly CoberturaDeProducto[],
): ProductoBajoObjetivo[] {
  return coberturas
    .flatMap((cobertura): ProductoBajoObjetivo[] => {
      const { dias, nivel } = cobertura;
      if (dias === null || (nivel !== "REPONER" && nivel !== "VIGILAR")) return [];
      return [
        {
          cobertura,
          dias,
          fraccion: Math.min(1, dias / OBJETIVO_COBERTURA_DIAS),
          tono: TONO_NIVEL_COBERTURA[nivel],
        },
      ];
    })
    .sort((a, b) => a.dias - b.dias);
}

/** Cuántos productos distintos hay que comprar y cuántas piezas en total. */
export function sugerenciaDeCompra(bajoObjetivo: readonly ProductoBajoObjetivo[]): {
  productos: number;
  piezas: number;
} {
  const porComprar = bajoObjetivo.filter(({ cobertura }) => cobertura.sugerida > 0);
  return {
    productos: new Set(porComprar.map(({ cobertura }) => cobertura.productoId)).size,
    piezas: porComprar.reduce((suma, { cobertura }) => suma + cobertura.sugerida, 0),
  };
}

/* ------------------------------------------------------------------ embarques */

export interface EmbarqueEnCamino {
  embarque: Embarque;
  /** Días desde la ETA vencida; `undefined` si viene a tiempo o ya está en aduana. */
  retraso: number | undefined;
}

/** Los embarques activos: los retrasados primero (el de más días arriba) y luego por ETA. */
export function contenedoresEnCamino(
  embarques: readonly Embarque[],
  hoy: FechaISO,
): EmbarqueEnCamino[] {
  return embarques
    .filter((embarque) => esActivo(embarque.estado))
    .map((embarque) => ({
      embarque,
      retraso:
        alertaDeEmbarque(embarque, hoy)?.regla === REGLA_ETA_VENCIDA
          ? diasEntre(embarque.eta, hoy)
          : undefined,
    }))
    .sort(
      (a, b) =>
        (b.retraso ?? 0) - (a.retraso ?? 0) ||
        a.embarque.eta.localeCompare(b.embarque.eta),
    );
}

/* ------------------------------------------------------------------ pedidos detenidos */

/** Por qué está detenido un pedido, en el orden en que se evalúa. */
export const MOTIVOS_DE_DETENCION = [
  "Autorización pendiente",
  "Crédito",
  "Falta de inventario",
  "Entrega vencida",
] as const;

export type MotivoDeDetencion = (typeof MOTIVOS_DE_DETENCION)[number];

/** Semáforos de crédito que detienen una entrega. */
const SEMAFOROS_QUE_DETIENEN: readonly SemaforoDeCredito[] = [
  "CON_VENCIDO",
  "REBASADA",
  "SUSPENDIDA",
];

export interface EntradaDeDetencion {
  pedidos: readonly Pedido[];
  /** `undefined` si la solución de autorizaciones está apagada: ese motivo no se evalúa. */
  autorizaciones?: readonly Pick<Autorizacion, "estado" | "origen">[];
  /** Por cliente; `undefined` si la solución de crédito está apagada. */
  semaforos?: ReadonlyMap<string, SemaforoDeCredito>;
  /** Existencia por `claveDeTransito(sucursal, producto)`; un par sin fila es cero. */
  existencias: ReadonlyMap<string, number>;
  /** Ids de los productos que llevan inventario. */
  inventariables: ReadonlySet<string>;
}

export interface PedidoDetenido {
  pedido: Pedido;
  motivo: MotivoDeDetencion;
}

export interface ResumenDeDetenidos {
  /** Por motivo, en el orden de `MOTIVOS_DE_DETENCION`, y por fecha de entrega. */
  detenidos: PedidoDetenido[];
  /** Solo los motivos con algún pedido. */
  porMotivo: { motivo: MotivoDeDetencion; cuantos: number }[];
}

function faltaInventario(
  pedido: Pedido,
  { existencias, inventariables }: EntradaDeDetencion,
): boolean {
  return pedido.partidas.some(
    ({ productoId, cantidad }) =>
      productoId !== undefined &&
      inventariables.has(productoId) &&
      cantidad > (existencias.get(claveDeTransito(pedido.sucursalId, productoId)) ?? 0),
  );
}

function motivoDe(
  pedido: Pedido,
  entrada: EntradaDeDetencion,
  hoy: FechaISO,
): MotivoDeDetencion | undefined {
  const sinExistencia = faltaInventario(pedido, entrada);
  const vencido = pedido.fechaEntrega !== undefined && pedido.fechaEntrega < hoy;
  if (!sinExistencia && !vencido) return undefined;

  const esperaAutorizacion = entrada.autorizaciones?.some(
    ({ estado, origen }) =>
      estado === "PENDIENTE" &&
      (origen.id === pedido.id || origen.id === pedido.cotizacionId),
  );
  if (esperaAutorizacion) return "Autorización pendiente";
  const semaforo = entrada.semaforos?.get(pedido.clienteId);
  if (semaforo !== undefined && SEMAFOROS_QUE_DETIENEN.includes(semaforo)) {
    return "Crédito";
  }
  return sinExistencia ? "Falta de inventario" : "Entrega vencida";
}

/**
 * Un pedido abierto está detenido si su entrega ya venció o si a alguna
 * partida con inventario le falta existencia en su sucursal (decisión 54). Su
 * motivo es el primero que aplica; una autorización pendiente no detiene por sí
 * sola a un pedido a tiempo y con existencia.
 */
export function pedidosDetenidos(
  entrada: EntradaDeDetencion,
  hoy: FechaISO,
): ResumenDeDetenidos {
  const detenidos = entrada.pedidos
    .filter((pedido) => pedido.estado === "ABIERTO")
    .flatMap((pedido): PedidoDetenido[] => {
      const motivo = motivoDe(pedido, entrada, hoy);
      return motivo === undefined ? [] : [{ pedido, motivo }];
    })
    .sort(
      (a, b) =>
        MOTIVOS_DE_DETENCION.indexOf(a.motivo) - MOTIVOS_DE_DETENCION.indexOf(b.motivo) ||
        (a.pedido.fechaEntrega ?? "").localeCompare(b.pedido.fechaEntrega ?? "") ||
        a.pedido.folio.localeCompare(b.pedido.folio),
    );
  return {
    detenidos,
    porMotivo: MOTIVOS_DE_DETENCION.map((motivo) => ({
      motivo,
      cuantos: detenidos.filter((d) => d.motivo === motivo).length,
    })).filter(({ cuantos }) => cuantos > 0),
  };
}
