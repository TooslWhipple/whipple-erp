import { describe, expect, it } from "vitest";

import type { Autorizacion } from "@/nucleo/autorizaciones";

import { crearContrato, crearLocal } from "../../dominio/fixtures";
import {
  contratoDesbloqueado,
  evaluarCandados,
  evaluarCandadosRenovacion,
} from "./candados";
import { crearCotizacion, crearExcepcion } from "./fixtures";
import type { Candado, CotizacionRenta, IdCandado } from "./tipos";

const HOY = "2026-12-03";
const AHORA = "2026-12-03T10:00:00-06:00";
/** Local en cotización con mínimo de $9,000. */
const LOCAL = crearLocal({ estatus: "EN_COTIZACION" });

function evaluar(
  cotizacion: CotizacionRenta,
  autorizaciones: readonly Autorizacion[] = [],
  extra: Partial<Parameters<typeof evaluarCandados>[0]> = {},
): Candado[] {
  return evaluarCandados({
    cotizacion,
    local: LOCAL,
    contratosDelLocal: [],
    autorizaciones,
    tipoPersona: "FISICA",
    hoy: HOY,
    ahora: AHORA,
    ...extra,
  });
}

function estado(candados: readonly Candado[], id: IdCandado) {
  return candados.find((c) => c.id === id)?.estado;
}

describe("candado de precio", () => {
  it("una renta igual al mínimo cumple", () => {
    expect(
      estado(evaluar(crearCotizacion({ rentaMensual: 9_000 })), "PRECIO_MINIMO"),
    ).toBe("CUMPLE");
  });

  it("una renta bajo el mínimo falla", () => {
    const candados = evaluar(crearCotizacion({ rentaMensual: 8_500 }));
    expect(estado(candados, "PRECIO_MINIMO")).toBe("FALLA");
    expect(contratoDesbloqueado(candados)).toBe(false);
  });

  it("con alguna excepción AUTORIZADA de importe igual o menor sale EXCEPCION aunque haya otra posterior pendiente", () => {
    const autorizada = crearExcepcion({
      id: "aut-1",
      estado: "AUTORIZADA",
      importe: 8_500,
    });
    const pendiente = crearExcepcion({
      id: "aut-2",
      estado: "PENDIENTE",
      importe: 8_000,
    });
    const candados = evaluar(crearCotizacion({ rentaMensual: 8_500 }), [
      autorizada,
      pendiente,
    ]);
    expect(estado(candados, "PRECIO_MINIMO")).toBe("EXCEPCION");
  });

  it("si la renta baja por debajo de lo autorizado vuelve a fallar", () => {
    const autorizada = crearExcepcion({ estado: "AUTORIZADA", importe: 8_500 });
    expect(
      estado(
        evaluar(crearCotizacion({ rentaMensual: 8_400 }), [autorizada]),
        "PRECIO_MINIMO",
      ),
    ).toBe("FALLA");
  });

  it("si la renta sube sigue cubierta", () => {
    const autorizada = crearExcepcion({ estado: "AUTORIZADA", importe: 8_500 });
    expect(
      estado(
        evaluar(crearCotizacion({ rentaMensual: 8_800 }), [autorizada]),
        "PRECIO_MINIMO",
      ),
    ).toBe("EXCEPCION");
  });

  it("una excepción rechazada o de otra cotización no cubre", () => {
    const rechazada = crearExcepcion({ estado: "RECHAZADA", importe: 8_500 });
    const ajena = crearExcepcion({
      estado: "AUTORIZADA",
      importe: 8_500,
      origen: { id: "cre-2", ruta: "/x", etiqueta: "CRE-2026-0002" },
    });
    expect(
      estado(
        evaluar(crearCotizacion({ rentaMensual: 8_500 }), [rechazada, ajena]),
        "PRECIO_MINIMO",
      ),
    ).toBe("FALLA");
  });

  it("una renovación bajo el mínimo falla y con excepción del contrato sale EXCEPCION", () => {
    const renovacion = crearContrato({
      id: "ctr-2",
      rentaMensual: 8_500,
      estado: "BORRADOR",
    });
    expect(evaluarCandadosRenovacion(renovacion, LOCAL, [])[0].estado).toBe("FALLA");
    const deLaCotizacion = crearExcepcion({ estado: "AUTORIZADA", importe: 8_500 });
    expect(evaluarCandadosRenovacion(renovacion, LOCAL, [deLaCotizacion])[0].estado).toBe(
      "FALLA",
    );
    const delContrato = crearExcepcion({
      estado: "AUTORIZADA",
      importe: 8_500,
      origen: {
        id: "ctr-2",
        ruta: "/inmuebles/contratos/CTR-2026-0002",
        etiqueta: "CTR",
      },
    });
    expect(evaluarCandadosRenovacion(renovacion, LOCAL, [delContrato])[0].estado).toBe(
      "EXCEPCION",
    );
  });
});

describe("los demás candados", () => {
  it("una cotización en borrador o vencida no es oficial", () => {
    expect(
      estado(evaluar(crearCotizacion({ estado: "BORRADOR" })), "COTIZACION_OFICIAL"),
    ).toBe("FALLA");
    expect(
      estado(
        evaluar(crearCotizacion({ vigenteHasta: "2026-12-02" })),
        "COTIZACION_OFICIAL",
      ),
    ).toBe("FALLA");
    expect(estado(evaluar(crearCotizacion()), "COTIZACION_OFICIAL")).toBe("CUMPLE");
  });

  it("el local apartado por la propia cotización cumple; con el apartado vencido o con otro contrato en firma, falla", () => {
    expect(estado(evaluar(crearCotizacion()), "DISPONIBILIDAD")).toBe("CUMPLE");
    expect(
      estado(
        evaluar(crearCotizacion(), [], { ahora: "2026-12-04T09:00:00-06:00" }),
        "DISPONIBILIDAD",
      ),
    ).toBe("FALLA");
    const enFirma = crearContrato({ id: "ctr-9", estado: "EN_FIRMA" });
    expect(
      estado(
        evaluar(crearCotizacion(), [], { contratosDelLocal: [enFirma] }),
        "DISPONIBILIDAD",
      ),
    ).toBe("FALLA");
  });

  it("el expediente pide los documentos de su tipo de persona", () => {
    const fisica = crearCotizacion({
      expediente: [
        { tipo: "IDENTIFICACION", entregadoEl: HOY },
        { tipo: "CONSTANCIA_FISCAL", entregadoEl: HOY },
        { tipo: "COMPROBANTE_DOMICILIO", entregadoEl: HOY },
      ],
    });
    expect(estado(evaluar(fisica), "EXPEDIENTE")).toBe("CUMPLE");
    expect(estado(evaluar(fisica, [], { tipoPersona: "MORAL" }), "EXPEDIENTE")).toBe(
      "FALLA",
    );
  });

  it("el aval se exige desde 24 meses de plazo", () => {
    expect(estado(evaluar(crearCotizacion({ plazoMeses: 23 })), "AVAL")).toBe("CUMPLE");
    expect(estado(evaluar(crearCotizacion({ plazoMeses: 24 })), "AVAL")).toBe("FALLA");
    expect(
      estado(evaluar(crearCotizacion({ plazoMeses: 24, aval: "Fianza 123" })), "AVAL"),
    ).toBe("CUMPLE");
  });
});
