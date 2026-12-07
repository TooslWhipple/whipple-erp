import { describe, expect, it } from "vitest";

import { filtrarPagos, flujoPorSemana, kpisPagos, type PagoConMoneda } from "./agregados";

function pago(
  tipo: PagoConMoneda["tipo"],
  monto: number,
  fecha: string,
  cambios: Partial<PagoConMoneda> = {},
): PagoConMoneda {
  return { tipo, monto, fecha, metodo: "TRANSFERENCIA", moneda: "MXN", ...cambios };
}

// 2026-12-07 es lunes.
const PAGOS: PagoConMoneda[] = [
  pago("COBRO", 1000, "2026-12-01"),
  pago("PAGO", 300, "2026-12-06"),
  pago("COBRO", 500, "2026-12-07"),
  pago("PAGO", 800, "2026-12-13"),
  pago("COBRO", 999, "2026-12-08", { moneda: "USD" }),
  pago("PAGO", 50, "2026-12-09", { metodo: "EFECTIVO" }),
];

describe("flujoPorSemana", () => {
  it("agrupa cobros y pagos en semanas que empiezan en lunes y el neto es cobrado menos pagado", () => {
    const semanas = flujoPorSemana(PAGOS, "2026-12-01", "2026-12-13");
    expect(semanas).toEqual([
      { semana: "2026-11-30", cobrado: 1000, pagado: 300, neto: 700 },
      { semana: "2026-12-07", cobrado: 500, pagado: 850, neto: -350 },
    ]);
  });

  it("incluye las semanas sin movimientos y respeta los límites del periodo", () => {
    const semanas = flujoPorSemana(PAGOS, "2026-12-02", "2026-12-20");
    expect(semanas.map((s) => s.semana)).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
    expect(semanas[0].cobrado).toBe(0);
    expect(semanas[2]).toMatchObject({ cobrado: 0, pagado: 0, neto: 0 });
  });
});

describe("kpisPagos y filtrarPagos", () => {
  it("suma en MXN, cuenta aparte la otra moneda y filtra por tipo, método y fechas", () => {
    expect(kpisPagos(PAGOS)).toEqual({
      cobrado: 1500,
      pagado: 1150,
      flujoNeto: 350,
      movimientos: 6,
      fueraDeMoneda: 1,
    });
    const periodo = { desde: "2026-12-07", hasta: "2026-12-31" };
    expect(filtrarPagos(PAGOS, { ...periodo, tipo: "PAGO" })).toHaveLength(2);
    expect(
      filtrarPagos(PAGOS, { ...periodo, tipo: "TODOS", metodo: "EFECTIVO" }),
    ).toHaveLength(1);
    expect(
      filtrarPagos(PAGOS, { tipo: "TODOS", desde: "2026-12-01", hasta: "2026-12-06" }),
    ).toHaveLength(2);
  });
});
