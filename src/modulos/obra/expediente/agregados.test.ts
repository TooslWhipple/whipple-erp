import { describe, expect, it } from "vitest";

import { crearContratoObra, crearCorte, crearEstimacion } from "../dominio/fixtures";
import {
  conceptosDeContrato,
  datosCurvaS,
  filasContratos,
  kpisExpediente,
  nombreDe,
  tonoDeIndice,
  viewModelValorGanado,
  visibilidadPestana,
} from "./agregados";

// Contrato de 100 m³ a $1,000 del 2026-01-05 al 2026-01-25; al 2026-01-15 el plan pide 50%.
const HOY = "2026-01-15";
const contrato = crearContratoObra({ inicioPlan: "2026-01-05", finPlan: "2026-01-25" });

describe("kpisExpediente", () => {
  it("arma los KPIs del encabezado: presupuesto, avance, SPI y CPI", () => {
    const cortes = [crearCorte({ volumenes: [{ conceptoId: "c-1", volumen: 40 }] })];
    const estimaciones = [crearEstimacion({ importeBruto: 20_000 })];
    const kpis = kpisExpediente([contrato], cortes, estimaciones, HOY);
    expect(kpis).toMatchObject({
      presupuesto: 100_000,
      contratos: 1,
      avancePlaneado: 0.5,
      avanceFisico: 0.4,
      semaforo: "ROJO",
    });
    expect(kpis.spi).toBeCloseTo(0.8);
    expect(kpis.cpi).toBeCloseTo(2);
    expect(kpis.alertas).toBeGreaterThan(0);
  });

  it("sin contratos no hay indicadores ni semáforo", () => {
    expect(kpisExpediente([], [], [], HOY)).toEqual({
      presupuesto: 0,
      contratos: 0,
      avancePlaneado: 0,
      avanceFisico: null,
      spi: null,
      cpi: null,
      semaforo: null,
      alertas: 0,
    });
  });
});

describe("visibilidadPestana", () => {
  const casos = [
    { hayContratos: false, puedeVerFinanzas: false },
    { hayContratos: true, puedeVerFinanzas: false },
    { hayContratos: false, puedeVerFinanzas: true },
    { hayContratos: true, puedeVerFinanzas: true },
  ];

  it("Resumen (y las que siempre se ven) aparecen en cualquier caso", () => {
    expect(casos.every((c) => visibilidadPestana("siempre", c))).toBe(true);
  });

  it("Financiero solo aparece con el permiso de finanzas", () => {
    expect(casos.map((c) => visibilidadPestana("financiero", c))).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });

  it("las pestañas de contratos solo aparecen si hay contratos", () => {
    expect(casos.map((c) => visibilidadPestana("con-contratos", c))).toEqual([
      false,
      true,
      false,
      true,
    ]);
  });
});

describe("apoyos", () => {
  it("tonoDeIndice sigue el semáforo del índice", () => {
    expect(tonoDeIndice(1)).toBe("positivo");
    expect(tonoDeIndice(0.9)).toBe("alerta");
    expect(tonoDeIndice(0.5)).toBe("peligro");
    expect(tonoDeIndice(null)).toBe("neutro");
  });

  it("nombreDe resuelve un id o avisa que no lo encontró", () => {
    const padron = [{ id: "usr-007", nombre: "Control" }];
    expect(nombreDe(padron, "usr-007")).toBe("Control");
    expect(nombreDe(padron, "usr-999")).toBe("No encontrado");
    expect(nombreDe(padron, undefined)).toBe("—");
  });
});

describe("filasContratos", () => {
  const proveedores = [{ id: "prov-0003", nombre: "Terracerías del Norte" }];
  const porIniciar = crearContratoObra({
    id: "co-futuro",
    folio: "CO-X-03",
    inicioPlan: "2026-02-02",
    finPlan: "2026-02-27",
  });
  const terminado = crearContratoObra({
    id: "co-listo",
    folio: "CO-X-01",
    inicioPlan: "2025-12-01",
    finPlan: "2025-12-31",
  });
  const cortes = [
    crearCorte({ id: "k1", volumenes: [{ conceptoId: "c-1", volumen: 30 }] }),
    crearCorte({
      id: "k2",
      contratoObraId: "co-listo",
      semana: "2025-12-01",
      volumenes: [{ conceptoId: "c-1", volumen: 100 }],
    }),
  ];
  const filas = filasContratos(
    [porIniciar, contrato, terminado],
    cortes,
    [],
    proveedores,
    HOY,
  );

  it("da los tres estados: por iniciar, en ejecución y terminado", () => {
    expect(filas.map((f) => [f.contrato.id, f.estado])).toEqual([
      ["co-listo", "TERMINADO"],
      ["co-1", "EN_EJECUCION"],
      ["co-futuro", "POR_INICIAR"],
    ]);
  });

  it("calcula monto, anticipo, contratista y avance", () => {
    const fila = filas.find((f) => f.contrato.id === "co-1");
    expect(fila).toMatchObject({
      contratista: "Terracerías del Norte",
      monto: 100_000,
      anticipo: 30_000,
      avanceFisico: 0.3,
      avancePlaneado: 0.5,
    });
  });

  it("conceptosDeContrato da el importe y lo ejecutado validado", () => {
    expect(conceptosDeContrato(contrato, cortes)).toEqual([
      { concepto: contrato.conceptos[0], importe: 100_000, ejecutado: 30 },
    ]);
  });
});

describe("valor ganado", () => {
  const cortes = [crearCorte({ volumenes: [{ conceptoId: "c-1", volumen: 40 }] })];
  const estimaciones = [crearEstimacion({ importeBruto: 20_000 })];

  it("viewModelValorGanado arma indicadores, curva y una fila por contrato", () => {
    const vm = viewModelValorGanado([contrato], cortes, estimaciones, HOY);
    expect(vm?.indicadores.ev).toBe(40_000);
    expect(vm?.filas).toHaveLength(1);
    expect(vm?.filas[0]).toMatchObject({ semaforoSpi: "ROJO", semaforoCpi: "VERDE" });
    expect(vm?.curva.length).toBeGreaterThan(2);
    expect(viewModelValorGanado([], [], [], HOY)).toBeNull();
  });

  it("datosCurvaS omite EV y AC después de hoy en vez de pasar null", () => {
    const datos = datosCurvaS([
      { fecha: "2026-01-05", pv: 0, ev: 0, ac: 0 },
      { fecha: "2026-01-25", pv: 100_000, ev: null, ac: null },
    ]);
    expect(datos[0]).toEqual({ fecha: "05 ene 2026", pv: 0, ev: 0, ac: 0 });
    expect(datos[1]).toEqual({ fecha: "25 ene 2026", pv: 100_000 });
    expect(datos[1]).not.toHaveProperty("ev");
  });
});
