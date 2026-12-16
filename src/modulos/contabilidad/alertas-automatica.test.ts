import { describe, expect, it } from "vitest";

import { alertasAutomatica } from "./alertas-automatica";
import type { Poliza } from "./dominio/tipos";

const HOY = "2026-12-15";

function poliza(id: string, creadoEn: string, cambios: Partial<Poliza> = {}): Poliza {
  return {
    id,
    sucursalId: "suc-001",
    folio: `D-2026-${id}`,
    tipo: "DIARIO",
    fecha: "2026-12-09",
    concepto: "Cuenta por pagar R-1",
    estado: "BORRADOR",
    origen: "AUTOMATICA",
    origenTipo: "CXP",
    origenId: `cxp-${id}`,
    movimientos: [
      { cuentaId: "a", cargo: 1_160, abono: 0 },
      { cuentaId: "b", cargo: 0, abono: 1_160 },
    ],
    creadoEn,
    actualizadoEn: creadoEn,
    ...cambios,
  };
}

describe("alertasAutomatica", () => {
  it("un borrador de hace 6 días es URGENTE, con su ruta y permiso; uno de hoy, ATENCION", () => {
    const alertas = alertasAutomatica(
      [poliza("1", "2026-12-09T10:00:00-06:00"), poliza("2", `${HOY}T09:00:00-06:00`)],
      HOY,
    );
    expect(alertas).toHaveLength(2);
    expect(alertas[0]).toMatchObject({
      id: "contabilidad.poliza-por-confirmar:1",
      severidad: "URGENTE",
      ruta: "/contabilidad/polizas-por-confirmar?id=1",
      permiso: "contabilidad.por-confirmar.ver",
      sucursalId: "suc-001",
    });
    expect(alertas[1].severidad).toBe("ATENCION");
  });

  it("una manual en borrador o una aplicada no dan alerta", () => {
    expect(
      alertasAutomatica(
        [
          poliza("3", "2026-12-09T10:00:00-06:00", {
            origen: "MANUAL",
            origenTipo: undefined,
            origenId: undefined,
          }),
          poliza("4", "2026-12-09T10:00:00-06:00", { estado: "APLICADA" }),
        ],
        HOY,
      ),
    ).toEqual([]);
  });
});
