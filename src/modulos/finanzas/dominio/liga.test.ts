import { describe, expect, it } from "vitest";

import {
  esLigaPagable,
  estadoDeLiga,
  montoAPagarDeLiga,
  tokenDeLiga,
  urlDeLiga,
  vencimientoDeLiga,
} from "./liga";

const HOY = "2026-12-15";
const LIGA = { vence: "2026-12-20", cancelada: false };

describe("estadoDeLiga", () => {
  it("una liga vigente con saldo está activa y se puede pagar", () => {
    expect(estadoDeLiga(LIGA, HOY, 500)).toBe("ACTIVA");
    expect(esLigaPagable(LIGA, HOY, 500)).toBe(true);
  });

  it("con depósito está pagada, aunque esté cancelada o vencida", () => {
    expect(
      estadoDeLiga(
        { vence: "2026-12-01", cancelada: true, depositoId: "dep-0001" },
        HOY,
        0,
      ),
    ).toBe("PAGADA");
  });

  it("cancelada, vencida y el mismo día de vencimiento", () => {
    expect(estadoDeLiga({ ...LIGA, cancelada: true }, HOY, 500)).toBe("CANCELADA");
    expect(estadoDeLiga({ ...LIGA, vence: "2026-12-14" }, HOY, 500)).toBe("VENCIDA");
    expect(estadoDeLiga({ ...LIGA, vence: HOY }, HOY, 500)).toBe("ACTIVA");
  });

  it("una liga cuya cuenta ya no tiene saldo queda sin saldo y no se paga", () => {
    expect(estadoDeLiga(LIGA, HOY, 0)).toBe("SIN_SALDO");
    expect(estadoDeLiga(LIGA, HOY, 0.004)).toBe("SIN_SALDO");
    expect(esLigaPagable(LIGA, HOY, 0)).toBe(false);
  });
});

describe("montoAPagarDeLiga", () => {
  it("cobra el monto de la liga, o el saldo de la cuenta si ya es menor", () => {
    expect(montoAPagarDeLiga({ monto: 1_000 }, 2_500)).toBe(1_000);
    expect(montoAPagarDeLiga({ monto: 1_000 }, 400)).toBe(400);
    expect(montoAPagarDeLiga({ monto: 1_000 }, 1_000)).toBe(1_000);
  });
});

describe("token, URL y vencimiento", () => {
  it("vence a los 7 días", () => {
    expect(vencimientoDeLiga(HOY)).toBe("2026-12-22");
  });

  it("el token es determinista, de 12 caracteres y cambia con la cuenta", () => {
    const token = tokenDeLiga("cxc-0001", "2026-12-15T10:00:00");
    expect(token).toHaveLength(12);
    expect(tokenDeLiga("cxc-0001", "2026-12-15T10:00:00")).toBe(token);
    expect(tokenDeLiga("cxc-0002", "2026-12-15T10:00:00")).not.toBe(token);
    expect(urlDeLiga({ token })).toBe(`https://pagos.grupodemo.mx/liga/${token}`);
  });
});
