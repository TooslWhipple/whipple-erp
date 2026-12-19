import { describe, expect, it } from "vitest";

import type { DepositoBancario } from "./conciliacion";
import {
  depositosSinIdentificarAntiguos,
  indicadoresDeConciliacion,
} from "./indicadores-pagos";

const HOY = "2026-12-15";

type Deposito = Pick<
  DepositoBancario,
  | "fechaOperacion"
  | "estado"
  | "metodoIdentificacion"
  | "monto"
  | "recibidoEn"
  | "aplicadoEn"
>;

function deposito(extra: Partial<Deposito>): Deposito {
  return {
    fechaOperacion: "2026-12-10",
    estado: "APLICADO",
    metodoIdentificacion: "CLABE",
    monto: 1_000,
    recibidoEn: "2026-12-10T10:00:00",
    aplicadoEn: "2026-12-10T10:04:00",
    ...extra,
  };
}

describe("indicadoresDeConciliacion", () => {
  it("de 10 depósitos con 7 por CLABE, 1 a mano y 2 sin identificar, 70% es automático", () => {
    const depositos = [
      ...Array.from({ length: 7 }, () => deposito({})),
      deposito({ metodoIdentificacion: "MANUAL", aplicadoEn: "2026-12-10T10:20:00" }),
      ...Array.from({ length: 2 }, () =>
        deposito({
          estado: "SIN_IDENTIFICAR",
          metodoIdentificacion: undefined,
          aplicadoEn: undefined,
          monto: 250,
        }),
      ),
    ];
    const indicadores = indicadoresDeConciliacion(depositos, HOY);
    expect(indicadores.recibidos).toBe(10);
    expect(indicadores.porcentajeAutomatico).toBeCloseTo(0.7, 5);
    expect(indicadores.sinIdentificar).toBe(2);
    expect(indicadores.montoSinIdentificar).toBe(500);
    expect(indicadores.minutosMediosDeAplicacion).toBe(6);
  });

  it("fuera de los últimos 30 días no cuenta y sin aplicados el tiempo es cero", () => {
    const indicadores = indicadoresDeConciliacion(
      [
        deposito({ fechaOperacion: "2026-11-15" }),
        deposito({ estado: "RECIBIDO", aplicadoEn: undefined }),
      ],
      HOY,
    );
    expect(indicadores.recibidos).toBe(1);
    expect(indicadores.porcentajeAutomatico).toBe(0);
    expect(indicadores.minutosMediosDeAplicacion).toBe(0);
  });
});

describe("depositosSinIdentificarAntiguos", () => {
  it("uno de hace 5 días es URGENTE, uno de hace 3 ATENCION y uno de hace 1 día no se reporta", () => {
    const antiguos = depositosSinIdentificarAntiguos(
      [
        deposito({ estado: "SIN_IDENTIFICAR", fechaOperacion: "2026-12-10" }),
        deposito({ estado: "SIN_IDENTIFICAR", fechaOperacion: "2026-12-12" }),
        deposito({ estado: "SIN_IDENTIFICAR", fechaOperacion: "2026-12-14" }),
        deposito({ fechaOperacion: "2026-12-01" }),
      ],
      HOY,
    );
    expect(antiguos.map(({ dias, severidad }) => [dias, severidad])).toEqual([
      [5, "URGENTE"],
      [3, "ATENCION"],
    ]);
  });
});
