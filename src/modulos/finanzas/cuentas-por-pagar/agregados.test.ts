import { describe, expect, it } from "vitest";

import { SIN_FILTROS } from "../comun/filtros";
import { semillaCuentasPorPagar, semillaPagos } from "../datos/semillas";
import {
  conteoPestanasPorPagar,
  filtrarCuentasPorPagar,
  pagosDeCuenta,
} from "./agregados";

const HOY = "2026-12-07";
const cuentas = semillaCuentasPorPagar(HOY);

describe("filtrarCuentasPorPagar", () => {
  it("filtra por clasificación y los conteos cuadran con lo filtrado", () => {
    const filtros = { ...SIN_FILTROS, clasificacion: "MANO_DE_OBRA" as const };
    const filtradas = filtrarCuentasPorPagar(cuentas, filtros, HOY);
    expect(filtradas.length).toBeGreaterThan(0);
    expect(
      filtradas.every((c) => c.clasificacion === "MANO_DE_OBRA" && !c.cancelada),
    ).toBe(true);
    const conteo = conteoPestanasPorPagar(cuentas, filtros, HOY);
    expect(conteo.TODAS).toBe(filtradas.length);
    expect(conteo.PENDIENTE + conteo.PARCIAL + conteo.VENCIDA + conteo.PAGADA).toBe(
      conteo.TODAS,
    );
  });

  it("filtra por proveedor", () => {
    const proveedorId = cuentas[0].proveedorId;
    const filtradas = filtrarCuentasPorPagar(
      cuentas,
      { ...SIN_FILTROS, terceroId: proveedorId },
      HOY,
    );
    expect(filtradas.every((c) => c.proveedorId === proveedorId)).toBe(true);
  });
});

describe("pagosDeCuenta", () => {
  it("devuelve solo los pagos de la cuenta, del más antiguo al más reciente", () => {
    const pagos = semillaPagos(HOY);
    const conDosAbonos = cuentas.find(
      (c) => pagos.filter((p) => p.tipo === "PAGO" && p.cuentaId === c.id).length === 2,
    );
    if (!conDosAbonos) throw new Error("La semilla no trae pagadas con dos abonos.");
    const propios = pagosDeCuenta(conDosAbonos, pagos);
    expect(propios).toHaveLength(2);
    expect(propios[0].fecha <= propios[1].fecha).toBe(true);
  });
});
