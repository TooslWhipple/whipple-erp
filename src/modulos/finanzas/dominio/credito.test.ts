import { describe, expect, it } from "vitest";

import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";

import {
  TIPO_EXCEPCION_DE_CREDITO,
  evaluarVentaACredito,
  margenAutorizado,
  resumenDeCredito,
  usoDeLinea,
  type LineaDeCredito,
} from "./credito";
import type { CuentaPorCobrar } from "./tipos";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00-06:00";

function cuenta(id: string, saldo: number, cambios: Partial<CuentaPorCobrar> = {}) {
  return {
    id,
    sucursalId: "suc-001",
    folio: id,
    descripcion: "Venta",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-31",
    subtotal: saldo,
    iva: 0,
    total: saldo,
    pagado: 0,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  } satisfies CuentaPorCobrar;
}

const LINEA: LineaDeCredito = {
  id: "lin-1",
  clienteId: "cli-1",
  limite: 100_000,
  plazoDias: 30,
  estado: "ACTIVA",
  vigenteDesde: "2026-01-01",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function excepcion(importe: number, resueltoEn: string): Autorizacion {
  return {
    id: "aut-1",
    sucursalId: "suc-001",
    folio: "AUT-2026-0001",
    tipo: TIPO_EXCEPCION_DE_CREDITO,
    titulo: "Excepción",
    detalle: "",
    importe,
    origen: { id: "cli-1", ruta: "/finanzas/credito?cliente=cli-1", etiqueta: "Cliente" },
    solicitadaPor: "usr-005",
    motivo: "Venta",
    pasos: [
      {
        permiso: "finanzas.credito.autorizar",
        etiqueta: "Finanzas",
        decision: "AUTORIZAR",
        resueltoPor: "usr-003",
        resueltoEn,
      },
    ],
    estado: "AUTORIZADA",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

describe("crédito", () => {
  const cuentas = [
    cuenta("a", 30_000),
    cuenta("b", 8_000, { fechaVencimiento: "2026-12-20" }),
    cuenta("usd", 50_000, { moneda: "USD" }),
    cuenta("cancelada", 20_000, { cancelada: true }),
    cuenta("otro", 9_000, { clienteId: "cli-2" }),
  ];

  it("las cuentas en dólares y las canceladas no cuentan como uso", () => {
    expect(usoDeLinea(cuentas, "cli-1", HOY)).toBe(38_000);
  });

  it("con línea de 100 000 y 38 000 usados el disponible es 62%", () => {
    const resumen = resumenDeCredito(LINEA, cuentas, "cli-1", HOY);
    expect(resumen).toMatchObject({
      usado: 38_000,
      disponible: 62_000,
      vencido: 0,
      proximoVencimiento: "2026-12-20",
      semaforo: "AL_CORRIENTE",
    });
    expect(resumen.porcentajeDisponible).toBeCloseTo(0.62, 5);
  });

  it("sin línea solo trae cartera; con vencido o rebasada cambia el semáforo", () => {
    const sinLinea = resumenDeCredito(undefined, cuentas, "cli-1", HOY);
    expect(sinLinea.semaforo).toBe("SIN_LINEA");
    expect(sinLinea.disponible).toBeUndefined();
    const conVencida = [
      ...cuentas,
      cuenta("v", 1_000, { fechaVencimiento: "2026-12-03" }),
    ];
    expect(resumenDeCredito(LINEA, conVencida, "cli-1", HOY)).toMatchObject({
      vencido: 1_000,
      semaforo: "CON_VENCIDO",
    });
    expect(
      resumenDeCredito({ ...LINEA, limite: 30_000 }, cuentas, "cli-1", HOY).semaforo,
    ).toBe("REBASADA");
  });

  it("una venta de 70 000 excede en 8 000 y no pasa; con margen de 8 000 sí", () => {
    expect(evaluarVentaACredito(LINEA, 38_000, 70_000, 0)).toEqual({
      permitido: false,
      excedente: 8_000,
      disponible: 62_000,
    });
    expect(evaluarVentaACredito(LINEA, 38_000, 70_000, 8_000).permitido).toBe(true);
  });

  it("con la línea suspendida toda venta excede", () => {
    const suspendida = { ...LINEA, estado: "SUSPENDIDA" as const };
    expect(evaluarVentaACredito(suspendida, 0, 100, 0)).toMatchObject({
      permitido: false,
      excedente: 100,
    });
    expect(resumenDeCredito(suspendida, cuentas, "cli-1", HOY).semaforo).toBe(
      "SUSPENDIDA",
    );
  });

  it("una autorización resuelta hace 8 días no da margen; una de hace 7, sí", () => {
    expect(
      margenAutorizado([excepcion(8_000, "2026-12-07T12:00:00-06:00")], "cli-1", HOY),
    ).toBe(0);
    expect(
      margenAutorizado([excepcion(8_000, "2026-12-08T12:00:00-06:00")], "cli-1", HOY),
    ).toBe(8_000);
    expect(
      margenAutorizado([excepcion(8_000, "2026-12-14T12:00:00-06:00")], "cli-2", HOY),
    ).toBe(0);
  });
});
