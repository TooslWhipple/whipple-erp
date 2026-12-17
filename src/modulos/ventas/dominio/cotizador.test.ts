import { describe, expect, it } from "vitest";

import {
  MARGEN_PISO,
  PASO_DIRECCION_COTIZADOR,
  PASO_GERENTE_COTIZADOR,
  TIPO_AUTORIZACION_COTIZADOR,
  aprobacionCubre,
  descuentoEnPesos,
  disponibilidadDeLinea,
  nivelDeMargen,
  partidasDelCotizador,
  pasosDeAprobacion,
  porcentajeDisponible,
  precioDeReferencia,
  resumenDePartidas,
  resumenDelCotizador,
  tramoDeDescuento,
} from "./cotizador";
import { unProducto, unaAutorizacion, unaLinea, unaPartida } from "./fixtures";

describe("caso de la captura reducido al modelo del plan", () => {
  it("lista 139,755 con 7.66% da neto 129,048, margen 26.1%, total 149,696 y tramo de Dirección", () => {
    const producto = unProducto({ precioVenta: 139_755, costo: 95_367 });
    const resumen = resumenDelCotizador([unaLinea(producto)], 7.66, 18.5, 0.16);
    expect(resumen.precioLista).toBe(139_755);
    expect(resumen.precioNeto).toBeCloseTo(129_048, -1);
    expect(resumen.margen).toBeCloseTo(0.261, 3);
    expect(resumen.nivelDeMargen).toBe("ENTRE_PISO_Y_OBJETIVO");
    expect(resumen.totales.total).toBeCloseTo(149_696, -1);
    expect(resumen.tramo).toBe("DIRECCION");
    expect(resumen.pasos).toEqual([PASO_GERENTE_COTIZADOR, PASO_DIRECCION_COTIZADOR]);
  });
});

describe("tramos de descuento", () => {
  it("0% sin aprobación, 5% el gerente y 5.01% Dirección", () => {
    expect(tramoDeDescuento(0)).toBe("SIN_APROBACION");
    expect(tramoDeDescuento(5)).toBe("GERENTE");
    expect(tramoDeDescuento(5.01)).toBe("DIRECCION");
  });

  it("un margen bajo el piso exige los dos niveles aunque no haya descuento", () => {
    expect(pasosDeAprobacion(0, 0.3)).toEqual([]);
    expect(pasosDeAprobacion(3, 0.3)).toEqual([PASO_GERENTE_COTIZADOR]);
    expect(pasosDeAprobacion(0, 0.2)).toEqual([
      PASO_GERENTE_COTIZADOR,
      PASO_DIRECCION_COTIZADOR,
    ]);
  });

  it("margen de 0.25 exacto queda entre piso y objetivo; 0.2499 bajo el piso", () => {
    expect(nivelDeMargen(MARGEN_PISO)).toBe("ENTRE_PISO_Y_OBJETIVO");
    expect(nivelDeMargen(0.2499)).toBe("BAJO_PISO");
    expect(nivelDeMargen(0.3)).toBe("OBJETIVO");
  });

  it("sin líneas no exige aprobación por margen", () => {
    expect(resumenDelCotizador([], 0, 18.5, 0.16).pasos).toEqual([]);
  });
});

describe("partidas del cotizador", () => {
  it("una línea con precio anterior (recotizar) sustituye al precio de catálogo", () => {
    const [partida] = partidasDelCotizador([unaLinea(unProducto(), 3, 900)], 2, 18.5);
    expect(partida).toMatchObject({ precioUnitario: 900, cantidad: 3, descuento: 2 });
  });

  it("una línea en USD se convierte a pesos con el tipo de cambio", () => {
    const producto = unProducto({ precioVenta: 100, costo: 80, moneda: "USD" });
    const resumen = resumenDelCotizador([unaLinea(producto, 2)], 0, 18.5, 0.16);
    expect(resumen.precioLista).toBe(3_700);
    expect(resumen.costo).toBe(2_960);
    expect(resumen.margen).toBeCloseTo(0.2, 6);
    expect(resumen.nivelDeMargen).toBe("BAJO_PISO");
  });
});

describe("resumen de partidas guardadas", () => {
  it("un precio bajado a mano cuenta como descuento contra lista y una partida sin producto vale su precio", () => {
    const productos = [unProducto()];
    const resumen = resumenDePartidas(
      [
        unaPartida({ precioUnitario: 900, cantidad: 1 }),
        unaPartida({ productoId: undefined, precioUnitario: 500, cantidad: 1 }),
      ],
      productos,
      18.5,
      0.16,
    );
    expect(resumen.precioLista).toBe(1_500);
    expect(resumen.precioNeto).toBe(1_400);
    expect(resumen.costo).toBe(700);
    expect(resumen.ahorroContraLista).toBeCloseTo(1 / 15, 6);
    expect(resumen.tramo).toBe("DIRECCION");
    expect(descuentoEnPesos(resumen)).toBe(100);
  });
});

describe("cobertura de una autorización", () => {
  const requeridos = [PASO_GERENTE_COTIZADOR, PASO_DIRECCION_COTIZADOR];
  const autorizada = unaAutorizacion({
    tipo: TIPO_AUTORIZACION_COTIZADOR,
    estado: "AUTORIZADA",
    importe: 800,
    pasos: requeridos.map((paso) => ({ ...paso, decision: "AUTORIZAR" as const })),
  });

  it("cubre solo autorizada, con importe suficiente y con los pasos exigidos", () => {
    expect(aprobacionCubre(autorizada, requeridos, 800)).toBe(true);
    expect(aprobacionCubre({ ...autorizada, estado: "PENDIENTE" }, requeridos, 800)).toBe(
      false,
    );
    expect(aprobacionCubre(undefined, requeridos, 800)).toBe(false);
    expect(
      aprobacionCubre(
        { ...autorizada, pasos: [{ ...PASO_GERENTE_COTIZADOR }] },
        requeridos,
        800,
      ),
    ).toBe(false);
  });

  it("ya no cubre un descuento mayor que el autorizado", () => {
    expect(aprobacionCubre(autorizada, requeridos, 800.01)).toBe(false);
  });
});

describe("disponibilidad", () => {
  it("520 en la base menos 260 comprometidos deja 260", () => {
    const linea = disponibilidadDeLinea("prod-1", 132, 520, 260);
    expect(linea).toMatchObject({ disponibles: 260, alcanza: true });
  });

  it("nunca es negativa y una línea sin necesidad alcanza", () => {
    expect(disponibilidadDeLinea("prod-1", 5, 10, 30).disponibles).toBe(0);
    expect(disponibilidadDeLinea("prod-1", 0, 0, 0).alcanza).toBe(true);
  });

  it("el porcentaje es la fracción de líneas que alcanzan, 1 sin líneas", () => {
    expect(porcentajeDisponible([])).toBe(1);
    expect(
      porcentajeDisponible([
        disponibilidadDeLinea("a", 5, 10, 0),
        disponibilidadDeLinea("b", 50, 10, 0),
      ]),
    ).toBe(0.5);
  });
});

describe("precio de referencia", () => {
  it("costo 750 en pesos da 1,000 y 40 USD a 18.5 da 986.67", () => {
    expect(precioDeReferencia({ costo: 750, moneda: "MXN" })).toBe(1_000);
    expect(precioDeReferencia({ costo: 40, moneda: "USD" }, 18.5)).toBe(986.67);
  });
});
