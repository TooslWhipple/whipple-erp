import { describe, expect, it } from "vitest";

import { validarCobroDeVenta } from "../dominio/venta";
import {
  COBRO_DE_MOSTRADOR_VACIO,
  datosDeCobroDeMostrador,
  esquemaCantidadDeLinea,
  esquemaPuntosACanjear,
} from "./esquemas";

const TOTAL = 1_160;

describe("cobro del mostrador", () => {
  it("efectivo lleva lo recibido y no el banco; el formulario completo pasa la validación", () => {
    const cobro = datosDeCobroDeMostrador(
      { ...COBRO_DE_MOSTRADOR_VACIO, montoRecibido: 1_200, cuentaBancariaId: "cb-1" },
      TOTAL,
    );
    expect(cobro).toEqual({
      forma: "EFECTIVO",
      monto: TOTAL,
      datos: { montoRecibido: 1_200 },
    });
    expect(cobro && validarCobroDeVenta(cobro, TOTAL)).toEqual({ valido: true });
  });

  it("tarjeta no lleva lo recibido y sin sus datos no pasa", () => {
    const valores = {
      ...COBRO_DE_MOSTRADOR_VACIO,
      forma: "TARJETA" as const,
      montoRecibido: 2_000,
      ultimosCuatro: "4321",
      autorizacion: "A77",
      cuentaBancariaId: "cb-1",
    };
    const cobro = datosDeCobroDeMostrador(valores, TOTAL);
    expect(cobro?.datos).toEqual({
      ultimosCuatro: "4321",
      autorizacion: "A77",
      cuentaBancariaId: "cb-1",
    });
    expect(cobro && validarCobroDeVenta(cobro, TOTAL)).toEqual({ valido: true });
    const incompleto = datosDeCobroDeMostrador(
      { ...valores, ultimosCuatro: "12" },
      TOTAL,
    );
    expect(incompleto && validarCobroDeVenta(incompleto, TOTAL)).toMatchObject({
      valido: false,
    });
  });

  it("«Dejar por cobrar» no lleva cobro", () => {
    expect(
      datosDeCobroDeMostrador({ ...COBRO_DE_MOSTRADOR_VACIO, porCobrar: true }, TOTAL),
    ).toBeUndefined();
  });
});

describe("línea y puntos", () => {
  it("la cantidad de una línea no admite cero ni negativos", () => {
    expect(esquemaCantidadDeLinea.safeParse(2.5).success).toBe(true);
    expect(esquemaCantidadDeLinea.safeParse(0).success).toBe(false);
    expect(esquemaCantidadDeLinea.safeParse(-1).success).toBe(false);
  });

  it("los puntos rechazan más del saldo, cero y decimales", () => {
    const esquema = esquemaPuntosACanjear(120);
    expect(esquema.safeParse(120).success).toBe(true);
    expect(esquema.safeParse(121).success).toBe(false);
    expect(esquema.safeParse(0).success).toBe(false);
    expect(esquema.safeParse(10.5).success).toBe(false);
  });
});
