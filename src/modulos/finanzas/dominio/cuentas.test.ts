import { describe, expect, it } from "vitest";

import {
  aplicarPago,
  calcularIva,
  estadoDeCuenta,
  folioDisponible,
  revertirPago,
  validarEdicion,
  vencimientoSugerido,
} from "./cuentas";

const HOY = "2026-12-07";

const CUENTA = {
  total: 1160,
  pagado: 0,
  saldo: 1160,
  cancelada: false,
  moneda: "MXN" as const,
  fechaVencimiento: "2026-12-20",
};

describe("estadoDeCuenta", () => {
  it("una cuenta sin vencimiento nunca es vencida", () => {
    expect(estadoDeCuenta({ ...CUENTA, fechaVencimiento: undefined }, "2030-01-01")).toBe(
      "PENDIENTE",
    );
  });

  it("una cancelada sigue cancelada aunque tenga saldo", () => {
    expect(
      estadoDeCuenta({ ...CUENTA, cancelada: true, fechaVencimiento: "2026-01-01" }, HOY),
    ).toBe("CANCELADA");
  });

  it("con vencimiento anterior a hoy y saldo es vencida; el mismo día no", () => {
    expect(estadoDeCuenta({ ...CUENTA, fechaVencimiento: "2026-12-06" }, HOY)).toBe(
      "VENCIDA",
    );
    expect(estadoDeCuenta({ ...CUENTA, fechaVencimiento: HOY }, HOY)).toBe("PENDIENTE");
  });
});

describe("aplicarPago", () => {
  it("rechaza un pago de cero", () => {
    expect(() => aplicarPago(CUENTA, 0)).toThrow("El monto debe ser mayor que cero.");
  });

  it("rechaza un pago mayor al saldo", () => {
    expect(() => aplicarPago(CUENTA, 1160.01)).toThrow("pasa del saldo");
  });

  it("rechaza un pago en una cuenta cancelada", () => {
    expect(() => aplicarPago({ ...CUENTA, cancelada: true }, 100)).toThrow("cancelada");
  });

  it("rechaza un pago en una cuenta pagada", () => {
    expect(() => aplicarPago({ ...CUENTA, pagado: 1160, saldo: 0 }, 100)).toThrow(
      "ya está pagada",
    );
  });

  it("un pago parcial deja estado parcial y el pago del resto la deja pagada", () => {
    const parcial = { ...CUENTA, ...aplicarPago(CUENTA, 400) };
    expect(parcial).toMatchObject({ pagado: 400, saldo: 760 });
    expect(estadoDeCuenta(parcial, HOY)).toBe("PARCIAL");

    const pagada = { ...parcial, ...aplicarPago(parcial, 760) };
    expect(pagada).toMatchObject({ pagado: 1160, saldo: 0 });
    expect(estadoDeCuenta(pagada, HOY)).toBe("PAGADA");
  });
});

describe("revertirPago", () => {
  it("devuelve el saldo y rechaza un monto mayor que lo pagado", () => {
    expect(revertirPago({ total: 1160, pagado: 400 }, 400)).toEqual({
      pagado: 0,
      saldo: 1160,
    });
    expect(() => revertirPago({ total: 1160, pagado: 400 }, 400.01)).toThrow();
    expect(() => revertirPago({ total: 1160, pagado: 400 }, 0)).toThrow();
  });
});

describe("validarEdicion", () => {
  it("rechaza un total menor a lo pagado y una cuenta cancelada", () => {
    expect(() => validarEdicion({ ...CUENTA, pagado: 500 }, 499.99)).toThrow(
      "por debajo de lo ya pagado",
    );
    expect(() => validarEdicion({ ...CUENTA, cancelada: true }, 2000)).toThrow(
      "cancelada",
    );
    expect(validarEdicion({ ...CUENTA, pagado: 500 }, 2000)).toEqual({
      total: 2000,
      saldo: 1500,
    });
  });
});

describe("calcularIva", () => {
  it("en modo monto devuelve el monto y en porcentaje aplica la tasa", () => {
    expect(calcularIva(1000, "MONTO", 37.5)).toBe(37.5);
    expect(calcularIva(1234.56, "PORCENTAJE", 0.16)).toBe(197.53);
    expect(calcularIva(1000, "PORCENTAJE", 0)).toBe(0);
  });
});

describe("folioDisponible", () => {
  const existentes = [
    { id: "cxp-0001", folio: "F-100", proveedorId: "prov-0001" },
    { id: "cxp-0002", folio: "F-200", proveedorId: "prov-0002", cancelada: true },
  ];

  it("no cuenta la propia cuenta", () => {
    expect(folioDisponible("F-100", existentes)).toBe(false);
    expect(folioDisponible(" f-100 ", existentes, { excluirId: "cxp-0001" })).toBe(true);
  });

  it("por tercero solo chocan las del mismo proveedor, y una cancelada libera su folio", () => {
    expect(folioDisponible("F-100", existentes, { terceroId: "prov-0001" })).toBe(false);
    expect(folioDisponible("F-100", existentes, { terceroId: "prov-0009" })).toBe(true);
    expect(folioDisponible("F-200", existentes, { terceroId: "prov-0002" })).toBe(true);
  });
});

describe("vencimientoSugerido", () => {
  it("suma los días de crédito a la emisión", () => {
    expect(vencimientoSugerido("2026-12-07", 30)).toBe("2027-01-06");
  });
});
