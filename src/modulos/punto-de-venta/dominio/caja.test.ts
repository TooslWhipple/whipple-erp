import { describe, expect, it } from "vitest";

import {
  LIMITE_DE_EFECTIVO_POR_OMISION,
  contarEfectivo,
  corteFinal,
  efectivoDisponible,
  esperadoPorForma,
  excedeElLimite,
  puedeAbrirCaja,
  puedeRetirar,
  repartirTurno,
  sugerenciaDeApertura,
  turnoAbiertoDe,
} from "./caja";
import { unMovimientoDeCaja, unaCaja, unaSesion } from "./fixtures";

const SESION = unaSesion();
const MOVIMIENTOS = [
  unMovimientoDeCaja({ id: "m1", monto: 800 }),
  unMovimientoDeCaja({ id: "m2", monto: 300, forma: "TARJETA" }),
  unMovimientoDeCaja({ id: "m3", tipo: "RETIRO", forma: undefined, monto: 500 }),
  unMovimientoDeCaja({ id: "m4", sesionId: "otra", monto: 9_000 }),
];

describe("efectivo de la caja", () => {
  it("fondo de 1 500, 800 en efectivo, 300 con tarjeta y un retiro de 500 dejan 1 800", () => {
    expect(efectivoDisponible(SESION, MOVIMIENTOS)).toBe(1_800);
    expect(esperadoPorForma(MOVIMIENTOS.slice(0, 3))).toEqual({
      EFECTIVO: 800,
      TRANSFERENCIA: 0,
      TARJETA: 300,
      CHEQUE: 0,
    });
  });

  it("un retiro de 2 000 o de cero se rechaza; uno igual al disponible pasa y un centavo más no", () => {
    expect(puedeRetirar(SESION, MOVIMIENTOS, 2_000)).toMatchObject({ valido: false });
    expect(puedeRetirar(SESION, MOVIMIENTOS, 0)).toEqual({
      valido: false,
      motivo: "El monto debe ser mayor que cero.",
    });
    expect(puedeRetirar(SESION, MOVIMIENTOS, 1_800)).toEqual({ valido: true });
    expect(puedeRetirar(SESION, MOVIMIENTOS, 1_800.01)).toMatchObject({ valido: false });
  });

  it("una sesión cerrada no admite retiros", () => {
    expect(puedeRetirar(unaSesion({ estado: "CERRADA" }), MOVIMIENTOS, 10)).toMatchObject(
      { valido: false },
    );
  });

  it("una caja con 20 500 y límite de 20 000 excede el límite", () => {
    expect(LIMITE_DE_EFECTIVO_POR_OMISION).toBe(20_000);
    expect(excedeElLimite(unaCaja(), 20_500)).toBe(true);
    expect(excedeElLimite(unaCaja(), 20_000)).toBe(false);
  });
});

describe("apertura", () => {
  const abierta = unaSesion({ cajaId: "caja-1", cajeroId: "usr-019" });

  it("una caja sin usuario y sin turno abierto la abre cualquiera", () => {
    expect(puedeAbrirCaja(unaCaja({ id: "caja-2" }), [abierta], "usr-020")).toEqual({
      valido: true,
    });
  });

  it("rechaza la caja con turno abierto, la de otra persona y al cajero con otra abierta", () => {
    expect(puedeAbrirCaja(unaCaja(), [abierta], "usr-020")).toEqual({
      valido: false,
      motivo: "La caja ya tiene un turno abierto.",
    });
    expect(
      puedeAbrirCaja(unaCaja({ id: "caja-2", usuarioId: "usr-019" }), [], "usr-020"),
    ).toEqual({ valido: false, motivo: "Esta caja está asignada a otra persona." });
    expect(puedeAbrirCaja(unaCaja({ id: "caja-2" }), [abierta], "usr-019")).toMatchObject(
      {
        valido: false,
      },
    );
    expect(
      puedeAbrirCaja(unaCaja(), [{ ...abierta, estado: "CERRADA" }], "usr-019"),
    ).toEqual({ valido: true });
  });
});

