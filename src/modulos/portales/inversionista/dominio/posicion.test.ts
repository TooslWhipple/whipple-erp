import { describe, expect, it } from "vitest";

import {
  aportadoAcumuladoPorTrimestre,
  corteDeTrimestre,
  estadoDeCuentaTrimestral,
  filtrarMovimientos,
  formatoMultiplo,
  inicioDeTrimestre,
  posicionEnFondo,
  resumenDelInversionista,
  totalesDeMovimientos,
  trimestreDe,
  valorPorTrimestre,
} from "./posicion";
import { unCompromiso, unFondo, unMovimiento, unReporte, unosDatos } from "./fixtures";

/** Un inversionista con 600 000 de 3 000 000 aportados, en un fondo de valor neto 4 000 000. */
function datosDelFondo(distribuido = 0) {
  return unosDatos({
    compromisos: [unCompromiso({ montoComprometido: 1_000_000 })],
    movimientos: [
      unMovimiento({ id: "mvc-1", monto: 600_000, fecha: "2025-02-10" }),
      ...(distribuido > 0
        ? [
            unMovimiento({
              id: "mvc-2",
              tipo: "DISTRIBUCION",
              monto: distribuido,
              fecha: "2025-03-20",
            }),
          ]
        : []),
    ],
    reportes: [unReporte({ valorNeto: 4_000_000 })],
    aportadoDelFondo: { "fon-1": { "2025-T1": 3_000_000 } },
  });
}

describe("posición en un fondo", () => {
  it("lo que falta llamar es el compromiso menos lo aportado", () => {
    expect(posicionEnFondo("fon-1", datosDelFondo()).porLlamar).toBe(400_000);
  });

  it("nunca deja lo por llamar en negativo", () => {
    const datos = unosDatos({
      compromisos: [unCompromiso({ montoComprometido: 100_000 })],
      movimientos: [unMovimiento({ monto: 150_000 })],
    });
    expect(posicionEnFondo("fon-1", datos).porLlamar).toBe(0);
  });

  it("la participación es lo aportado entre lo aportado por todos, y su valor sale del último reporte", () => {
    const posicion = posicionEnFondo("fon-1", datosDelFondo());
    expect(posicion.participacion).toBeCloseTo(0.2);
    expect(posicion.valorParticipacion).toBe(800_000);
  });

  it("el múltiplo suma lo distribuido al valor y divide entre lo aportado", () => {
    expect(posicionEnFondo("fon-1", datosDelFondo(100_000)).multiplo).toBeCloseTo(1.5);
  });

  it("sin aportaciones el múltiplo es null", () => {
    const datos = unosDatos({ compromisos: [unCompromiso()] });
    expect(posicionEnFondo("fon-1", datos).multiplo).toBeNull();
  });

  it("un fondo sin aportaciones de nadie da participación 0, nunca NaN", () => {
    const datos = unosDatos({
      movimientos: [unMovimiento()],
      reportes: [unReporte()],
    });
    const posicion = posicionEnFondo("fon-1", datos);
    expect(posicion.participacion).toBe(0);
    expect(posicion.valorParticipacion).toBe(0);
  });

  it("un fondo sin reportes vale cero", () => {
    const datos = unosDatos({
      movimientos: [unMovimiento()],
      aportadoDelFondo: { "fon-1": { "2025-T1": 100_000 } },
    });
    expect(posicionEnFondo("fon-1", datos).valorParticipacion).toBe(0);
  });
});

describe("resumen del inversionista", () => {
  it("el múltiplo total sale de los totales, no del promedio de los fondos", () => {
    const datos = unosDatos({
      fondos: [unFondo({ id: "fon-1" }), unFondo({ id: "fon-2" })],
      compromisos: [
        unCompromiso({ id: "cpc-1", fondoId: "fon-1" }),
        unCompromiso({ id: "cpc-2", fondoId: "fon-2" }),
      ],
      movimientos: [
        unMovimiento({ id: "mvc-1", fondoId: "fon-1", monto: 100_000 }),
        unMovimiento({ id: "mvc-2", fondoId: "fon-2", monto: 300_000 }),
      ],
      reportes: [
        unReporte({ id: "rfo-1", fondoId: "fon-1", valorNeto: 120_000 }),
        unReporte({ id: "rfo-2", fondoId: "fon-2", valorNeto: 600_000 }),
      ],
      aportadoDelFondo: {
        "fon-1": { "2025-T1": 100_000 },
        "fon-2": { "2025-T1": 300_000 },
      },
    });
    const resumen = resumenDelInversionista(datos);
    expect(resumen.aportado).toBe(400_000);
    expect(resumen.valorActual).toBe(720_000);
    expect(resumen.multiplo).toBeCloseTo(1.8);
  });
});

