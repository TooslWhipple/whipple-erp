import { describe, expect, it } from "vitest";

import type { FacturaSat } from "@/modulos/finanzas";
import { sumarDias } from "@/nucleo/fechas";

import {
  DIAS_SIN_REGISTRAR,
  MAXIMO_DE_PROVEEDORES,
  anomaliasDeCfdi,
  etiquetaDeIva,
  principalesProveedores,
  recibidasSinRegistrar,
  resumenFiscalDelMes,
  uuidsRepetidos,
} from "./fiscal";
import { HOY, RFC_EMPRESA, cfdiDistinto, unCfdi } from "./fixtures";

const CON_ALTA = () => true;
const EMITIDA = {
  tipo: "EMITIDA",
  rfcEmisor: RFC_EMPRESA,
  nombreEmisor: "Grupo Demo",
  rfcReceptor: "CLI100101AB1",
  nombreReceptor: "Cliente Uno",
} as const;

/** Con `sinEmpresa` no se sabe de quién es el buzón. */
function anomalias(
  facturas: readonly FacturaSat[],
  {
    sinEmpresa = false,
    conAlta = CON_ALTA,
  }: { sinEmpresa?: boolean; conAlta?: () => boolean } = {},
) {
  return anomaliasDeCfdi(facturas, sinEmpresa ? undefined : RFC_EMPRESA, conAlta, HOY);
}

const reglas = (facturas: readonly FacturaSat[]) =>
  anomalias(facturas).map((a) => a.regla);

describe("anomaliasDeCfdi", () => {
  it("un CFDI que cuadra no tiene anomalías, recibido o emitido", () => {
    expect(reglas([unCfdi(), cfdiDistinto(2, EMITIDA)])).toEqual([]);
  });

  it("el total que no cuadra es ALTA, con la tolerancia de medio peso", () => {
    expect(anomalias([unCfdi({ total: 1200 })])).toMatchObject([
      {
        facturaId: "fsat-0001",
        folio: "R-0001",
        regla: "TOTAL_NO_CUADRA",
        severidad: "ALTA",
      },
    ]);
    expect(reglas([unCfdi({ total: 1160.5 })])).toEqual([]);
    expect(reglas([unCfdi({ total: 1160.51 })])).toEqual(["TOTAL_NO_CUADRA"]);
  });

  it("el IVA distinto de la tasa es MEDIA y en cero no se juzga", () => {
    expect(anomalias([unCfdi({ iva: 150, total: 1150 })])).toMatchObject([
      { regla: "IVA_DISTINTO", severidad: "MEDIA" },
    ]);
    expect(reglas([unCfdi({ iva: 0, total: 1000 })])).toEqual([]);
  });

  it("dos CFDI con el mismo UUID salen los dos, sin importar mayúsculas", () => {
    const pareja = [
      cfdiDistinto(1, { uuid: "abc" }),
      cfdiDistinto(2, { uuid: "ABC" }),
      cfdiDistinto(3),
    ];
    expect(anomalias(pareja).map((a) => [a.facturaId, a.regla])).toEqual([
      ["fsat-1", "UUID_REPETIDO"],
      ["fsat-2", "UUID_REPETIDO"],
    ]);
    expect(uuidsRepetidos(pareja)).toEqual(["ABC"]);
  });

  it("un CFDI que no es de la empresa es ALTA, y sin empresa no se juzga", () => {
    const ajeno = [unCfdi({ rfcReceptor: "OTR100101AB1" })];
    expect(anomalias(ajeno)).toMatchObject([
      { regla: "NO_ES_LA_EMPRESA", severidad: "ALTA" },
    ]);
    expect(anomalias(ajeno, { sinEmpresa: true })).toEqual([]);
    expect(reglas([unCfdi({ ...EMITIDA, rfcEmisor: "OTR100101AB1" })])).toEqual([
      "NO_ES_LA_EMPRESA",
    ]);
    expect(reglas([unCfdi({ rfcReceptor: "gde-200101-ab1" })])).toEqual([]);
  });

  it("un RFC mal formado es ALTA", () => {
    expect(anomalias([unCfdi({ rfcEmisor: "ABC" })])).toMatchObject([
      { regla: "RFC_INVALIDO", severidad: "ALTA" },
    ]);
  });

  it("solo una recibida se juzga por el alta de su emisor", () => {
    const sinAlta = { conAlta: () => false };
    expect(anomalias([unCfdi()], sinAlta)).toMatchObject([
      { regla: "EMISOR_SIN_ALTA", severidad: "MEDIA" },
    ]);
    expect(anomalias([unCfdi(EMITIDA)], sinAlta)).toEqual([]);
  });

  it("una recibida nueva de hace 16 días es BAJA y una de hace 15 no", () => {
    const nueva = (dias: number) =>
      unCfdi({ estado: "NUEVA", fecha: sumarDias(HOY, -dias) });
    expect(anomalias([nueva(DIAS_SIN_REGISTRAR + 1)])).toMatchObject([
      { regla: "SIN_REGISTRAR", severidad: "BAJA" },
    ]);
    expect(reglas([nueva(DIAS_SIN_REGISTRAR)])).toEqual([]);
  });

  it("una descartada no se juzga ni hace repetido a otro UUID", () => {
    expect(
      reglas([unCfdi({ total: 5, estado: "DESCARTADA" }), unCfdi({ id: "fsat-0002" })]),
    ).toEqual([]);
  });

  it("ordena de ALTA a BAJA y, dentro, de la más antigua a la más reciente", () => {
    const nueva = { estado: "NUEVA" } as const;
    expect(
      anomalias([
        cfdiDistinto(1, { ...nueva, fecha: "2026-11-10" }),
        cfdiDistinto(2, { ...nueva, fecha: "2026-10-10" }),
        cfdiDistinto(3, { iva: 150, total: 1150 }),
        cfdiDistinto(4, { total: 1 }),
      ]).map((a) => [a.severidad, a.facturaId]),
    ).toEqual([
      ["ALTA", "fsat-4"],
      ["MEDIA", "fsat-3"],
      ["BAJA", "fsat-2"],
      ["BAJA", "fsat-1"],
    ]);
  });
});

