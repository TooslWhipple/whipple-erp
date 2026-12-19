import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";

import { CUENTAS_DE_SISTEMA, type CuentaDeSistema } from "./cuentas";
import { estaCuadrada } from "./polizas";
import {
  cuentasDeCfdiSinPoliza,
  esSugerida,
  fechaDeSugerencia,
  motivoParaNoConfirmar,
  polizaSugerida,
  ultimaSiembra,
} from "./sugeridas";
import type { CuentaContable, Poliza } from "./tipos";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-15T10:00:00-06:00";

/** Catálogo mínimo: una agrupadora y las cuentas de sistema, con id = su clave. */
const CUENTAS: CuentaContable[] = [
  {
    id: "grupo",
    codigo: "1",
    nombre: "Grupo",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
  ...(Object.keys(CUENTAS_DE_SISTEMA) as CuentaDeSistema[]).map(
    (clave): CuentaContable => ({
      id: clave,
      codigo: CUENTAS_DE_SISTEMA[clave],
      nombre: clave,
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      rubro: "ACTIVO_CIRCULANTE",
      padreId: "grupo",
      activa: true,
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
    }),
  ),
];

const BASE_CUENTA = {
  sucursalId: "suc-001",
  descripcion: "CFDI",
  fechaEmision: "2026-12-03",
  subtotal: 1000,
  iva: 160,
  total: 1160,
  pagado: 0,
  saldo: 1160,
  moneda: "MXN" as const,
  cancelada: false,
  origen: "BUZON_SAT" as const,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function porPagar(id: string, cambios: Partial<CuentaPorPagar> = {}): CuentaPorPagar {
  return { ...BASE_CUENTA, id, folio: id, proveedorId: "prov-1", ...cambios };
}

function porCobrar(id: string, cambios: Partial<CuentaPorCobrar> = {}): CuentaPorCobrar {
  return { ...BASE_CUENTA, id, folio: id, clienteId: "cli-1", ...cambios };
}

function poliza(cambios: Partial<Poliza>): Poliza {
  return {
    id: "pol-x",
    sucursalId: "suc-001",
    folio: "D-2026-0001",
    tipo: "DIARIO",
    fecha: "2026-11-30",
    concepto: "Póliza",
    estado: "APLICADA",
    origen: "SEMILLA",
    movimientos: [],
    creadoEn: "2026-11-30T10:00:00-06:00",
    actualizadoEn: "2026-11-30T10:00:00-06:00",
    ...cambios,
  };
}

/** Una póliza sembrada de noviembre: hace de noviembre un mes sembrado. */
const SEMBRADA = poliza({});

describe("fechaDeSugerencia", () => {
  it("conserva la fecha del mes en curso y lleva a hoy la de un mes anterior", () => {
    expect(fechaDeSugerencia("2026-12-03", HOY)).toBe("2026-12-03");
    expect(fechaDeSugerencia("2026-11-30", HOY)).toBe(HOY);
  });
});

describe("polizaSugerida", () => {
  it("un CFDI recibido de 1 160 del último día del mes anterior se sugiere hoy, cuadrado", () => {
    const sugerida = polizaSugerida(
      porPagar("cxp-1", { fechaEmision: "2026-11-30" }),
      "CXP",
      [],
      CUENTAS,
      [],
      HOY,
    );
    expect(sugerida).toMatchObject({ fecha: HOY, origenTipo: "CXP", origenId: "cxp-1" });
    expect(sugerida?.movimientos).toEqual([
      { cuentaId: "GASTOS_GENERALES", cargo: 1000, abono: 0 },
      { cuentaId: "IVA_ACREDITABLE", cargo: 160, abono: 0 },
      { cuentaId: "PROVEEDORES", cargo: 0, abono: 1160 },
    ]);
    expect(sugerida && estaCuadrada(sugerida)).toBe(true);
  });

  it("una emitida este mes conserva su fecha", () => {
    const sugerida = polizaSugerida(porCobrar("cxc-1"), "CXC", [], CUENTAS, [], HOY);
    expect(sugerida).toMatchObject({ fecha: "2026-12-03", origenTipo: "CXC" });
    expect(sugerida?.movimientos[0]).toEqual({
      cuentaId: "CLIENTES",
      cargo: 1160,
      abono: 0,
    });
  });

  it("una en dólares o con póliza vigente no se sugiere; con póliza cancelada sí", () => {
    expect(
      polizaSugerida(porPagar("cxp-1", { moneda: "USD" }), "CXP", [], CUENTAS, [], HOY),
    ).toBeUndefined();
    const vigente = poliza({
      origen: "AUTOMATICA",
      origenTipo: "CXP",
      origenId: "cxp-1",
    });
    expect(
      polizaSugerida(porPagar("cxp-1"), "CXP", [], CUENTAS, [vigente], HOY),
    ).toBeUndefined();
    expect(
      polizaSugerida(
        porPagar("cxp-1"),
        "CXP",
        [],
        CUENTAS,
        [{ ...vigente, estado: "CANCELADA" }],
        HOY,
      ),
    ).toBeDefined();
  });

  it("una sembrada de un mes sembrado no se sugiere; una registrada después de la siembra sí", () => {
    const sembrada = porPagar("cxp-1", {
      fechaEmision: "2026-11-20",
      creadoEn: "2026-11-21T11:30:00-06:00",
    });
    expect(polizaSugerida(sembrada, "CXP", [], CUENTAS, [SEMBRADA], HOY)).toBeUndefined();
    const registradaHoy = { ...sembrada, creadoEn: MOMENTO };
    expect(
      polizaSugerida(registradaHoy, "CXP", [], CUENTAS, [SEMBRADA], HOY),
    ).toMatchObject({ fecha: HOY });
  });

  it("una cancelada no se sugiere", () => {
    expect(
      polizaSugerida(
        porCobrar("cxc-1", { cancelada: true }),
        "CXC",
        [],
        CUENTAS,
        [],
        HOY,
      ),
    ).toBeUndefined();
  });
});

describe("ultimaSiembra", () => {
  it("es el creadoEn más reciente de las sembradas, y null sin semilla", () => {
    expect(ultimaSiembra([])).toBeNull();
    expect(
      ultimaSiembra([
        SEMBRADA,
        poliza({ creadoEn: "2026-10-31T10:00:00-06:00" }),
        poliza({ origen: "MANUAL", creadoEn: "2026-12-10T10:00:00-06:00" }),
      ]),
    ).toBe(SEMBRADA.creadoEn);
  });
});

describe("cuentasDeCfdiSinPoliza", () => {
  it("solo trae las del buzón, en MXN, vigentes, sin póliza y de un mes generable", () => {
    const vigente = poliza({
      id: "pol-2",
      origen: "AUTOMATICA",
      estado: "BORRADOR",
      origenTipo: "CXC",
      origenId: "cxc-con",
    });
    const resultado = cuentasDeCfdiSinPoliza(
      [
        porCobrar("cxc-ok"),
        porCobrar("cxc-manual", { origen: "MANUAL" }),
        porCobrar("cxc-con"),
        porCobrar("cxc-usd", { moneda: "USD" }),
      ],
      [
        porPagar("cxp-ok"),
        porPagar("cxp-cancelada", { cancelada: true }),
        porPagar("cxp-sembrada", { fechaEmision: "2026-11-20" }),
      ],
      [SEMBRADA, vigente],
      HOY,
    );
    expect(resultado.map((fila) => `${fila.origenTipo}:${fila.cuenta.id}`)).toEqual([
      "CXC:cxc-ok",
      "CXP:cxp-ok",
    ]);
  });
});

describe("esSugerida y motivoParaNoConfirmar", () => {
  it("solo un borrador automático con origen es sugerido", () => {
    const sugerida = poliza({
      estado: "BORRADOR",
      origen: "AUTOMATICA",
      origenTipo: "CXP",
      origenId: "cxp-1",
    });
    expect(esSugerida(sugerida)).toBe(true);
    expect(esSugerida({ ...sugerida, origen: "MANUAL" })).toBe(false);
    expect(esSugerida({ ...sugerida, estado: "APLICADA" })).toBe(false);
  });

  it("una cuenta cancelada no se puede confirmar y trae su motivo", () => {
    const sugerida = poliza({ folio: "D-2026-0009" });
    expect(motivoParaNoConfirmar(sugerida, porPagar("cxp-1"))).toBeUndefined();
    expect(
      motivoParaNoConfirmar(sugerida, porPagar("cxp-1", { cancelada: true })),
    ).toContain("se canceló");
  });
});