describe("conteo y corte", () => {
  it("3 billetes de 500 y 2 monedas de 10 son 1 520; 10 dólares a 17.6 suman 176", () => {
    expect(contarEfectivo({ piezas: { "500": 3, "10": 2 }, dolares: 0 }, 17.6)).toBe(
      1_520,
    );
    expect(contarEfectivo({ piezas: {}, dolares: 10 }, 17.6)).toBe(176);
    expect(contarEfectivo({ piezas: { "0.5": 3 }, dolares: 0 }, 17.6)).toBe(1.5);
  });

  it("con lo contado igual a lo esperado la diferencia es 0, y con 50 de menos es −50", () => {
    const exacto = corteFinal(SESION, MOVIMIENTOS, {
      piezas: { "1000": 1, "500": 1, "100": 3 },
      dolares: 0,
    });
    expect(exacto).toMatchObject({ esperado: 1_800, contado: 1_800, diferencia: 0 });
    const corto = corteFinal(
      SESION,
      MOVIMIENTOS,
      { piezas: { "1000": 1, "500": 1, "100": 2, "50": 1 }, dolares: 0 },
      "Faltó un billete",
    );
    expect(corto).toMatchObject({
      contado: 1_750,
      diferencia: -50,
      notas: "Faltó un billete",
    });
  });

  it("el conteo en ceros da todo el esperado como faltante", () => {
    expect(corteFinal(SESION, [], { piezas: {}, dolares: 0 }).diferencia).toBe(-1_500);
  });
});

describe("turno de un cajero", () => {
  const cerrado = unaSesion({ id: "s1", cajeroId: "usr-019", estado: "CERRADA" });
  const ajeno = unaSesion({ id: "s2", cajeroId: "usr-020" });
  const propio = unaSesion({ id: "s3", cajeroId: "usr-019", sucursalId: "suc-002" });

  it("es el abierto y suyo, en la sucursal que sea; ni uno cerrado ni el de otra persona", () => {
    expect(turnoAbiertoDe([cerrado, ajeno, propio], "usr-019")).toBe(propio);
    expect(turnoAbiertoDe([cerrado, ajeno], "usr-019")).toBeUndefined();
  });

  it("vende solo en su sucursal; con otra o con «Todas» queda aparte", () => {
    expect(repartirTurno(propio, "suc-002")).toEqual({
      sesion: propio,
      turnoEnOtraSucursal: undefined,
    });
    for (const activa of ["suc-001", null]) {
      expect(repartirTurno(propio, activa)).toEqual({
        sesion: undefined,
        turnoEnOtraSucursal: propio,
      });
    }
    expect(repartirTurno(undefined, null)).toEqual({
      sesion: undefined,
      turnoEnOtraSucursal: undefined,
    });
  });
});

describe("sugerencia de apertura", () => {
  const vieja = unaSesion({
    cajaId: "caja-1",
    fondoInicial: 2_000,
    tipoCambio: 17.2,
    abiertaEn: "2026-12-04T08:00:00-06:00",
  });
  const reciente = unaSesion({
    cajaId: "caja-2",
    fondoInicial: 900,
    tipoCambio: 17.6,
    abiertaEn: "2026-12-07T08:00:00-06:00",
  });

  it("toma el fondo de la propia caja y la paridad del turno más reciente", () => {
    expect(sugerenciaDeApertura("caja-1", [vieja, reciente], 18.5)).toEqual({
      fondoInicial: 2_000,
      tipoCambio: 17.6,
    });
  });

  it("una caja nueva sugiere 1 500; sin turnos, la paridad por omisión", () => {
    expect(sugerenciaDeApertura("caja-9", [vieja, reciente], 18.5)).toEqual({
      fondoInicial: 1_500,
      tipoCambio: 17.6,
    });
    expect(sugerenciaDeApertura("caja-9", [], 18.5).tipoCambio).toBe(18.5);
  });
});
