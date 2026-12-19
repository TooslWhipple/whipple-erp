import { describe, expect, it } from "vitest";

import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  claseDeMovimiento,
  etiquetaDeMovimiento,
  existenciaDe,
  existencias,
  kardex,
  ordenarMovimientos,
  validarSalida,
  valorDeInventario,
} from "./existencias";
import type { MovimientoInventario } from "./tipos";

/** Un centavo de tolerancia: `toBeCloseTo(x, 2)` acepta diferencias menores a 0.005. */
const CENTAVO = 2;

let consecutivo = 0;

function movimiento(
  cambios: Partial<MovimientoInventario> &
    Pick<MovimientoInventario, "tipo" | "cantidad" | "costoUnitario">,
): MovimientoInventario {
  consecutivo += 1;
  const fecha = cambios.fecha ?? "2026-11-01";
  return {
    id: `mov-${consecutivo}`,
    creadoEn: `${fecha}T10:${String(consecutivo % 60).padStart(2, "0")}:00-06:00`,
    actualizadoEn: `${fecha}T10:00:00-06:00`,
    sucursalId: "suc-001",
    origen: "MANUAL",
    productoId: "prod-0001",
    almacenId: "alm-0001",
    referencia: `REF-${consecutivo}`,
    registradoPor: "usr-006",
    ...cambios,
    fecha,
  };
}

