import { describe, expect, it } from "vitest";

import {
  acumuladoEstimado,
  anticipoPendiente,
  calcularImportes,
  erroresEstimacion,
  estimacionSinErrores,
  firmarEstimacion,
  folioCuentaDeEstimacion,
  periodoSiguiente,
  resolverEstimacion,
  volumenPorEstimar,
} from "./estimaciones";
import { crearContratoObra, crearCorte, crearEstimacion } from "./fixtures";
import { costoRealContrato, indicadoresObra } from "./obra";

// Contrato de 100 m³ a 1,000 = 100,000; anticipo 30% (30,000) y fondo 5%.
const contrato = crearContratoObra();
// El corte validado trae 10 m³ de la semana del 2026-01-05, que cerró el 2026-01-11.
const cortes = [crearCorte()];
// Fecha de las capturas: la semana del corte ya cerró.
const HOY = "2026-01-20";

/** Estimación viva de 4 m³ (por omisión, autorizada). */
const estimacion = crearEstimacion;

describe("calcularImportes", () => {
  it("bruto = volumen × PU; resta anticipo 30% y fondo 5%", () => {
    expect(calcularImportes(contrato, [{ conceptoId: "c-1", volumen: 10 }], [])).toEqual({
      importeBruto: 10_000,
      amortizacionAnticipo: 3_000,
      fondoGarantia: 500,
      importeNeto: 6_500,
    });
  });

  it("la amortización no excede el anticipo pendiente", () => {
    const previa = estimacion({ amortizacionAnticipo: 29_000 });
    expect(anticipoPendiente(contrato, [previa])).toBe(1_000);
    const i = calcularImportes(contrato, [{ conceptoId: "c-1", volumen: 10 }], [previa]);
    expect(i.amortizacionAnticipo).toBe(1_000);
    expect(i.importeNeto).toBe(8_500);
  });

  it("el neto es bruto menos amortización menos fondo de garantía", () => {
    const previa = estimacion({ amortizacionAnticipo: 28_500 });
    const i = calcularImportes(contrato, [{ conceptoId: "c-1", volumen: 7.5 }], [previa]);
    expect(i.importeBruto).toBe(7_500);
    expect(i.amortizacionAnticipo).toBe(1_500);
    expect(i.fondoGarantia).toBe(375);
    expect(i.importeNeto).toBe(i.importeBruto - i.amortizacionAnticipo - i.fondoGarantia);
  });

  it("una estimación rechazada no consume anticipo", () => {
    const previa = estimacion({ estado: "RECHAZADA", amortizacionAnticipo: 29_000 });
    expect(anticipoPendiente(contrato, [previa])).toBe(30_000);
  });

  it("un contrato sin anticipo no amortiza", () => {
    const sin = crearContratoObra({ anticipoPct: 0 });
    expect(
      calcularImportes(sin, [{ conceptoId: "c-1", volumen: 10 }], [])
        .amortizacionAnticipo,
    ).toBe(0);
  });
});

