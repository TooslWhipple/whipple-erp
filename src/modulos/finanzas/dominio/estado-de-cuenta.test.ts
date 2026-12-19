import { describe, expect, it } from "vitest";

import {
  diasPromedioDePago,
  estadoDeCuentaDeCliente,
  validacionesDeCredito,
} from "./estado-de-cuenta";
import type { CuentaPorCobrar, Pago } from "./tipos";

const HOY = "2026-12-15";
const MOMENTO = "2026-11-01T10:00:00-06:00";

function cuenta(
  id: string,
  total: number,
  saldo: number,
  cambios: Partial<CuentaPorCobrar> = {},
): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: id,
    descripcion: "Factura",
    fechaEmision: "2026-11-23",
    fechaVencimiento: "2026-12-23",
    subtotal: total,
    iva: 0,
    total,
    pagado: total - saldo,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId: "cli-1",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

function cobro(id: string, cuentaId: string, monto: number, fecha: string): Pago {
  return {
    id,
    sucursalId: "suc-001",
    tipo: "COBRO",
    cuentaId,
    monto,
    fecha,
    metodo: "TRANSFERENCIA",
    registradoPor: "usr-003",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const CUENTAS = [
  cuenta("A-10482", 48_915.6, 48_915.6),
  cuenta("A-10300", 12_000, 0, {
    fechaEmision: "2026-10-01",
    fechaVencimiento: "2026-10-31",
  }),
  cuenta("A-10200", 8_000, 0, {
    fechaEmision: "2026-09-01",
    fechaVencimiento: "2026-10-01",
  }),
];
const PAGOS = [
  cobro("pag-1", "A-10300", 12_000, "2026-10-22"),
  cobro("pag-2", "A-10200", 8_000, "2026-09-21"),
];

describe("estadoDeCuentaDeCliente", () => {
  it("con A-10482 por vencer en 8 días y dos pagadas, el saldo es el de A-10482", () => {
    const estado = estadoDeCuentaDeCliente(CUENTAS, PAGOS, HOY);
    expect(estado.saldoActual).toBe(48_915.6);
    expect(estado.vencido).toBe(0);
    expect(estado.proximoVencimiento).toBe("2026-12-23");
    expect(estado.movimientos[0]).toMatchObject({
      folio: "A-10482",
      tipo: "CARGO",
      estatus: "Por vencer · 8 días",
    });
    expect(estado.movimientos.filter((m) => m.tipo === "ABONO")).toHaveLength(2);
    expect(estado.movimientos.find((m) => m.id === "pag-1")?.estatus).toBe("Aplicado");
    expect(estado.movimientos.find((m) => m.id === "A-10300")?.estatus).toBe("Pagada");
  });

  it("una factura vencida hace 12 días suma al vencido; una en dólares va aparte", () => {
    const estado = estadoDeCuentaDeCliente(
      [
        ...CUENTAS,
        cuenta("A-10400", 5_000, 5_000, { fechaVencimiento: "2026-12-03" }),
        cuenta("USD-1", 1_000, 1_000, { moneda: "USD" }),
      ],
      PAGOS,
      HOY,
    );
    expect(estado.vencido).toBe(5_000);
    expect(estado.saldoActual).toBe(53_915.6);
    expect(estado.movimientos.find((m) => m.id === "A-10400")?.estatus).toBe(
      "Vencida · 12 días",
    );
    expect(estado.enDolares.map((c) => c.id)).toEqual(["USD-1"]);
  });
});

describe("validacionesDeCredito", () => {
  it("quien paga en 21 días con plazo de 30 aprueba comportamiento; sin solicitud, expediente sin datos", () => {
    expect(diasPromedioDePago(CUENTAS, PAGOS)).toBe(21);
    const validaciones = validacionesDeCredito({
      rfc: "FES120315AB1",
      tieneSolicitudAceptada: false,
      diasPromedioDePago: 21,
      plazoDias: 30,
    });
    expect(validaciones.map((v) => v.clave)).toEqual([
      "BURO",
      "ASEGURADORA",
      "EXPEDIENTE",
      "COMPORTAMIENTO",
    ]);
    expect(validaciones[3]).toMatchObject({
      resultado: "APRUEBA",
      detalle: "Paga en 21 días en promedio",
    });
    expect(validaciones[2].resultado).toBe("SIN_DATOS");
  });

  it("sin pagos, comportamiento sin datos; pagando tarde, a revisar", () => {
    const base = { rfc: "FES120315AB1", tieneSolicitudAceptada: true, plazoDias: 15 };
    expect(
      validacionesDeCredito({ ...base, diasPromedioDePago: null })[3].resultado,
    ).toBe("SIN_DATOS");
    expect(validacionesDeCredito({ ...base, diasPromedioDePago: 40 })[3].resultado).toBe(
      "REVISAR",
    );
    expect(validacionesDeCredito({ ...base, diasPromedioDePago: 40 })[2].resultado).toBe(
      "APRUEBA",
    );
  });
});
