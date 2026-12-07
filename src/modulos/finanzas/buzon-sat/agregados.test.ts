import { describe, expect, it } from "vitest";

import { semillaFacturasSat } from "../datos/semillas";
import {
  conteoPorEstadoFactura,
  filtrarFacturas,
  kpisBuzon,
  ultimaSincronizacion,
} from "./agregados";

const HOY = "2026-12-07";
const facturas = semillaFacturasSat(HOY);

describe("agregados del buzón", () => {
  it("cuenta las nuevas y suma su importe", () => {
    const kpis = kpisBuzon(facturas, HOY);
    const nuevas = facturas.filter((f) => f.estado === "NUEVA");
    expect(kpis.nuevas).toBe(10);
    expect(kpis.porRegistrar).toBe(
      Math.round(nuevas.reduce((total, f) => total + f.total, 0) * 100) / 100,
    );
  });

  it("la última sincronización es el alta más reciente", () => {
    const ultima = ultimaSincronizacion(facturas);
    expect(facturas.every((f) => f.creadoEn <= (ultima ?? ""))).toBe(true);
    expect(ultimaSincronizacion([])).toBeUndefined();
  });

  it("los conteos por estado cuadran con lo filtrado en cada pestaña", () => {
    for (const tipo of ["RECIBIDA", "EMITIDA"] as const) {
      const conteo = conteoPorEstadoFactura(facturas, tipo);
      expect(conteo.NUEVA + conteo.REGISTRADA + conteo.DESCARTADA).toBe(conteo.TODAS);
      expect(filtrarFacturas(facturas, tipo, "NUEVA")).toHaveLength(conteo.NUEVA);
      const todas = filtrarFacturas(facturas, tipo, "TODAS");
      expect(todas).toHaveLength(conteo.TODAS);
      expect(todas.every((f, i) => i === 0 || todas[i - 1].fecha >= f.fecha)).toBe(true);
    }
  });
});
