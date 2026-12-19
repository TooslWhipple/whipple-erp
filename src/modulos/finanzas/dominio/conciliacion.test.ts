import { describe, expect, it } from "vitest";

import {
  emparejarDeposito,
  estadoTrasAplicar,
  nombreComparable,
  repartirEnCuentas,
  textoDeIdentificacion,
  type ContextoEmparejamiento,
  type DepositoPorEmparejar,
} from "./conciliacion";

const BANCO = { id: "cb-0001", sucursalId: "suc-001", moneda: "MXN" as const };
const CLABE = "646180000000000017";

function cuenta(
  id: string,
  saldo: number,
  extra: Partial<ContextoEmparejamiento["cuentasPorCobrar"][number]> = {},
): ContextoEmparejamiento["cuentasPorCobrar"][number] {
  return {
    id,
    folio: `A-2026-${id.slice(-4)}`,
    clienteId: "cli-0001",
    sucursalId: "suc-001",
    moneda: "MXN",
    cancelada: false,
    saldo,
    fechaEmision: "2026-11-01",
    fechaVencimiento: "2026-12-01",
    ...extra,
  };
}

function contexto(
  cuentasPorCobrar: ContextoEmparejamiento["cuentasPorCobrar"],
  extra: Partial<ContextoEmparejamiento> = {},
): ContextoEmparejamiento {
  return {
    cuentaBancaria: BANCO,
    cuentasPorCobrar,
    clabes: [{ clabe: CLABE, clienteId: "cli-0001", cuentaBancariaId: BANCO.id }],
    ligas: [],
    clientes: [
      { id: "cli-0001", nombre: "Constructora del Norte, S.A. de C.V." },
      { id: "cli-0002", nombre: "Aceros Peña" },
    ],
    ...extra,
  };
}

const DEPOSITO: DepositoPorEmparejar = {
  cuentaBancariaId: BANCO.id,
  clabe: CLABE,
  monto: 70,
  ordenante: "CONSTRUCTORA DEL NORTE SA DE CV",
};

describe("repartirEnCuentas", () => {
  it("aplica primero la más antigua y deja el sobrante como excedente", () => {
    const cuentas = [
      cuenta("cxc-0002", 40, { fechaVencimiento: "2026-12-10" }),
      cuenta("cxc-0001", 50, { fechaVencimiento: "2026-12-05" }),
    ];
    expect(repartirEnCuentas(cuentas, 120)).toEqual({
      repartos: [
        { cuentaId: "cxc-0001", monto: 50 },
        { cuentaId: "cxc-0002", monto: 40 },
      ],
      excedente: 30,
    });
  });

  it("la cuenta indicada va antes que las más antiguas", () => {
    const cuentas = [cuenta("cxc-0001", 50), cuenta("cxc-0002", 40)];
    expect(repartirEnCuentas(cuentas, 60, "cxc-0002").repartos).toEqual([
      { cuentaId: "cxc-0002", monto: 40 },
      { cuentaId: "cxc-0001", monto: 20 },
    ]);
  });
});

