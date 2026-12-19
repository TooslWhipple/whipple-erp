import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatNumero } from "@/nucleo/formato";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type {
  ClaseMovimiento,
  Existencia,
  MovimientoInventario,
  RenglonKardex,
} from "./tipos";

/*
 * Existencias derivadas (decisión 2): no se guardan, se calculan de los
 * movimientos. Costo promedio ponderado: cada entrada lo recalcula y las
 * salidas salen al promedio vigente. El promedio se guarda sin redondear y el
 * valor se redondea a centavos.
 */

/** Tolerancia para comparar cantidades sin el ruido de los flotantes. */
const TOLERANCIA_CANTIDAD = 1e-9;

/** Cantidades con hasta cuatro decimales (metros, kilos), sin ruido de flotantes. */
export function redondearCantidad(valor: number): number {
  return Math.round(valor * 10_000) / 10_000;
}

/**
 * Orden cronológico de los movimientos: por fecha, luego por momento de
 * creación y, a igualdad de ambos, por orden de inserción (el `sort` es estable).
 */
export function ordenarMovimientos(
  movimientos: readonly MovimientoInventario[],
): MovimientoInventario[] {
  return [...movimientos].sort((a, b) =>
    a.fecha === b.fecha
      ? a.creadoEn.localeCompare(b.creadoEn)
      : a.fecha.localeCompare(b.fecha),
  );
}

interface Saldo {
  cantidad: number;
  costoPromedio: number;
}

/** Aplica un movimiento a un saldo: la entrada recalcula el promedio; la salida lo conserva. */
function aplicar(saldo: Saldo, movimiento: MovimientoInventario): Saldo {
  if (movimiento.tipo === "SALIDA") {
    return {
      cantidad: redondearCantidad(saldo.cantidad - movimiento.cantidad),
      costoPromedio: saldo.costoPromedio,
    };
  }
  const cantidad = redondearCantidad(saldo.cantidad + movimiento.cantidad);
  // Con la existencia en cero (o sin movimientos previos) el promedio es el costo de la entrada.
  const costoPromedio =
    saldo.cantidad <= TOLERANCIA_CANTIDAD || cantidad <= TOLERANCIA_CANTIDAD
      ? movimiento.costoUnitario
      : (saldo.cantidad * saldo.costoPromedio +
          movimiento.cantidad * movimiento.costoUnitario) /
        cantidad;
  return { cantidad, costoPromedio };
}

function claveDe(productoId: string, almacenId: string): string {
  return `${productoId}|${almacenId}`;
}

/**
 * Existencia por producto y almacén, con costo promedio ponderado y valor. Trae
 * también los pares que quedaron en cero (tuvieron movimientos).
 */
export function existencias(movimientos: readonly MovimientoInventario[]): Existencia[] {
  const saldos = new Map<string, Existencia>();
  for (const movimiento of ordenarMovimientos(movimientos)) {
    const clave = claveDe(movimiento.productoId, movimiento.almacenId);
    const previo = saldos.get(clave) ?? {
      productoId: movimiento.productoId,
      almacenId: movimiento.almacenId,
      cantidad: 0,
      costoPromedio: 0,
      valor: 0,
    };
    const saldo = aplicar(previo, movimiento);
    saldos.set(clave, {
      ...previo,
      ...saldo,
      valor: redondearCentavos(saldo.cantidad * saldo.costoPromedio),
    });
  }
  return [...saldos.values()];
}

/** Existencia de un producto en un almacén; en cero si no tiene movimientos. */
export function existenciaDe(
  movimientos: readonly MovimientoInventario[],
  productoId: string,
  almacenId: string,
): Existencia {
  return (
    existencias(
      movimientos.filter((m) => m.productoId === productoId && m.almacenId === almacenId),
    )[0] ?? { productoId, almacenId, cantidad: 0, costoPromedio: 0, valor: 0 }
  );
}

/**
 * Valida que se pueda sacar `cantidad` del producto en el almacén. Lanza
 * `ErrorDeNegocio` con lo disponible si no alcanza.
 */
export function validarSalida(
  movimientos: readonly MovimientoInventario[],
  productoId: string,
  almacenId: string,
  cantidad: number,
): Existencia {
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    throw new ErrorDeNegocio("La cantidad debe ser mayor que cero.");
  }
  const existencia = existenciaDe(movimientos, productoId, almacenId);
  if (cantidad > existencia.cantidad + TOLERANCIA_CANTIDAD) {
    throw new ErrorDeNegocio(
      existencia.cantidad <= TOLERANCIA_CANTIDAD
        ? "No hay existencia de este producto en el almacén."
        : `Solo hay ${formatNumero(existencia.cantidad)} disponibles en el almacén; no puedes sacar ${formatNumero(cantidad)}.`,
    );
  }
  return existencia;
}

/** Kárdex de un producto en un almacén: cada movimiento con el saldo y el promedio que deja. */
export function kardex(
  movimientos: readonly MovimientoInventario[],
  productoId: string,
  almacenId: string,
): RenglonKardex[] {
  let saldo: Saldo = { cantidad: 0, costoPromedio: 0 };
  return ordenarMovimientos(
    movimientos.filter((m) => m.productoId === productoId && m.almacenId === almacenId),
  ).map((movimiento) => {
    saldo = aplicar(saldo, movimiento);
    return {
      movimiento,
      entrada: movimiento.tipo === "ENTRADA" ? movimiento.cantidad : 0,
      salida: movimiento.tipo === "SALIDA" ? movimiento.cantidad : 0,
      saldo: saldo.cantidad,
      costoPromedio: saldo.costoPromedio,
      valor: redondearCentavos(saldo.cantidad * saldo.costoPromedio),
    };
  });
}

/** Valor total del inventario: la suma del valor de cada existencia. */
export function valorDeInventario(movimientos: readonly MovimientoInventario[]): number {
  return sumar(existencias(movimientos).map((existencia) => existencia.valor));
}

/** Entrada, salida, ajuste o traspaso: el tipo y el origen juntos, para mostrar y filtrar. */
export function claseDeMovimiento(movimiento: MovimientoInventario): ClaseMovimiento {
  if (movimiento.origen === "AJUSTE") return "AJUSTE";
  if (movimiento.origen === "TRASPASO") return "TRASPASO";
  return movimiento.tipo;
}

export const CLASES_MOVIMIENTO: readonly ClaseMovimiento[] = [
  "ENTRADA",
  "SALIDA",
  "AJUSTE",
  "TRASPASO",
];

export const ETIQUETA_CLASE_MOVIMIENTO: Record<ClaseMovimiento, string> = {
  ENTRADA: "Entrada",
  SALIDA: "Salida",
  AJUSTE: "Ajuste",
  TRASPASO: "Traspaso",
};

export const TONO_CLASE_MOVIMIENTO: Record<ClaseMovimiento, TonoChip> = {
  ENTRADA: "verde",
  SALIDA: "azul",
  AJUSTE: "ambar",
  TRASPASO: "morado",
};

/** Descripción completa del movimiento: "Ajuste de disminución", "Recepción de compra"… */
export function etiquetaDeMovimiento(movimiento: MovimientoInventario): string {
  const entra = movimiento.tipo === "ENTRADA";
  switch (movimiento.origen) {
    case "AJUSTE":
      return entra ? "Ajuste de aumento" : "Ajuste de disminución";
    case "TRASPASO":
      return entra ? "Traspaso recibido" : "Traspaso enviado";
    case "ORDEN_COMPRA":
      return "Recepción de compra";
    case "MANUAL":
      return entra ? "Entrada" : "Salida";
    case "VENTA":
      return "Venta de mostrador";
  }
}
