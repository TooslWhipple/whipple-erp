import { describe, expect, it } from "vitest";

import {
  estadoDeCuentaDeProveedor,
  mesesConMovimientos,
  movimientosDelMes,
} from "./estado-de-cuenta";
import { cobrosDeProveedor, facturasDeProveedor } from "./facturas";
import { PROVEEDOR, unaCuenta, unaOrden, unDano, unPago } from "./fixtures";
import { resumenDelInicio } from "./inicio";

const HOY = "2026-12-07";

/** Una factura de 1,000 pagada en 400 y un cargo pendiente de 100. */
function escenario() {
  const cuentas = [
    unaCuenta({ total: 1000, subtotal: 862.07, iva: 137.93, pagado: 400, saldo: 600 }),
  ];
  const pagos = [unPago({ monto: 400, fecha: "2026-12-05" })];
  const danos = [unDano({ cantidad: 1, costoUnitario: 100, fecha: "2026-12-03" })];
  const facturas = facturasDeProveedor(cuentas, [], PROVEEDOR, HOY);
  const cobros = cobrosDeProveedor(pagos, cuentas, PROVEEDOR);
  return { facturas, cobros, danos };
}

describe("estado de cuenta del proveedor", () => {
  it("con una factura de 1000 pagada en 400 y un cargo pendiente de 100 el saldo final es 500 y cuadra con el total a cobrar", () => {
    const { facturas, cobros, danos } = escenario();
    const estado = estadoDeCuentaDeProveedor(facturas, cobros, danos, PROVEEDOR);
    expect(estado.movimientos.map((m) => [m.tipo, m.saldo])).toEqual([
      ["FACTURA", 1000],
      ["CARGO_PENDIENTE", 900],
      ["PAGO", 500],
    ]);
    expect(estado.saldoFinal).toBe(500);
    expect(estado).toMatchObject({ facturado: 1000, pagado: 400, cargosPendientes: 100 });
    const inicio = resumenDelInicio([unaOrden()], facturas, danos, PROVEEDOR);
    expect(inicio.totalACobrar).toBe(estado.saldoFinal);
  });

  it("un cargo descontado aparece sin mover el saldo", () => {
    const { facturas, cobros } = escenario();
    const descontado = unDano({
      cantidad: 2,
      costoUnitario: 50,
      estatus: "FINALIZADA",
      cargoDescontadoEn: "2026-12-06",
    });
    const estado = estadoDeCuentaDeProveedor(facturas, cobros, [descontado], PROVEEDOR);
    const ultimo = estado.movimientos.at(-1);
    expect(ultimo).toMatchObject({
      tipo: "CARGO_DESCONTADO",
      fecha: "2026-12-06",
      informativo: 100,
      enContra: 0,
      saldo: 600,
    });
    expect(estado.saldoFinal).toBe(600);
    expect(estado.cargosDescontados).toBe(100);
  });

  it("en el mismo día van factura, cargo pendiente, pago y cargo descontado", () => {
    const cuentas = [unaCuenta({ fechaEmision: "2026-12-05", pagado: 400, saldo: 760 })];
    const facturas = facturasDeProveedor(cuentas, [], PROVEEDOR, HOY);
    const cobros = cobrosDeProveedor(
      [unPago({ fecha: "2026-12-05" })],
      cuentas,
      PROVEEDOR,
    );
    const danos = [
      unDano({
        id: "dan-2",
        estatus: "FINALIZADA",
        cargoDescontadoEn: "2026-12-05",
      }),
      unDano({ fecha: "2026-12-05" }),
    ];
    const estado = estadoDeCuentaDeProveedor(facturas, cobros, danos, PROVEEDOR);
    expect(estado.movimientos.map((m) => m.tipo)).toEqual([
      "FACTURA",
      "CARGO_PENDIENTE",
      "PAGO",
      "CARGO_DESCONTADO",
    ]);
  });

  it("sin daños (solución apagada) no hay cargos", () => {
    const { facturas, cobros } = escenario();
    const estado = estadoDeCuentaDeProveedor(facturas, cobros, undefined, PROVEEDOR);
    expect(estado.movimientos.map((m) => m.tipo)).toEqual(["FACTURA", "PAGO"]);
    expect(estado.saldoFinal).toBe(600);
  });

  it("filtra por mes conservando el saldo corrido", () => {
    const cuentas = [
      unaCuenta({ id: "cxp-1", fechaEmision: "2026-11-10" }),
      unaCuenta({ id: "cxp-2", folio: "FP-2", fechaEmision: "2026-12-01" }),
    ];
    const facturas = facturasDeProveedor(cuentas, [], PROVEEDOR, HOY);
    const estado = estadoDeCuentaDeProveedor(facturas, [], undefined, PROVEEDOR);
    expect(mesesConMovimientos(estado.movimientos)).toEqual(["2026-12", "2026-11"]);
    const diciembre = movimientosDelMes(estado.movimientos, "2026-12");
    expect(diciembre.map((m) => m.saldo)).toEqual([2320]);
    expect(movimientosDelMes(estado.movimientos, "2026-10")).toEqual([]);
  });
});
