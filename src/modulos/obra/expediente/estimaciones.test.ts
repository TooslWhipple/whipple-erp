import { describe, expect, it } from "vitest";

import { crearContratoObra, crearCorte, crearEstimacion } from "../dominio/fixtures";
import {
  conteoEstimaciones,
  contratosEstimables,
  eventosDeEstimacion,
  filasEstimaciones,
  motivoSinCancelar,
  resumenCapturaEstimacion,
  resumenEstimado,
  volumenesDeEstimacion,
} from "./estimaciones";

const contrato = crearContratoObra();
const usuarios = [
  { id: "usr-008", nombre: "Residente" },
  { id: "usr-007", nombre: "Control" },
];
// Cortes validados: 10 m³ de la semana del 2026-01-05 y 15 de la del 2026-01-12.
const cortes = [
  crearCorte({ id: "a" }),
  crearCorte({
    id: "b",
    semana: "2026-01-12",
    volumenes: [{ conceptoId: "c-1", volumen: 15 }],
  }),
];
const HOY = "2026-01-20";

describe("filasEstimaciones", () => {
  const estimaciones = [
    crearEstimacion({ id: "e1", registradaEn: "2026-01-12" }),
    crearEstimacion({
      id: "e2",
      numero: 2,
      estado: "VALIDADA_SUPERVISOR",
      registradaEn: "2026-01-19",
      volumenes: [{ conceptoId: "c-1", volumen: 6 }],
      importeBruto: 6_000,
      amortizacionAnticipo: 1_800,
      fondoGarantia: 300,
      importeNeto: 3_900,
      autorizadaPor: undefined,
      resueltaEn: undefined,
    }),
  ];

  it("desglosa bruto, amortización, fondo y neto, con quién registró y autorizó", () => {
    const filas = filasEstimaciones(estimaciones, [contrato], usuarios);
    expect(filas.map((f) => f.estimacion.id)).toEqual(["e2", "e1"]);
    expect(filas[1]).toMatchObject({
      importeBruto: 4_000,
      amortizacionAnticipo: 1_200,
      fondoGarantia: 200,
      importeNeto: 2_600,
      registro: "Residente",
      autorizo: "Control",
    });
    expect(filas[0]).toMatchObject({ importeNeto: 3_900, autorizo: "—" });
    expect(
      filas.every(
        (f) =>
          f.importeNeto === f.importeBruto - f.amortizacionAnticipo - f.fondoGarantia,
      ),
    ).toBe(true);
  });

  it("cuenta por estado", () => {
    expect(conteoEstimaciones(estimaciones)).toEqual({
      TODAS: 2,
      POR_AUTORIZAR: 1,
      AUTORIZADAS: 1,
      RECHAZADAS: 0,
    });
  });
});

describe("resumenEstimado", () => {
  it("da lo estimado y lo pendiente por estimar de cada contrato", () => {
    const estimaciones = [
      crearEstimacion({ id: "e1" }),
      crearEstimacion({
        id: "e2",
        estado: "RECHAZADA",
        volumenes: [{ conceptoId: "c-1", volumen: 5 }],
        importeBruto: 5_000,
      }),
    ];
    const otro = crearContratoObra({ id: "co-2", folio: "CO-X-02" });
    expect(resumenEstimado([contrato, otro], cortes, estimaciones, HOY)).toEqual([
      // Validado 25 m³; estimado vivo 4 m³: quedan 21 m³ por estimar ($21,000).
      { contrato, estimado: 4_000, autorizado: 4_000, porEstimar: 21_000 },
      { contrato: otro, estimado: 0, autorizado: 0, porEstimar: 0 },
    ]);
  });

  it("lo de una semana que no ha cerrado todavía no se puede estimar", () => {
    // El 2026-01-15 solo cerró la semana del 2026-01-05.
    const [fila] = resumenEstimado([contrato], cortes, [], "2026-01-15");
    expect(fila.porEstimar).toBe(10_000);
  });
});

describe("captura de una estimación", () => {
  it("ofrece lo validado por estimar y desglosa en vivo", () => {
    const resumen = resumenCapturaEstimacion(
      contrato,
      cortes,
      [],
      [{ conceptoId: "c-1", volumen: 10 }],
      HOY,
    );
    expect(resumen.porEstimar).toEqual({ "c-1": 25 });
    expect(resumen.importes).toEqual({
      importeBruto: 10_000,
      amortizacionAnticipo: 3_000,
      fondoGarantia: 500,
      importeNeto: 6_500,
    });
  });

  it("solo son estimables los contratos con volumen por estimar", () => {
    const otro = crearContratoObra({ id: "co-2" });
    expect(contratosEstimables([contrato, otro], cortes, [], HOY)).toEqual([contrato]);
  });
});

describe("detalle de una estimación", () => {
  const estimacion = crearEstimacion();

  it("lista los volúmenes con su importe", () => {
    expect(volumenesDeEstimacion(estimacion, contrato)).toEqual([
      { concepto: contrato.conceptos[0], volumen: 4, importe: 4_000 },
    ]);
  });

  it("el historial dice quién registró y quién autorizó", () => {
    expect(eventosDeEstimacion(estimacion, usuarios).map((e) => e.titulo)).toEqual([
      "Residente registró y firmó",
      "Control autorizó el pago",
    ]);
  });

  it("explica por qué no se puede cancelar la autorización", () => {
    const ligada = crearEstimacion({ cuentaPorPagarId: "cxp-1" });
    expect(motivoSinCancelar(ligada, { pagado: 0, cancelada: false })).toBeUndefined();
    expect(motivoSinCancelar(ligada, { pagado: 100, cancelada: false })).toMatch(/pagos/);
    expect(motivoSinCancelar(estimacion, undefined)).toMatch(/histórico/);
    expect(
      motivoSinCancelar(crearEstimacion({ estado: "RECHAZADA" }), undefined),
    ).toBeDefined();
  });
});
