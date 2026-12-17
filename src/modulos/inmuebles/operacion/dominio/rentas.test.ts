import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar } from "@/modulos/finanzas";

import {
  DIAS_PARA_PAGAR,
  contratoIdDeCuenta,
  cuentasQueSeCobranCon,
  diaDeAniversario,
  esCuentaDeRenta,
  esRecargo,
  idDeRecargo,
  idDeRenta,
  numeroDeRecargo,
  origenIdDeRenta,
  plazasQueFacturan,
  primeraCorrida,
  proximasPorAniversario,
  recargosPorCargar,
  cuentasDeRentaDeLocales,
  rentasPorEmitir,
  type ContratoFacturable,
} from "./rentas";

function contrato(cambios: Partial<ContratoFacturable> = {}): ContratoFacturable {
  return {
    id: "ctr-0001",
    sucursalId: "suc-001",
    clienteId: "cli-0001",
    inicio: "2025-03-10",
    fin: "2028-03-09",
    rentaMensual: 18_000,
    mesesGracia: 0,
    ...cambios,
  };
}

function renta(cambios: Partial<CuentaPorCobrar> = {}): CuentaPorCobrar {
  return {
    id: "cxc-0500",
    sucursalId: "suc-001",
    creadoEn: "2026-11-10T09:00:00-06:00",
    actualizadoEn: "2026-11-10T09:00:00-06:00",
    folio: "REN-2026-0001",
    descripcion: "Renta 2026-11",
    fechaEmision: "2026-11-10",
    fechaVencimiento: "2026-11-15",
    subtotal: 18_000,
    iva: 2_880,
    total: 20_880,
    pagado: 0,
    saldo: 20_880,
    moneda: "MXN",
    cancelada: false,
    origen: "RENTA",
    origenId: idDeRenta("ctr-0001", "2026-11"),
    clienteId: "cli-0001",
    ...cambios,
  };
}

describe("llaves de renta y recargo", () => {
  it("contratoIdDeCuenta es el inverso de idDeRenta e idDeRecargo", () => {
    const deRenta = idDeRenta("ctr-0042", "2026-12");
    expect(deRenta).toBe("ctr-0042:2026-12");
    expect(contratoIdDeCuenta(deRenta)).toBe("ctr-0042");
    const deRecargo = idDeRecargo(deRenta, 2);
    expect(deRecargo).toBe("ctr-0042:2026-12:recargo-2");
    expect(contratoIdDeCuenta(deRecargo)).toBe("ctr-0042");
    expect(origenIdDeRenta(deRecargo)).toBe(deRenta);
    expect(origenIdDeRenta(deRenta)).toBe(deRenta);
    expect(numeroDeRecargo(deRecargo)).toBe(2);
  });

  it("distingue una renta de su recargo y de otro origen", () => {
    expect(esCuentaDeRenta({ origen: "RENTA" })).toBe(true);
    expect(esCuentaDeRenta({ origen: "MANUAL" })).toBe(false);
    expect(esRecargo({ origenId: "ctr-0001:2026-12" })).toBe(false);
    expect(esRecargo({ origenId: "ctr-0001:2026-12:recargo-1" })).toBe(true);
    expect(esRecargo({ origenId: undefined })).toBe(false);
  });
});

