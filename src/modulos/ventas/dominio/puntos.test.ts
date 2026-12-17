import { describe, expect, it } from "vitest";

import {
  errorDeCanje,
  errorDeReglaDePuntos,
  fechaDeCaducidad,
  movimientosDeCaducidad,
  puntosGanados,
  repartirCanje,
  saldoVigente,
  saldosPorLote,
  valorDeCanje,
  type MovimientoDePuntos,
} from "./puntos";

const MOMENTO = "2026-12-01T09:00:00-06:00";
const HOY = "2026-12-07";
const REGLA = { pesosPorBloque: 50, puntosPorBloque: 1, valorDelPunto: 1 };

function unMovimiento(parcial: Partial<MovimientoDePuntos> = {}): MovimientoDePuntos {
  return {
    id: "pts-1",
    clienteId: "cli-1",
    tipo: "ACUMULAR",
    puntos: 10,
    anioDeLote: 2026,
    fecha: "2026-06-01",
    referencia: "Factura A-1",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...parcial,
  };
}

/** Lote de 10 del año anterior y lote de 10 del año en curso. */
const DOS_LOTES = [
  unMovimiento({ id: "pts-1", anioDeLote: 2025, fecha: "2025-06-01" }),
  unMovimiento({ id: "pts-2", anioDeLote: 2026 }),
];

describe("acumulación", () => {
  it("$199 con $50 por punto da 3 puntos y $49 da 0", () => {
    expect(puntosGanados(199, REGLA)).toBe(3);
    expect(puntosGanados(49, REGLA)).toBe(0);
    expect(puntosGanados(1_000, REGLA)).toBe(20);
  });

  it("el valor al canjear usa el valor del punto", () => {
    expect(valorDeCanje(5, { valorDelPunto: 1.5 })).toBe(7.5);
  });

  it("la regla exige enteros positivos y un valor mayor que cero", () => {
    expect(errorDeReglaDePuntos(REGLA)).toBeNull();
    expect(errorDeReglaDePuntos({ ...REGLA, pesosPorBloque: 0 })).toMatch(/pesos/);
    expect(errorDeReglaDePuntos({ ...REGLA, puntosPorBloque: 1.5 })).toMatch(/puntos/);
    expect(errorDeReglaDePuntos({ ...REGLA, valorDelPunto: 0 })).toMatch(/valor/);
  });
});

describe("saldo por lote", () => {
  it("el saldo vigente no cuenta el lote del año anterior aunque no haya CADUCAR", () => {
    expect(saldosPorLote(DOS_LOTES, "cli-1")).toEqual([
      { anioDeLote: 2025, saldo: 10 },
      { anioDeLote: 2026, saldo: 10 },
    ]);
    expect(saldoVigente(DOS_LOTES, "cli-1", HOY)).toBe(10);
  });

  it("un canje de 15 con lotes de 10 y 10 consume solo del vigente y falla por más de lo disponible", () => {
    expect(repartirCanje(DOS_LOTES, "cli-1", 5, HOY)).toEqual([
      { anioDeLote: 2026, saldo: 5 },
    ]);
    expect(errorDeCanje(15, saldoVigente(DOS_LOTES, "cli-1", HOY))).toMatch(/10 puntos/);
  });

  it("el canje rechaza cero, negativos y decimales", () => {
    expect(errorDeCanje(0, 10)).toMatch(/entero/);
    expect(errorDeCanje(-1, 10)).toMatch(/entero/);
    expect(errorDeCanje(1.5, 10)).toMatch(/entero/);
    expect(errorDeCanje(10, 10)).toBeNull();
  });

  it("el canje cruza lotes vigentes del más viejo al más nuevo", () => {
    const futuros = [
      unMovimiento({ id: "pts-1", anioDeLote: 2026, puntos: 4 }),
      unMovimiento({ id: "pts-2", anioDeLote: 2027, puntos: 10 }),
    ];
    expect(repartirCanje(futuros, "cli-1", 6, HOY)).toEqual([
      { anioDeLote: 2026, saldo: 4 },
      { anioDeLote: 2027, saldo: 2 },
    ]);
  });
});

describe("caducidad", () => {
  it("2026-12-31 es la fecha de caducidad del lote 2026", () => {
    expect(fechaDeCaducidad(2026)).toBe("2026-12-31");
  });

  it("propone un CADUCAR por el lote anterior con saldo y es idempotente", () => {
    const propuestos = movimientosDeCaducidad(DOS_LOTES, HOY);
    expect(propuestos).toEqual([
      expect.objectContaining({
        clienteId: "cli-1",
        tipo: "CADUCAR",
        puntos: 10,
        anioDeLote: 2025,
        fecha: "2025-12-31",
      }),
    ]);
    const conCaducidad = [...DOS_LOTES, unMovimiento({ id: "pts-3", ...propuestos[0] })];
    expect(movimientosDeCaducidad(conCaducidad, HOY)).toEqual([]);
  });
});