describe("valor por trimestre y estado de cuenta", () => {
  const datos = unosDatos({
    movimientos: [
      unMovimiento({ id: "mvc-1", monto: 100_000, fecha: "2025-02-10" }),
      unMovimiento({ id: "mvc-2", monto: 100_000, fecha: "2025-05-10" }),
      unMovimiento({
        id: "mvc-3",
        tipo: "DISTRIBUCION",
        monto: 10_000,
        fecha: "2025-05-20",
      }),
    ],
    reportes: [
      unReporte({ id: "rfo-1", trimestre: "2025-T1", valorNeto: 200_000 }),
      unReporte({ id: "rfo-2", trimestre: "2025-T2", valorNeto: 500_000 }),
    ],
    aportadoDelFondo: { "fon-1": { "2025-T1": 200_000, "2025-T2": 400_000 } },
  });

  it("da un punto por trimestre con reporte, con las aportaciones acumuladas al corte", () => {
    expect(valorPorTrimestre("fon-1", datos)).toEqual([
      { trimestre: "2025-T1", valor: 100_000 },
      { trimestre: "2025-T2", valor: 250_000 },
    ]);
  });

  it("el estado de cuenta cuadra y el primer trimestre con reporte arranca en cero", () => {
    const primero = estadoDeCuentaTrimestral("fon-1", "2025-T1", datos);
    expect(primero.valorInicial).toBe(0);
    const segundo = estadoDeCuentaTrimestral("fon-1", "2025-T2", datos);
    expect(segundo.valorInicial).toBe(primero.valorFinal);
    expect(segundo.aportaciones).toBe(100_000);
    expect(segundo.distribuciones).toBe(10_000);
    expect(
      segundo.valorInicial +
        segundo.aportaciones -
        segundo.distribuciones +
        segundo.plusvalia,
    ).toBeCloseTo(segundo.valorFinal);
  });

  it("un trimestre sin movimientos deja la plusvalía sola", () => {
    const sin = unosDatos({
      movimientos: [unMovimiento({ monto: 100_000, fecha: "2025-02-10" })],
      reportes: [
        unReporte({ id: "rfo-1", trimestre: "2025-T1", valorNeto: 100_000 }),
        unReporte({ id: "rfo-2", trimestre: "2025-T2", valorNeto: 120_000 }),
      ],
      aportadoDelFondo: { "fon-1": { "2025-T1": 100_000, "2025-T2": 100_000 } },
    });
    const estado = estadoDeCuentaTrimestral("fon-1", "2025-T2", sin);
    expect(estado.aportaciones).toBe(0);
    expect(estado.plusvalia).toBe(20_000);
  });
});

describe("trimestres", () => {
  it("el 15 de mayo es T2 y el corte de 2026-T2 es el 30 de junio", () => {
    expect(trimestreDe("2026-05-15")).toBe("2026-T2");
    expect(corteDeTrimestre("2026-T2")).toBe("2026-06-30");
    expect(inicioDeTrimestre("2026-T4")).toBe("2026-10-01");
  });

  it("acumula lo aportado sin huecos hasta el trimestre de hoy", () => {
    const aportaciones = [
      unMovimiento({ id: "mvc-1", monto: 100, fecha: "2025-02-10" }),
      unMovimiento({ id: "mvc-2", monto: 50, fecha: "2025-11-10" }),
      unMovimiento({ id: "mvc-3", monto: 70, fecha: "2025-12-20" }),
    ];
    expect(aportadoAcumuladoPorTrimestre(aportaciones, "2025-11-30")).toEqual({
      "2025-T1": 100,
      "2025-T2": 100,
      "2025-T3": 100,
      "2025-T4": 150,
    });
    expect(aportadoAcumuladoPorTrimestre([], "2025-11-30")).toEqual({});
  });
});

describe("formato, filtro y totales", () => {
  it("el múltiplo se muestra con dos decimales y una x", () => {
    expect(formatoMultiplo(1.5)).toBe("1.50x");
    expect(formatoMultiplo(null)).toBe("—");
  });

  it("filtrar distribuciones de un fondo deja solo esas, ordenadas, y los totales suman lo filtrado", () => {
    const movimientos = [
      unMovimiento({ id: "mvc-1", tipo: "DISTRIBUCION", monto: 10, fecha: "2025-03-01" }),
      unMovimiento({ id: "mvc-2", tipo: "APORTACION", monto: 500, fecha: "2025-03-05" }),
      unMovimiento({ id: "mvc-3", tipo: "DISTRIBUCION", monto: 30, fecha: "2025-06-01" }),
      unMovimiento({
        id: "mvc-4",
        fondoId: "fon-2",
        tipo: "DISTRIBUCION",
        monto: 99,
        fecha: "2025-07-01",
      }),
    ];
    const filtrados = filtrarMovimientos(movimientos, {
      tipo: "DISTRIBUCION",
      fondoId: "fon-1",
    });
    expect(filtrados.map((m) => m.id)).toEqual(["mvc-3", "mvc-1"]);
    expect(totalesDeMovimientos(filtrados)).toEqual({
      aportaciones: 0,
      distribuciones: 40,
    });
  });
});
