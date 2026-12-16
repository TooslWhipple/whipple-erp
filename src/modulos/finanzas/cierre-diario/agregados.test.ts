import { describe, expect, it } from "vitest";

import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";

import type { CierreDiario } from "../dominio/cierres";
import type { Pago } from "../dominio/tipos";
import { filtrarCierres, tarjetasDelDia, tonoDeDiferencia } from "./agregados";

const FECHA = "2026-12-14";
const NOMBRES = new Map([
  ["usr-003", "Rosa Elena Garza"],
  ["usr-004", "Daniel Ortiz"],
]);

type PagoDelDia = Pick<Pago, "tipo" | "registradoPor" | "fecha" | "metodo" | "monto">;

const PAGOS: PagoDelDia[] = [
  {
    tipo: "COBRO",
    registradoPor: "usr-003",
    fecha: FECHA,
    metodo: "EFECTIVO",
    monto: 1_000,
  },
  {
    tipo: "COBRO",
    registradoPor: "usr-003",
    fecha: FECHA,
    metodo: "TARJETA",
    monto: 500,
  },
  {
    tipo: "COBRO",
    registradoPor: "usr-004",
    fecha: FECHA,
    metodo: "EFECTIVO",
    monto: 200,
  },
  {
    tipo: "COBRO",
    registradoPor: USUARIO_SISTEMA,
    fecha: FECHA,
    metodo: "TRANSFERENCIA",
    monto: 900,
  },
];

function cierre(asesorId: string, fecha: string, entregado: number): CierreDiario {
  return {
    id: `cie-${asesorId}-${fecha}`,
    sucursalId: "suc-001",
    asesorId,
    fecha,
    esperado: { TRANSFERENCIA: 0, CHEQUE: 0, EFECTIVO: 1_000, TARJETA: 500, OTRO: 0 },
    efectivoEntregado: entregado,
    diferencia: entregado - 1_000,
    estado: "CERRADO",
    cerradoPor: asesorId,
    cerradoEn: `${fecha}T19:00:00`,
    creadoEn: `${fecha}T19:00:00`,
    actualizadoEn: `${fecha}T19:00:00`,
  };
}

describe("tarjetasDelDia", () => {
  it("trae a cada asesor con sus totales por método y su diferencia; el sistema no tiene tarjeta", () => {
    const tarjetas = tarjetasDelDia(
      PAGOS,
      [cierre("usr-003", FECHA, 950)],
      FECHA,
      NOMBRES,
    );
    expect(tarjetas.map((t) => t.asesorId)).toEqual(["usr-004", "usr-003"]);
    const [daniel, rosa] = tarjetas;
    expect(rosa.esperado.EFECTIVO).toBe(1_000);
    expect(rosa.esperado.TARJETA).toBe(500);
    expect(rosa.total).toBe(1_500);
    expect(rosa.estado).toBe("CERRADO");
    expect(rosa.diferencia).toBe(-50);
    expect(daniel.estado).toBe("ABIERTO");
    expect(daniel.diferencia).toBeUndefined();
  });

  it("un día sin cobros no genera tarjeta", () => {
    expect(tarjetasDelDia(PAGOS, [], "2026-12-13", NOMBRES)).toEqual([]);
  });
});

describe("filtrarCierres", () => {
  it("filtra por asesor y por estado, del más reciente al más antiguo", () => {
    const cierres = [
      cierre("usr-003", "2026-12-10", 1_000),
      cierre("usr-003", "2026-12-12", 1_000),
      { ...cierre("usr-004", "2026-12-11", 1_000) },
    ];
    expect(filtrarCierres(cierres, { asesorId: "usr-003" }).map((c) => c.fecha)).toEqual([
      "2026-12-12",
      "2026-12-10",
    ]);
    expect(filtrarCierres(cierres, { estado: "DEPOSITADO" })).toEqual([]);
    expect(tonoDeDiferencia(-50)).toBe("rojo");
    expect(tonoDeDiferencia(0)).toBe("verde");
  });
});
