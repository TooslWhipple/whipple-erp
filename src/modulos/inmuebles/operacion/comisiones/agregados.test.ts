import { describe, expect, it } from "vitest";

import type { Comision } from "../dominio/tipos";
import { detalleDeComisiones, estadoDeCuentaPorUsuario } from "./agregados";

function comision(cambios: Partial<Comision>): Comision {
  return {
    id: "com-1",
    sucursalId: "suc-001",
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    contratoId: "ctr-1",
    usuarioId: "usr-010",
    concepto: "ASESOR",
    base: 100_000,
    porcentaje: 4,
    monto: 4_000,
    generadaEl: "2026-12-01",
    ...cambios,
  };
}

describe("estadoDeCuentaPorUsuario", () => {
  it("suma generado, pagado y pendiente por usuario", () => {
    const estado = estadoDeCuentaPorUsuario([
      comision({ id: "a", monto: 4_000 }),
      comision({
        id: "b",
        monto: 1_000,
        concepto: "BONO_SIN_EXCEPCION",
        pagadaEl: "2026-12-05",
      }),
      comision({ id: "c", usuarioId: "usr-009", concepto: "MANDO_MEDIO", monto: 1_000 }),
      comision({ id: "d", usuarioId: "usr-011", monto: 500, pagadaEl: "2026-12-05" }),
    ]);
    expect(estado).toEqual([
      {
        usuarioId: "usr-010",
        generado: 5_000,
        pagado: 1_000,
        pendiente: 4_000,
        comisiones: 2,
      },
      {
        usuarioId: "usr-009",
        generado: 1_000,
        pagado: 0,
        pendiente: 1_000,
        comisiones: 1,
      },
      { usuarioId: "usr-011", generado: 500, pagado: 500, pendiente: 0, comisiones: 1 },
    ]);
  });

  it("el detalle va de la más reciente a la más antigua", () => {
    expect(
      detalleDeComisiones([
        comision({ id: "vieja", generadaEl: "2026-10-01" }),
        comision({ id: "pagada", generadaEl: "2026-12-01", pagadaEl: "2026-12-02" }),
        comision({ id: "nueva", generadaEl: "2026-12-01", concepto: "MANDO_MEDIO" }),
      ]).map((c) => c.id),
    ).toEqual(["nueva", "pagada", "vieja"]);
  });
});
