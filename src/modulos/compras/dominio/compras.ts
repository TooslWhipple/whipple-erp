import type { TonoChip } from "@/components/shared";
import { redondearCantidad } from "@/modulos/inventario";
import { TASA_IVA, redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatNumero } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import type {
  AccionRequisicion,
  EstadoOrden,
  EstadoRequisicion,
  LineaRecepcion,
  OrdenCompra,
  PartidaOrden,
  PendientePartida,
  TotalesOrden,
} from "./tipos";

/** Tolerancia para comparar cantidades sin el ruido de los flotantes. */
const TOLERANCIA = 1e-9;

/* ------------------------------------------------------------------ órdenes */

/** IVA de una orden nueva: la tasa general sobre el subtotal, al centavo. */
export function ivaDeSubtotal(subtotal: number): number {
  return redondearCentavos(subtotal * TASA_IVA);
}

/** Subtotal (cantidad por costo de cada partida), el IVA guardado y el total. */
export function totalesDeOrden(orden: {
  partidas: readonly Pick<PartidaOrden, "cantidad" | "costoUnitario">[];
  iva: number;
}): TotalesOrden {
  const subtotal = sumar(orden.partidas.map((p) => p.cantidad * p.costoUnitario));
  return { subtotal, iva: orden.iva, total: sumar([subtotal, orden.iva]) };
}

/**
 * Lo recibido de una orden con su IVA (sub-plan 07 del catálogo 88): la suma
 * de cantidad recibida por costo, más el IVA de la orden en la proporción de
 * lo recibido. Con subtotal pedido en cero, el IVA es cero. No usa
 * `totalesDeOrden`, que da el IVA de la orden completa. Es la regla única de
 * la pantalla de discrepancias, la recepción y el portal de proveedores.
 */
export function totalRecibidoDeOrden(
  orden: Pick<OrdenCompra, "partidas" | "iva">,
): number {
  const pedido = sumar(orden.partidas.map((p) => p.cantidad * p.costoUnitario));
  const recibido = sumar(orden.partidas.map((p) => p.cantidadRecibida * p.costoUnitario));
  const iva = pedido === 0 ? 0 : redondearCentavos((recibido * orden.iva) / pedido);
  return sumar([recibido, iva]);
}

function recibidaCompleta(partida: OrdenCompra["partidas"][number]): boolean {
  return partida.cantidadRecibida + TOLERANCIA >= partida.cantidad;
}

/** Decisión 5: emitida, recibida parcial o recibida según lo recibido; cancelada se guarda. */
export function estadoDeOrden(
  orden: Pick<OrdenCompra, "partidas" | "cancelada">,
): EstadoOrden {
  if (orden.cancelada) return "CANCELADA";
  if (orden.partidas.every(recibidaCompleta)) return "RECIBIDA";
  if (orden.partidas.some((p) => p.cantidadRecibida > 0)) return "RECIBIDA_PARCIAL";
  return "EMITIDA";
}

/** Lo que falta por recibir de cada partida (en cero las completas). */
export function pendientePorRecibir(
  orden: Pick<OrdenCompra, "partidas">,
): PendientePartida[] {
  return orden.partidas.map((partida) => {
    const pendiente = Math.max(
      0,
      redondearCantidad(partida.cantidad - partida.cantidadRecibida),
    );
    return {
      partidaId: partida.id,
      pendiente,
      importe: redondearCentavos(pendiente * partida.costoUnitario),
    };
  });
}

/** Importe sin IVA de lo que falta por recibir en las órdenes no canceladas. */
export function importePorRecibir(
  ordenes: readonly Pick<OrdenCompra, "partidas" | "cancelada">[],
): number {
  return sumar(
    ordenes
      .filter((orden) => !orden.cancelada)
      .flatMap((orden) => pendientePorRecibir(orden).map((p) => p.importe)),
  );
}

/**
 * Valida una recepción contra lo pendiente: al menos una línea con cantidad,
 * ninguna negativa ni mayor a lo pendiente. Devuelve las líneas con cantidad.
 */
export function validarRecepcion(
  orden: Pick<OrdenCompra, "partidas">,
  lineas: readonly LineaRecepcion[],
): LineaRecepcion[] {
  const pendientes = new Map(pendientePorRecibir(orden).map((p) => [p.partidaId, p]));
  const efectivas: LineaRecepcion[] = [];
  for (const linea of lineas) {
    const partida = orden.partidas.find((p) => p.id === linea.partidaId);
    if (!partida) {
      throw new ErrorDeNegocio("La recepción trae una partida que no es de la orden.");
    }
    if (!Number.isFinite(linea.cantidad) || linea.cantidad < 0) {
      throw new ErrorDeNegocio(
        `La cantidad de «${partida.descripcion}» no puede ser negativa.`,
      );
    }
    if (linea.cantidad === 0) {
      continue;
    }
    const pendiente = pendientes.get(partida.id)?.pendiente ?? 0;
    if (linea.cantidad > pendiente + TOLERANCIA) {
      throw new ErrorDeNegocio(
        pendiente > 0
          ? `De «${partida.descripcion}» solo faltan ${formatNumero(pendiente)} por recibir.`
          : `«${partida.descripcion}» ya se recibió completa.`,
      );
    }
    efectivas.push({
      partidaId: partida.id,
      cantidad: redondearCantidad(linea.cantidad),
    });
  }
  if (efectivas.length === 0) {
    throw new ErrorDeNegocio("Captura la cantidad recibida de al menos una partida.");
  }
  return efectivas;
}