describe("rentasPorEmitir", () => {
  it("topa en 28 el aniversario de un contrato que empezó el 31", () => {
    expect(diaDeAniversario("2025-01-31")).toBe(28);
    const emitidas = rentasPorEmitir(
      [contrato({ inicio: "2025-01-31" })],
      [],
      "2026-12-28",
    );
    expect(emitidas.map((r) => r.fechaEmision)).toEqual(["2026-12-28"]);
  });

  it("emite el aniversario con subtotal igual a la renta y vence en 5 días", () => {
    const [emitida] = rentasPorEmitir([contrato()], [], "2026-12-12");
    expect(emitida).toMatchObject({
      contratoId: "ctr-0001",
      clienteId: "cli-0001",
      sucursalId: "suc-001",
      mes: "2026-12",
      fechaEmision: "2026-12-10",
      fechaVencimiento: `2026-12-${10 + DIAS_PARA_PAGAR}`,
      subtotal: 18_000,
      origenId: "ctr-0001:2026-12",
    });
  });

  it("no factura durante la gracia: dos meses de gracia empiezan en el tercero", () => {
    const conGracia = contrato({ inicio: "2026-10-10", mesesGracia: 2 });
    expect(rentasPorEmitir([conGracia], [], "2026-11-12")).toEqual([]);
    expect(rentasPorEmitir([conGracia], [], "2026-12-12").map((r) => r.mes)).toEqual([
      "2026-12",
    ]);
  });

  it("no factura un aniversario posterior al fin del contrato", () => {
    const vencido = contrato({ fin: "2026-12-05" });
    expect(rentasPorEmitir([vencido], [], "2026-12-12")).toEqual([]);
  });

  it("una ventana que cruza de mes emite el aniversario del mes anterior y el del actual", () => {
    const fin = contrato({ id: "ctr-0002", inicio: "2025-06-25" });
    const principio = contrato({ id: "ctr-0003", inicio: "2025-06-02" });
    const emitidas = rentasPorEmitir([fin, principio], [], "2026-12-03");
    expect(emitidas.map((r) => r.origenId)).toEqual([
      "ctr-0002:2026-11",
      "ctr-0003:2026-12",
    ]);
  });

  it("no repite un aniversario que ya tiene cuenta", () => {
    const existentes = [{ origenId: "ctr-0001:2026-12" }];
    expect(rentasPorEmitir([contrato()], existentes, "2026-12-12")).toEqual([]);
  });

  it("fuera de la puesta al corriente no emite", () => {
    expect(
      rentasPorEmitir([contrato({ inicio: "2025-03-20" })], [], "2026-12-12"),
    ).toEqual([]);
  });
});

describe("recargosPorCargar", () => {
  it("no carga nada antes del sexto día de vencida", () => {
    expect(recargosPorCargar([renta()], [], "2026-11-20")).toEqual([]);
  });

  it("carga el primero al sexto día con el 2% del subtotal de la renta", () => {
    const [recargo] = recargosPorCargar([renta()], [], "2026-11-21");
    expect(recargo).toMatchObject({
      rentaId: "cxc-0500",
      k: 1,
      fechaEmision: "2026-11-21",
      subtotal: 360,
      origenId: "ctr-0001:2026-11:recargo-1",
    });
  });

  it("carga el segundo al trigésimo sexto día, sin repetir el ya cargado", () => {
    const existentes = [{ origenId: "ctr-0001:2026-11:recargo-1" }];
    expect(recargosPorCargar([renta()], existentes, "2026-12-20")).toEqual([]);
    const [segundo] = recargosPorCargar([renta()], existentes, "2026-12-21");
    expect(segundo).toMatchObject({ k: 2, fechaEmision: "2026-12-21", subtotal: 360 });
  });

  it("no carga recargo sobre un recargo ni sobre una renta pagada", () => {
    const recargo = renta({
      id: "cxc-0501",
      subtotal: 360,
      origenId: "ctr-0001:2026-11:recargo-1",
    });
    const pagada = renta({ id: "cxc-0502", pagado: 20_880, saldo: 0 });
    expect(recargosPorCargar([recargo, pagada], [], "2026-12-30")).toEqual([]);
  });
});

describe("proximasPorAniversario", () => {
  it("lista los aniversarios de los próximos 7 días sin cuenta", () => {
    const contratos = [
      contrato({ id: "ctr-0004", inicio: "2025-01-15" }),
      contrato({ id: "ctr-0005", inicio: "2025-01-20" }),
      contrato({ id: "ctr-0006", inicio: "2025-01-12" }),
    ];
    const existentes = [{ origenId: "ctr-0004:2026-12" }];
    expect(proximasPorAniversario(contratos, existentes, "2026-12-12")).toEqual([]);
    expect(
      proximasPorAniversario(contratos, [], "2026-12-12").map((p) => p.fecha),
    ).toEqual(["2026-12-15"]);
    expect(
      proximasPorAniversario(contratos, existentes, "2026-12-13").map(
        (p) => p.contratoId,
      ),
    ).toEqual(["ctr-0005"]);
  });
});