describe("existencias", () => {
  it("dos entradas a costos distintos dan el costo promedio ponderado", () => {
    const movimientos = [
      movimiento({
        tipo: "ENTRADA",
        cantidad: 10,
        costoUnitario: 100,
        fecha: "2026-11-01",
      }),
      movimiento({
        tipo: "ENTRADA",
        cantidad: 30,
        costoUnitario: 120,
        fecha: "2026-11-02",
      }),
    ];
    const [existencia] = existencias(movimientos);
    expect(existencia.cantidad).toBe(40);
    // (10 × 100 + 30 × 120) / 40 = 115
    expect(existencia.costoPromedio).toBeCloseTo(115, CENTAVO);
    expect(existencia.valor).toBeCloseTo(4600, CENTAVO);
  });

  it("una salida no cambia el costo promedio", () => {
    const movimientos = [
      movimiento({
        tipo: "ENTRADA",
        cantidad: 3,
        costoUnitario: 10,
        fecha: "2026-11-01",
      }),
      movimiento({
        tipo: "ENTRADA",
        cantidad: 1,
        costoUnitario: 20,
        fecha: "2026-11-02",
      }),
      movimiento({
        tipo: "SALIDA",
        cantidad: 2,
        costoUnitario: 12.5,
        fecha: "2026-11-03",
      }),
    ];
    const existencia = existenciaDe(movimientos, "prod-0001", "alm-0001");
    expect(existencia.cantidad).toBe(2);
    expect(existencia.costoPromedio).toBeCloseTo(12.5, CENTAVO);
    expect(existencia.valor).toBeCloseTo(25, CENTAVO);
  });

  it("una salida mayor a la existencia se rechaza con lo disponible", () => {
    const movimientos = [
      movimiento({ tipo: "ENTRADA", cantidad: 5, costoUnitario: 100 }),
    ];
    expect(() => validarSalida(movimientos, "prod-0001", "alm-0001", 6)).toThrow(
      ErrorDeNegocio,
    );
    expect(() => validarSalida(movimientos, "prod-0001", "alm-0001", 6)).toThrow(/5/);
    expect(() => validarSalida(movimientos, "prod-0001", "alm-0002", 1)).toThrow(
      "No hay existencia de este producto en el almacén.",
    );
    expect(validarSalida(movimientos, "prod-0001", "alm-0001", 5).cantidad).toBe(5);
  });

  it("un traspaso conserva la existencia total y el valor", () => {
    const entradas = [
      movimiento({
        tipo: "ENTRADA",
        cantidad: 10,
        costoUnitario: 100,
        fecha: "2026-11-01",
      }),
      movimiento({
        tipo: "ENTRADA",
        cantidad: 5,
        costoUnitario: 130,
        fecha: "2026-11-02",
      }),
    ];
    const antes = existencias(entradas);
    const promedio = antes[0].costoPromedio;
    const traspaso = [
      movimiento({
        tipo: "SALIDA",
        origen: "TRASPASO",
        cantidad: 6,
        costoUnitario: promedio,
        fecha: "2026-11-03",
        almacenContraparteId: "alm-0002",
      }),
      movimiento({
        tipo: "ENTRADA",
        origen: "TRASPASO",
        almacenId: "alm-0002",
        cantidad: 6,
        costoUnitario: promedio,
        fecha: "2026-11-03",
        almacenContraparteId: "alm-0001",
      }),
    ];
    const despues = existencias([...entradas, ...traspaso]);
    const total = (lista: typeof despues) => lista.reduce((s, e) => s + e.cantidad, 0);
    expect(total(despues)).toBe(total(antes));
    expect(valorDeInventario([...entradas, ...traspaso])).toBeCloseTo(
      valorDeInventario(entradas),
      CENTAVO,
    );
    expect(despues.find((e) => e.almacenId === "alm-0002")?.costoPromedio).toBeCloseTo(
      promedio,
      CENTAVO,
    );
  });

  it("con la existencia en cero, una nueva entrada fija el promedio en su costo", () => {
    const movimientos = [
      movimiento({
        tipo: "ENTRADA",
        cantidad: 4,
        costoUnitario: 50,
        fecha: "2026-11-01",
      }),
      movimiento({ tipo: "SALIDA", cantidad: 4, costoUnitario: 50, fecha: "2026-11-02" }),
      movimiento({
        tipo: "ENTRADA",
        cantidad: 2,
        costoUnitario: 80,
        fecha: "2026-11-03",
      }),
    ];
    const renglones = kardex(movimientos, "prod-0001", "alm-0001");
    expect(renglones[1].saldo).toBe(0);
    expect(renglones[1].valor).toBe(0);
    expect(Number.isFinite(renglones[2].costoPromedio)).toBe(true);
    expect(renglones[2].costoPromedio).toBeCloseTo(80, CENTAVO);
    expect(existenciaDe(movimientos, "prod-0001", "alm-0001").valor).toBeCloseTo(
      160,
      CENTAVO,
    );
  });

  it("ordena por fecha, luego por momento de creación y luego por inserción", () => {
    const a = movimiento({
      tipo: "ENTRADA",
      cantidad: 1,
      costoUnitario: 1,
      fecha: "2026-11-02",
    });
    const b = movimiento({
      tipo: "ENTRADA",
      cantidad: 1,
      costoUnitario: 1,
      fecha: "2026-11-01",
    });
    const c = { ...a, id: "mov-c" };
    expect(ordenarMovimientos([a, b, c]).map((m) => m.id)).toEqual([b.id, a.id, "mov-c"]);
  });

  it("clasifica los movimientos por su origen y su tipo", () => {
    expect(
      claseDeMovimiento(
        movimiento({ tipo: "SALIDA", cantidad: 1, costoUnitario: 1, origen: "AJUSTE" }),
      ),
    ).toBe("AJUSTE");
    expect(
      claseDeMovimiento(
        movimiento({
          tipo: "ENTRADA",
          cantidad: 1,
          costoUnitario: 1,
          origen: "ORDEN_COMPRA",
        }),
      ),
    ).toBe("ENTRADA");
  });

  it("una salida por venta se rotula «Venta de mostrador» y se clasifica como salida", () => {
    const venta = movimiento({
      tipo: "SALIDA",
      cantidad: 2,
      costoUnitario: 50,
      origen: "VENTA",
      origenId: "fac-0001",
    });
    expect(etiquetaDeMovimiento(venta)).toBe("Venta de mostrador");
    expect(claseDeMovimiento(venta)).toBe("SALIDA");
  });
});
