import { describe, expect, it } from "vitest";

import {
  cambioDeEfectivo,
  metodoDeForma,
  referenciaDeCobro,
  validarCobro,
} from "./cobro";

const BANCO = { cuentaBancariaId: "cb-0001" };

describe("validarCobro", () => {
  it("un cobro en efectivo de 850 con 1 000 recibidos da cambio 150; con 800 no pasa", () => {
    expect(validarCobro("EFECTIVO", 850, 1_000, { montoRecibido: 1_000 })).toEqual({
      valido: true,
    });
    expect(cambioDeEfectivo(850, 1_000)).toBe(150);
    expect(validarCobro("EFECTIVO", 850, 1_000, { montoRecibido: 800 }).valido).toBe(
      false,
    );
  });

  it("un cheque sin número no pasa; con número, banco emisor y banco de depósito sí", () => {
    expect(
      validarCobro("CHEQUE", 400, 1_000, { bancoEmisor: "Banorte", ...BANCO }).valido,
    ).toBe(false);
    expect(
      validarCobro("CHEQUE", 400, 1_000, {
        bancoEmisor: "Banorte",
        numeroCheque: "0042",
        ...BANCO,
      }).valido,
    ).toBe(true);
  });

  it("el monto no puede pasar del saldo ni ser cero; sin banco solo pasa el efectivo", () => {
    expect(validarCobro("EFECTIVO", 1_200, 1_000, { montoRecibido: 2_000 }).valido).toBe(
      false,
    );
    expect(validarCobro("EFECTIVO", 0, 1_000, { montoRecibido: 0 }).valido).toBe(false);
    expect(
      validarCobro("TRANSFERENCIA", 100, 1_000, { claveRastreo: "ABC" }).valido,
    ).toBe(false);
    expect(
      validarCobro("TRANSFERENCIA", 100, 1_000, { claveRastreo: "ABC", ...BANCO }).valido,
    ).toBe(true);
  });

  it("la tarjeta pide cuatro dígitos y autorización", () => {
    expect(
      validarCobro("TARJETA", 100, 1_000, {
        ultimosCuatro: "123",
        autorizacion: "A1",
        ...BANCO,
      }).valido,
    ).toBe(false);
    expect(
      validarCobro("TARJETA", 100, 1_000, { ultimosCuatro: "1234", ...BANCO }).valido,
    ).toBe(false);
  });
});

describe("referenciaDeCobro", () => {
  it("la de una tarjeta lleva los últimos cuatro dígitos y la autorización", () => {
    const referencia = referenciaDeCobro("TARJETA", 100, {
      ultimosCuatro: "4821",
      autorizacion: "783215",
    });
    expect(referencia).toContain("4821");
    expect(referencia).toContain("783215");
    expect(
      referenciaDeCobro("CHEQUE", 400, { numeroCheque: "0042", bancoEmisor: "Banorte" }),
    ).toBe("Cheque 0042 de Banorte");
    expect(metodoDeForma("CHEQUE")).toBe("CHEQUE");
  });
});
