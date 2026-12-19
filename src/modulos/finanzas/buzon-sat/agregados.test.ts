import { describe, expect, it } from "vitest";

import { semillaFacturasSat } from "../datos/semillas";
import {
  avisoDeRegistro,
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

describe("avisoDeRegistro", () => {
  it("con póliza dice el folio y manda a Pólizas por confirmar", () => {
    const aviso = avisoDeRegistro(
      true,
      { folio: "R-2026-0007" },
      { tipo: "SUGERIDA", folio: "D-2026-0042" },
    );
    expect(aviso).toContain("cuenta por pagar R-2026-0007");
    expect(aviso).toContain("Póliza sugerida D-2026-0042");
    expect(aviso).toContain("Pólizas por confirmar");
  });

  it("sin póliza no la menciona", () => {
    const aviso = avisoDeRegistro(
      false,
      { folio: "A-2026-0001" },
      { tipo: "SIN_POLIZA" },
    );
    expect(aviso).toBe("Factura registrada como cuenta por cobrar A-2026-0001.");
    expect(aviso).not.toContain("Póliza");
  });

  it("con error al sugerir dice que la factura quedó registrada y la póliza no", () => {
    const aviso = avisoDeRegistro(
      true,
      { folio: "R-2026-0007" },
      { tipo: "ERROR", motivo: "Falta una cuenta de sistema." },
    );
    expect(aviso).toContain("Factura registrada");
    expect(aviso).toContain("La póliza no se pudo sugerir");
  });
});