describe("plazasQueFacturan", () => {
  it("devuelve las plazas de los locales de los contratos recibidos, sin repetir", () => {
    const locales = [
      { id: "loc-0001", plazaId: "plz-0001" },
      { id: "loc-0002", plazaId: "plz-0001" },
      { id: "loc-0003", plazaId: "plz-0002" },
      { id: "loc-0004", plazaId: "plz-0003" },
    ];
    const contratos = [
      { localId: "loc-0001" },
      { localId: "loc-0002" },
      { localId: "loc-0003" },
    ];
    expect([...plazasQueFacturan(contratos, locales)].sort()).toEqual([
      "plz-0001",
      "plz-0002",
    ]);
    expect(plazasQueFacturan([], locales).size).toBe(0);
  });
});

describe("primeraCorrida", () => {
  it("arma la renta como cuenta con IVA, saldo igual al total y llave provisional", () => {
    const [cuenta] = primeraCorrida([contrato()], [], "2026-12-12");
    expect(cuenta).toMatchObject({
      id: "ctr-0001:2026-12",
      folio: "ctr-0001:2026-12",
      descripcion: "ctr-0001:2026-12",
      origen: "RENTA",
      origenId: "ctr-0001:2026-12",
      clienteId: "cli-0001",
      sucursalId: "suc-001",
      fechaEmision: "2026-12-10",
      fechaVencimiento: "2026-12-15",
      subtotal: 18_000,
      iva: 2_880,
      total: 20_880,
      pagado: 0,
      saldo: 20_880,
      moneda: "MXN",
      cancelada: false,
      creadoEn: "2026-12-10T00:00:00",
      actualizadoEn: "2026-12-10T00:00:00",
    });
  });

  it("pone primero las rentas y luego los recargos de las existentes con saldo", () => {
    const corrida = primeraCorrida([contrato()], [renta()], "2026-12-12");
    expect(corrida.map((c) => c.origenId)).toEqual([
      "ctr-0001:2026-12",
      "ctr-0001:2026-11:recargo-1",
    ]);
    const recargo = corrida[1];
    expect(recargo).toMatchObject({
      subtotal: 360,
      iva: 57.6,
      total: 417.6,
      saldo: 417.6,
      fechaEmision: "2026-11-21",
      fechaVencimiento: "2026-11-21",
    });
  });

  it("no carga recargo a la renta de un contrato que no recibió", () => {
    const otro = contrato({ id: "ctr-0099", inicio: "2025-03-20" });
    expect(primeraCorrida([otro], [renta()], "2026-12-12")).toEqual([]);
  });
});

describe("cuentasQueSeCobranCon", () => {
  it("una renta se cobra con sus recargos con saldo; un recargo, solo", () => {
    const base = renta();
    const recargo = renta({
      id: "cxc-0501",
      subtotal: 360,
      saldo: 417.6,
      origenId: idDeRecargo(base.origenId ?? "", 1),
    });
    const saldado = renta({
      id: "cxc-0502",
      saldo: 0,
      origenId: idDeRecargo(base.origenId ?? "", 2),
    });
    const ajeno = renta({ id: "cxc-0503", origenId: "ctr-0002:2026-11:recargo-1" });
    const todas = [base, recargo, saldado, ajeno];
    expect(cuentasQueSeCobranCon(base, todas).map((c) => c.id)).toEqual([
      "cxc-0500",
      "cxc-0501",
    ]);
    expect(cuentasQueSeCobranCon(recargo, todas).map((c) => c.id)).toEqual(["cxc-0501"]);
  });
});

describe("cuentasDeRentaDeLocales", () => {
  it("deja fuera las mensualidades de oficina y las cuentas que no son renta", () => {
    const deLocal = primeraCorrida([contrato()], [], "2026-12-16");
    const deOficina = primeraCorrida([contrato({ id: "cof-0001" })], [], "2026-12-16");
    const manual: CuentaPorCobrar = { ...deLocal[0], id: "cxc-manual", origen: "MANUAL" };
    expect(
      cuentasDeRentaDeLocales([...deLocal, ...deOficina, manual], [{ id: "ctr-0001" }]),
    ).toEqual(deLocal);
  });
});
