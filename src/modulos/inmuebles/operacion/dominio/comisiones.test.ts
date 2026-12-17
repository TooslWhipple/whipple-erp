import { describe, expect, it } from "vitest";

import {
  ESQUEMA_INICIAL_DE_COMISIONES,
  calcularComisiones,
  comisionesDeFirma,
  esquemaDe,
  mesesCobrados,
  totalesDeComisiones,
  type ContratoQueComisiona,
} from "./comisiones";
import type { EsquemaDeComisiones } from "./tipos";

const CONTRATO = { id: "ctr-0001", rentaMensual: 18_000 };
const CIERRE = { vendedorId: "usr-010", requirioExcepcion: false, mesesCobrados: 12 };

describe("mesesCobrados", () => {
  it("son los del primer año menos la gracia, nunca negativos", () => {
    expect(mesesCobrados(36, 0)).toBe(12);
    expect(mesesCobrados(36, 2)).toBe(10);
    expect(mesesCobrados(6, 1)).toBe(5);
    expect(mesesCobrados(1, 3)).toBe(0);
  });
});

describe("calcularComisiones", () => {
  it("base 18,000 × 12 al 4% para el asesor, más bono y mando medio", () => {
    const comisiones = calcularComisiones(
      CONTRATO,
      ESQUEMA_INICIAL_DE_COMISIONES,
      CIERRE,
    );
    expect(comisiones).toEqual([
      {
        contratoId: "ctr-0001",
        usuarioId: "usr-010",
        concepto: "ASESOR",
        base: 216_000,
        porcentaje: 4,
        monto: 8_640,
      },
      {
        contratoId: "ctr-0001",
        usuarioId: "usr-010",
        concepto: "BONO_SIN_EXCEPCION",
        base: 216_000,
        porcentaje: 1,
        monto: 2_160,
      },
      {
        contratoId: "ctr-0001",
        usuarioId: "usr-009",
        concepto: "MANDO_MEDIO",
        base: 216_000,
        porcentaje: 1,
        monto: 2_160,
      },
    ]);
  });

  it("sin bono si la cotización requirió una excepción autorizada", () => {
    const conceptos = calcularComisiones(CONTRATO, ESQUEMA_INICIAL_DE_COMISIONES, {
      ...CIERRE,
      requirioExcepcion: true,
    }).map((c) => c.concepto);
    expect(conceptos).toEqual(["ASESOR", "MANDO_MEDIO"]);
  });

  it("el mando medio no se paga a sí mismo cuando es el vendedor", () => {
    const comisiones = calcularComisiones(CONTRATO, ESQUEMA_INICIAL_DE_COMISIONES, {
      ...CIERRE,
      vendedorId: "usr-009",
    });
    expect(comisiones.map((c) => c.concepto)).toEqual(["ASESOR", "BONO_SIN_EXCEPCION"]);
  });

  it("dos meses de gracia bajan la base y un concepto en cero no se genera", () => {
    const comisiones = calcularComisiones(
      CONTRATO,
      { ...ESQUEMA_INICIAL_DE_COMISIONES, mandoMedioPct: 0 },
      { ...CIERRE, mesesCobrados: mesesCobrados(36, 2) },
    );
    expect(comisiones.map((c) => [c.concepto, c.base, c.monto])).toEqual([
      ["ASESOR", 180_000, 7_200],
      ["BONO_SIN_EXCEPCION", 180_000, 1_800],
    ]);
  });
});

describe("totalesDeComisiones", () => {
  it("suma generado, pagado y pendiente", () => {
    expect(
      totalesDeComisiones([
        { monto: 8_640.5 },
        { monto: 2_160.25, pagadaEl: "2026-12-01" },
        { monto: 100 },
      ]),
    ).toEqual({ generado: 10_900.75, pagado: 2_160.25, pendiente: 8_740.5 });
  });
});

describe("esquemaDe", () => {
  const fila: EsquemaDeComisiones = {
    id: "esq-0001",
    sucursalId: "suc-001",
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    asesorPct: 5,
    bonoSinExcepcionPct: 0,
    mandoMedioPct: 2,
    mandosMedios: [],
  };

  it("es la fila de la sucursal, o el inicial si aún no tiene ni hay sucursal", () => {
    expect(esquemaDe([fila], "suc-001")).toBe(fila);
    expect(esquemaDe([fila], "suc-002")).toBe(ESQUEMA_INICIAL_DE_COMISIONES);
    expect(esquemaDe([fila], null)).toBe(ESQUEMA_INICIAL_DE_COMISIONES);
  });
});

describe("comisionesDeFirma", () => {
  const firmado: ContratoQueComisiona = {
    id: "ctr-0001",
    rentaMensual: 18_000,
    inicio: "2026-01-01",
    fin: "2028-12-31",
    mesesGracia: 2,
    cotizacionId: "cot-0001",
  };
  const cotizacion = { id: "cot-0001", vendedorId: "usr-010" };
  const esVendedor = (usuarioId: string) => usuarioId === "usr-010";

  it("calcula con los meses cobrados del primer año y sin excepción da bono", () => {
    expect(
      comisionesDeFirma(
        firmado,
        cotizacion,
        esVendedor,
        [],
        ESQUEMA_INICIAL_DE_COMISIONES,
      ),
    ).toEqual(
      calcularComisiones(firmado, ESQUEMA_INICIAL_DE_COMISIONES, {
        vendedorId: "usr-010",
        requirioExcepcion: false,
        mesesCobrados: 10,
      }),
    );
  });

  it("no comisiona sin su cotización, con vendedor ajeno al equipo ni en una renovación", () => {
    const sin = (contrato: ContratoQueComisiona, cot: typeof cotizacion | undefined) =>
      comisionesDeFirma(contrato, cot, esVendedor, [], ESQUEMA_INICIAL_DE_COMISIONES);
    expect(sin(firmado, undefined)).toEqual([]);
    expect(sin(firmado, { ...cotizacion, id: "cot-0002" })).toEqual([]);
    expect(sin(firmado, { ...cotizacion, vendedorId: "usr-001" })).toEqual([]);
    expect(sin({ ...firmado, contratoAnteriorId: "ctr-0000" }, cotizacion)).toEqual([]);
  });
});
