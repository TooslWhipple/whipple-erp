import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar, LigaDePago } from "@/modulos/finanzas";
import { primeraCorrida } from "@/modulos/inmuebles";

import { filasDeRenta, resumenDeRentas } from "./rentas";

const CONTRATO = {
  id: "ctr-x",
  sucursalId: "suc-002",
  clienteId: "cli-0002",
  inicio: "2025-01-03",
  fin: "2028-01-01",
  rentaMensual: 10_000,
  mesesGracia: 0,
};

/** Una renta de diciembre ya vencida con su recargo. */
function cuentas(): CuentaPorCobrar[] {
  return primeraCorrida([CONTRATO], [], "2026-12-15").map((cuenta) => ({
    ...cuenta,
    notas: "interna",
  }));
}

function liga(cuentaId: string, creadoEn: string): LigaDePago {
  return {
    id: `liga-${creadoEn}`,
    sucursalId: "suc-002",
    creadoEn,
    actualizadoEn: creadoEn,
    cuentaId,
    clienteId: "cli-0002",
    monto: 11_600,
    token: "abc",
    vence: "2026-12-30",
    cancelada: false,
  };
}

describe("filas de renta", () => {
  it("lleva los campos explícitos, el recargo marcado, el estado y la liga más reciente", () => {
    const [renta, recargo] = cuentas();
    const filas = filasDeRenta(
      [renta, recargo],
      [liga(renta.id, "2026-12-10T10:00:00"), liga(renta.id, "2026-12-12T10:00:00")],
      "2026-12-15",
    );
    expect(filas.map((f) => [f.esRecargo, f.estado, f.sucursalId])).toEqual([
      [false, "VENCIDA", "suc-002"],
      [true, "VENCIDA", "suc-002"],
    ]);
    expect(filas[0].liga?.creadoEn).toBe("2026-12-12T10:00:00");
    expect(filas[1].liga).toBeUndefined();
    expect(filas.some((f) => "notas" in f)).toBe(false);
  });

  it("resume la renta del mes sin recargos y lo que falta pagar", () => {
    const filas = filasDeRenta(cuentas(), [], "2026-12-15");
    expect(resumenDeRentas(filas, "2026-12-15")).toEqual({
      delMes: 11_600,
      porPagar: 11_832,
    });
  });
});