/** Avance de recepción por importe: lo recibido sobre lo pedido (fracción de 0 a 1). */
export function avanceDeRecepcion(orden: Pick<OrdenCompra, "partidas">): number {
  const pedido = sumar(orden.partidas.map((p) => p.cantidad * p.costoUnitario));
  if (pedido <= 0) {
    return 0;
  }
  const recibido = sumar(
    orden.partidas.map((p) => Math.min(p.cantidadRecibida, p.cantidad) * p.costoUnitario),
  );
  return recibido / pedido;
}

/**
 * Compras por proveedor entre `desde` y `hasta` (inclusive), sin canceladas,
 * con el total con IVA, de mayor a menor (contrato C6).
 */
export function comprasPorProveedor(
  ordenes: readonly Pick<
    OrdenCompra,
    "proveedorId" | "fecha" | "cancelada" | "partidas" | "iva"
  >[],
  desde: FechaISO,
  hasta: FechaISO,
): { proveedorId: string; total: number; ordenes: number }[] {
  const porProveedor = new Map<string, { totales: number[]; ordenes: number }>();
  for (const orden of ordenes) {
    if (orden.cancelada || orden.fecha < desde || orden.fecha > hasta) {
      continue;
    }
    const actual = porProveedor.get(orden.proveedorId) ?? { totales: [], ordenes: 0 };
    porProveedor.set(orden.proveedorId, {
      totales: [...actual.totales, totalesDeOrden(orden).total],
      ordenes: actual.ordenes + 1,
    });
  }
  return [...porProveedor]
    .map(([proveedorId, { totales, ordenes: cuantas }]) => ({
      proveedorId,
      total: sumar(totales),
      ordenes: cuantas,
    }))
    .sort((a, b) => b.total - a.total);
}

export const ESTADOS_ORDEN: readonly EstadoOrden[] = [
  "EMITIDA",
  "RECIBIDA_PARCIAL",
  "RECIBIDA",
  "CANCELADA",
];

export const ETIQUETA_ESTADO_ORDEN: Record<EstadoOrden, string> = {
  EMITIDA: "Emitida",
  RECIBIDA_PARCIAL: "Recibida parcial",
  RECIBIDA: "Recibida",
  CANCELADA: "Cancelada",
};

export const TONO_ESTADO_ORDEN: Record<EstadoOrden, TonoChip> = {
  EMITIDA: "morado",
  RECIBIDA_PARCIAL: "azul",
  RECIBIDA: "verde",
  CANCELADA: "neutro",
};

/* ------------------------------------------------------------------ requisiciones */

const TRANSICIONES: Record<
  EstadoRequisicion,
  Partial<Record<AccionRequisicion, EstadoRequisicion>>
> = {
  BORRADOR: { SOLICITAR: "SOLICITADA" },
  SOLICITADA: { APROBAR: "APROBADA", RECHAZAR: "RECHAZADA" },
  APROBADA: { ORDENAR: "ORDENADA" },
  RECHAZADA: {},
  ORDENADA: {},
};

export const ETIQUETA_ACCION_REQUISICION: Record<AccionRequisicion, string> = {
  SOLICITAR: "solicitar",
  APROBAR: "aprobar",
  RECHAZAR: "rechazar",
  ORDENAR: "generar la orden de",
};

export const ESTADOS_REQUISICION: readonly EstadoRequisicion[] = [
  "BORRADOR",
  "SOLICITADA",
  "APROBADA",
  "RECHAZADA",
  "ORDENADA",
];

export const ETIQUETA_ESTADO_REQUISICION: Record<EstadoRequisicion, string> = {
  BORRADOR: "Borrador",
  SOLICITADA: "Solicitada",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  ORDENADA: "Ordenada",
};

export const TONO_ESTADO_REQUISICION: Record<EstadoRequisicion, TonoChip> = {
  BORRADOR: "morado",
  SOLICITADA: "ambar",
  APROBADA: "azul",
  RECHAZADA: "rojo",
  ORDENADA: "verde",
};

/** Decisión 13: el estado al que lleva la acción; una transición inválida se rechaza. */
export function transicionRequisicion(
  estado: EstadoRequisicion,
  accion: AccionRequisicion,
): EstadoRequisicion {
  const destino = TRANSICIONES[estado][accion];
  if (!destino) {
    throw new ErrorDeNegocio(
      `No se puede ${ETIQUETA_ACCION_REQUISICION[accion]} una requisición ${ETIQUETA_ESTADO_REQUISICION[estado].toLowerCase()}.`,
    );
  }
  return destino;
}