describe("erroresEstimacion", () => {
  const entrada = (volumen: number) => ({
    contratoObraId: contrato.id,
    volumenes: [{ conceptoId: "c-1", volumen }],
  });

  it("no se puede estimar más volumen que el validado en cortes", () => {
    const e = erroresEstimacion(contrato, cortes, [], entrada(10.5), HOY);
    expect(e.volumenes["c-1"]).toMatch(/Excede lo validado/);
    expect(estimacionSinErrores(e)).toBe(false);
  });

  it("descuenta lo ya estimado y acepta el resto exacto", () => {
    const previas = [estimacion({ estado: "VALIDADA_SUPERVISOR" })];
    expect(volumenPorEstimar(contrato, cortes, previas, HOY)["c-1"]).toBe(6);
    expect(
      erroresEstimacion(contrato, cortes, previas, entrada(7), HOY).volumenes["c-1"],
    ).toBeDefined();
    expect(
      estimacionSinErrores(erroresEstimacion(contrato, cortes, previas, entrada(6), HOY)),
    ).toBe(true);
  });

  it("el volumen de un corte validado de la semana en curso no cuenta como estimable", () => {
    // El 2026-01-08 la semana del 2026-01-05 sigue en curso.
    expect(volumenPorEstimar(contrato, cortes, [], "2026-01-08")["c-1"]).toBe(0);
    expect(
      erroresEstimacion(contrato, cortes, [], entrada(1), "2026-01-08").volumenes["c-1"],
    ).toBeDefined();
    // El domingo de cierre ya cuenta.
    expect(volumenPorEstimar(contrato, cortes, [], "2026-01-11")["c-1"]).toBe(10);
  });

  it("un corte sin validar no cuenta, y una estimación rechazada libera el volumen", () => {
    const firmado = [crearCorte({ estado: "FIRMADO_SUPERVISOR" })];
    expect(
      erroresEstimacion(contrato, firmado, [], entrada(1), HOY).volumenes["c-1"],
    ).toBeDefined();
    const rechazada = [estimacion({ estado: "RECHAZADA" })];
    expect(acumuladoEstimado(contrato.id, rechazada)["c-1"]).toBeUndefined();
    expect(
      estimacionSinErrores(
        erroresEstimacion(contrato, cortes, rechazada, entrada(10), HOY),
      ),
    ).toBe(true);
  });

  it("exige al menos un volumen y rechaza negativos", () => {
    expect(
      erroresEstimacion(contrato, cortes, [], entrada(0), HOY).general,
    ).toBeDefined();
    expect(
      erroresEstimacion(contrato, cortes, [], entrada(-1), HOY).volumenes["c-1"],
    ).toBeDefined();
  });
});

describe("firmar y resolver", () => {
  const datos = firmarEstimacion(
    contrato,
    {
      contratoObraId: contrato.id,
      volumenes: [{ conceptoId: "c-1", volumen: 10 }],
      nota: " Estimación de zapatas ",
    },
    [],
    "usr-008",
    "2026-01-20",
  );
  const firmada = crearEstimacion({
    ...datos,
    id: "est-0002",
    autorizadaPor: undefined,
    resueltaEn: undefined,
  });

  it("nace validada por el residente, sin id, con número, desglose y nota", () => {
    expect(datos).not.toHaveProperty("id");
    expect(datos).toMatchObject({
      numero: 1,
      estado: "VALIDADA_SUPERVISOR",
      registradaPor: "usr-008",
      validadaPor: "usr-008",
      importeBruto: 10_000,
      importeNeto: 6_500,
      periodo: { desde: "2026-01-01", hasta: "2026-01-20" },
      nota: "Estimación de zapatas",
    });
  });

  it("el periodo siguiente arranca el día después de la última estimación", () => {
    expect(periodoSiguiente(contrato, [firmada], "2026-01-30").desde).toBe("2026-01-21");
  });

  it("rechazar exige motivo y las resueltas no cambian", () => {
    expect(resolverEstimacion(firmada, "RECHAZADA", "usr-007", "2026-01-21")).toBe(
      firmada,
    );
    const rechazada = resolverEstimacion(
      firmada,
      "RECHAZADA",
      "usr-007",
      "2026-01-21",
      " Falta soporte ",
    );
    expect(rechazada).toMatchObject({ estado: "RECHAZADA", comentario: "Falta soporte" });
    expect(resolverEstimacion(rechazada, "AUTORIZADA_PMO", "usr-007", "2026-01-22")).toBe(
      rechazada,
    );
  });

  it("el costo real (AC) usa el importe bruto de la estimación autorizada, no el neto", () => {
    const autorizada = resolverEstimacion(
      firmada,
      "AUTORIZADA_PMO",
      "usr-007",
      "2026-01-21",
    );
    expect(autorizada.importeNeto).not.toBe(autorizada.importeBruto);
    expect(costoRealContrato(contrato, [autorizada], "2026-01-31")).toBe(10_000);
    expect(costoRealContrato(contrato, [autorizada], "2026-01-20")).toBe(0);
    const i = indicadoresObra([contrato], cortes, [autorizada], "2026-01-31");
    expect(i?.ac).toBe(10_000);
  });

  it("el folio de la cuenta de una estimación es EST-<folio del contrato>-NN", () => {
    expect(folioCuentaDeEstimacion(contrato, { numero: 3 })).toBe(
      "EST-CO-PRY-MTY-2026-0001-01-03",
    );
  });
});