describe("recibidasSinRegistrar", () => {
  it("trae solo las recibidas nuevas, primero la más antigua", () => {
    expect(
      recibidasSinRegistrar([
        cfdiDistinto(1, { estado: "NUEVA", fecha: "2026-12-05" }),
        cfdiDistinto(2, { estado: "NUEVA", fecha: "2026-12-01" }),
        cfdiDistinto(3),
        cfdiDistinto(4, { ...EMITIDA, estado: "NUEVA" }),
      ]).map((f) => f.id),
    ).toEqual(["fsat-2", "fsat-1"]);
  });
});

describe("resumenFiscalDelMes", () => {
  const acreditable = { subtotal: 625, iva: 100, total: 725 };

  it("el IVA por pagar es el trasladado menos el acreditable de lo registrado", () => {
    expect(
      resumenFiscalDelMes(
        [
          cfdiDistinto(1, EMITIDA),
          cfdiDistinto(2, acreditable),
          cfdiDistinto(3, { estado: "NUEVA" }),
          cfdiDistinto(4, { moneda: "USD" }),
          cfdiDistinto(5, { ...EMITIDA, estado: "DESCARTADA" }),
          cfdiDistinto(6, { ...EMITIDA, fecha: "2026-11-30" }),
        ],
        HOY,
      ),
    ).toEqual({
      cfdi: 4,
      enDolares: 1,
      emitido: 1160,
      recibido: 1885,
      ivaTrasladado: 160,
      ivaAcreditable: 100,
      ivaPorPagar: 60,
    });
  });

  it("con más acreditable que trasladado sale a favor", () => {
    const { ivaPorPagar } = resumenFiscalDelMes([cfdiDistinto(1, acreditable)], HOY);
    expect(ivaPorPagar).toBe(-100);
    expect(etiquetaDeIva(ivaPorPagar)).toBe("IVA estimado a favor");
    expect(etiquetaDeIva(60)).toBe("IVA estimado por pagar");
  });
});

describe("principalesProveedores", () => {
  it("suma por RFC y no cuenta dólares, descartadas, emitidas ni otro mes", () => {
    expect(
      principalesProveedores(
        [
          cfdiDistinto(1),
          cfdiDistinto(2, { rfcEmisor: "pro-100101-ab1" }),
          cfdiDistinto(3, { moneda: "USD" }),
          cfdiDistinto(4, { estado: "DESCARTADA" }),
          cfdiDistinto(5, { fecha: "2026-11-30" }),
          cfdiDistinto(6, EMITIDA),
        ],
        HOY,
      ),
    ).toEqual([{ rfc: "PRO100101AB1", nombre: "Proveedor Uno", total: 2320, cfdi: 2 }]);
  });

  it("con seis emisores salen cinco, de mayor a menor", () => {
    const totales = [100, 600, 300, 500, 200, 400];
    const principales = principalesProveedores(
      totales.map((total, i) => cfdiDistinto(i, { rfcEmisor: `PR${i}`, total })),
      HOY,
    );
    expect(principales).toHaveLength(MAXIMO_DE_PROVEEDORES);
    expect(principales.map((p) => p.total)).toEqual([600, 500, 400, 300, 200]);
  });
});