describe("emparejarDeposito", () => {
  it("un depósito de 70 por la CLABE del cliente se reparte 50 y 20 y queda aplicado", () => {
    const resultado = emparejarDeposito(
      DEPOSITO,
      contexto([
        cuenta("cxc-0002", 40, { fechaVencimiento: "2026-12-10" }),
        cuenta("cxc-0001", 50, { fechaVencimiento: "2026-12-05" }),
      ]),
    );
    expect(resultado).toEqual({
      identificado: true,
      metodo: "CLABE",
      clienteId: "cli-0001",
      repartos: [
        { cuentaId: "cxc-0001", monto: 50 },
        { cuentaId: "cxc-0002", monto: 20 },
      ],
      excedente: 0,
    });
    expect(estadoTrasAplicar(true, 70, 0)).toBe("APLICADO");
  });

  it("uno de 100 contra una cuenta de 60 deja 40 de excedente e identificado", () => {
    const resultado = emparejarDeposito(
      { ...DEPOSITO, monto: 100 },
      contexto([cuenta("cxc-0001", 60)]),
    );
    expect(resultado.identificado && resultado.excedente).toBe(40);
    expect(estadoTrasAplicar(true, 60, 40)).toBe("IDENTIFICADO");
  });

  it("con CLABE de un cliente sin cuentas abiertas queda identificado con todo de excedente", () => {
    const resultado = emparejarDeposito(DEPOSITO, contexto([cuenta("cxc-0001", 0)]));
    expect(resultado).toMatchObject({ identificado: true, repartos: [], excedente: 70 });
    expect(estadoTrasAplicar(true, 0, 70)).toBe("IDENTIFICADO");
  });

  it("con CLABE desconocida y sin folio ni monto que coincida queda sin identificar con su motivo", () => {
    const resultado = emparejarDeposito(
      { ...DEPOSITO, clabe: "646180000000000990", referencia: "PAGO FACTURAS" },
      contexto([cuenta("cxc-0001", 50)]),
    );
    expect(resultado.identificado).toBe(false);
    expect(!resultado.identificado && resultado.motivo).toContain(
      "no está asignada a ningún cliente",
    );
    expect(estadoTrasAplicar(false, 0, 0)).toBe("SIN_IDENTIFICAR");
  });

  it("la liga manda sobre la CLABE y aplica primero a su cuenta", () => {
    const resultado = emparejarDeposito(
      { ...DEPOSITO, clabe: undefined, ligaId: "lig-0001", monto: 40 },
      contexto(
        [cuenta("cxc-0001", 50), cuenta("cxc-0002", 40, { clienteId: "cli-0002" })],
        { ligas: [{ id: "lig-0001", cuentaId: "cxc-0002", clienteId: "cli-0002" }] },
      ),
    );
    expect(resultado).toMatchObject({
      identificado: true,
      metodo: "LIGA",
      clienteId: "cli-0002",
      repartos: [{ cuentaId: "cxc-0002", monto: 40 }],
    });
  });

  it("identifica por el folio de la referencia", () => {
    const resultado = emparejarDeposito(
      { ...DEPOSITO, clabe: undefined, referencia: "pago a-2026-0002.", monto: 10 },
      contexto([
        cuenta("cxc-0001", 50),
        cuenta("cxc-0002", 40, { clienteId: "cli-0002" }),
      ]),
    );
    expect(resultado).toMatchObject({
      metodo: "REFERENCIA",
      clienteId: "cli-0002",
      repartos: [{ cuentaId: "cxc-0002", monto: 10 }],
    });
  });

  it("identifica por monto y ordenante sin sufijo societario", () => {
    expect(nombreComparable("Constructora del Norte, S.A. de C.V.")).toBe(
      "constructora del norte",
    );
    const resultado = emparejarDeposito(
      { ...DEPOSITO, clabe: undefined, monto: 50 },
      contexto([cuenta("cxc-0001", 50), cuenta("cxc-0002", 40)]),
    );
    expect(resultado).toMatchObject({ metodo: "MONTO", clienteId: "cli-0001" });
  });

  it("no toca cuentas de otra sucursal ni concilia cuentas en dólares", () => {
    const deOtraSucursal = emparejarDeposito(
      { ...DEPOSITO, clabe: undefined, monto: 50 },
      contexto([cuenta("cxc-0001", 50, { sucursalId: "suc-002" })]),
    );
    expect(deOtraSucursal.identificado).toBe(false);
    const enDolares = emparejarDeposito(
      DEPOSITO,
      contexto([cuenta("cxc-0001", 50)], {
        cuentaBancaria: { ...BANCO, moneda: "USD" },
      }),
    );
    expect(enDolares.identificado).toBe(false);
  });

  it("el texto de identificación sigue al método", () => {
    expect(textoDeIdentificacion("CLABE")).toBe("Identificado por CLABE única");
    expect(textoDeIdentificacion("MANUAL")).toBe("Identificado a mano");
  });
});
