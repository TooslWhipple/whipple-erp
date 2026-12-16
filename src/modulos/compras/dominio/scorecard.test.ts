import { describe, expect, it } from "vitest";

import { indiceDeDanos, type DanoDeMercancia } from "@/modulos/inventario";

import { unaOrden, unSeguimiento } from "./fixtures-abasto";
import {
  TOLERANCIA_DE_MERMA,
  calcularScorecard,
  clasesDeProveedores,
  desgloseDeScorecard,
  mermaDe,
  nivelDeScore,
  ordenarScorecards,
  puntajeDelScore,
  type DatosDeScorecard,
} from "./scorecard";
import type { OrdenCompra, Recepcion } from "./tipos";

const HOY = "2026-12-07";
const DESDE = "2026-06-07";

function orden(id: string, cantidad: number, recibida: number, fecha = "2026-11-01") {
  const base = unaOrden({ id, fecha });
  return {
    ...base,
    partidas: [{ ...base.partidas[0], cantidad, cantidadRecibida: recibida }],
  } satisfies OrdenCompra;
}

function recepcion(ordenId: string, fecha: string): Recepcion {
  return {
    id: `rec-${ordenId}`,
    ordenId,
    almacenId: "alm-1",
    fecha,
    lineas: [{ partidaId: "p1", cantidad: 1 }],
    recibidoPor: "usr-1",
    sucursalId: "suc-001",
    creadoEn: `${fecha}T10:00:00`,
    actualizadoEn: `${fecha}T10:00:00`,
  };
}

function dano(cantidad: number): DanoDeMercancia {
  return {
    id: "dan-1",
    folio: "DAN-2026-0001",
    productoId: "prod-1",
    almacenId: "alm-1",
    cantidad,
    tipoDano: "ROTO",
    descripcion: "Roto",
    fecha: "2026-11-05",
    proveedorId: "prov-1",
    costoUnitario: 100,
    disposicion: "PENDIENTE_DE_EVALUAR",
    estatus: "POR_REALIZAR",
    registradoPor: "usr-1",
    adjuntos: [],
    sucursalId: "suc-001",
    creadoEn: "2026-11-05T10:00:00",
    actualizadoEn: "2026-11-05T10:00:00",
  };
}

function datos(parcial: Partial<DatosDeScorecard>): DatosDeScorecard {
  return {
    ordenes: [],
    recepciones: [],
    seguimientos: [],
    danos: [],
    llegadas: [],
    costos: new Map([["prod-1", 100]]),
    ...parcial,
  };
}

describe("puntaje y niveles", () => {
  it("puntualidad 1, cumplimiento 1, sin daños ni sobreprecio da 100; con puntualidad 0.5 da 80", () => {
    const perfecto = { puntualidad: 1, cumplimiento: 1, calidad: 1, precio: 1 };
    expect(puntajeDelScore(perfecto)).toBe(100);
    expect(puntajeDelScore({ ...perfecto, puntualidad: 0.5 })).toBe(80);
    expect(nivelDeScore(80)).toBe("VERDE");
  });

  it("64 es ROJO, 65 AMARILLO y 79.6 se redondea a 80 y es VERDE", () => {
    expect(nivelDeScore(64)).toBe("ROJO");
    expect(nivelDeScore(65)).toBe("AMARILLO");
    const casi = puntajeDelScore({
      puntualidad: 0.49,
      cumplimiento: 1,
      calidad: 1,
      precio: 1,
    });
    expect(casi).toBe(80);
    expect(nivelDeScore(casi)).toBe("VERDE");
  });

  it("compras de 700, 200 y 100 dan clases A, B y C", () => {
    const clases = clasesDeProveedores([
      { proveedorId: "c", total: 100 },
      { proveedorId: "a", total: 700 },
      { proveedorId: "b", total: 200 },
    ]);
    expect([clases.get("a"), clases.get("b"), clases.get("c")]).toEqual(["A", "B", "C"]);
  });

  it("ordena de mayor a menor puntaje", () => {
    expect(
      ordenarScorecards([
        { proveedorId: "a", score: 60 },
        { proveedorId: "b", score: 90 },
      ]).map((s) => s.proveedorId),
    ).toEqual(["b", "a"]);
  });
});

describe("scorecard de un proveedor", () => {
  it("100 pedidas, 97 recibidas y 2 dañadas: cumplimiento 0.97, daños 0.0206 y merma 0.05 con alerta", () => {
    const recibidaParcial = orden("ord-1", 100, 97);
    const scorecard = calcularScorecard(
      "prov-1",
      datos({
        ordenes: [recibidaParcial],
        seguimientos: [
          unSeguimiento({ ordenId: "ord-1", fechaComprometida: "2026-11-10" }),
        ],
        danos: [dano(2)],
      }),
      "A",
      DESDE,
      HOY,
      HOY,
    );
    expect(scorecard?.cumplimiento).toBeCloseTo(0.97, 4);
    expect(scorecard?.tasaDeDanos).toBeCloseTo(0.0206, 4);
    expect(scorecard?.merma).toBeCloseTo(0.05, 4);
    expect(mermaDe(0.97, 2 / 97)).toBeGreaterThan(TOLERANCIA_DE_MERMA);
    expect(scorecard?.alertas.some((a) => a.startsWith("Merma"))).toBe(true);
  });

  it("una vencida sin recibir cuenta como tarde y una orden futura no entra", () => {
    const puntual = orden("ord-1", 10, 10);
    const vencida = orden("ord-2", 10, 0);
    const futura = orden("ord-3", 10, 0);
    const scorecard = calcularScorecard(
      "prov-1",
      datos({
        ordenes: [puntual, vencida, futura],
        recepciones: [recepcion("ord-1", "2026-11-05")],
        seguimientos: [
          unSeguimiento({ ordenId: "ord-1", fechaComprometida: "2026-11-10" }),
          unSeguimiento({ ordenId: "ord-2", fechaComprometida: "2026-11-20" }),
          unSeguimiento({ ordenId: "ord-3", fechaComprometida: "2026-12-20" }),
        ],
      }),
      "A",
      DESDE,
      HOY,
      HOY,
    );
    expect(scorecard).toMatchObject({ ordenes: 2, puntualidad: 0.5, piezasPedidas: 20 });
  });

  it("un proveedor con solo órdenes futuras da null", () => {
    expect(
      calcularScorecard(
        "prov-1",
        datos({
          ordenes: [orden("ord-3", 10, 0)],
          seguimientos: [
            unSeguimiento({ ordenId: "ord-3", fechaComprometida: "2026-12-20" }),
          ],
        }),
        "C",
        DESDE,
        HOY,
        HOY,
      ),
    ).toBeNull();
  });

  it("con órdenes vencidas y cero piezas recibidas la tasa de daños es null y el puntaje reescala sin dividir entre cero", () => {
    const scorecard = calcularScorecard(
      "prov-1",
      datos({
        ordenes: [orden("ord-2", 10, 0)],
        seguimientos: [
          unSeguimiento({ ordenId: "ord-2", fechaComprometida: "2026-11-20" }),
        ],
        danos: [dano(3)],
      }),
      "B",
      DESDE,
      HOY,
      HOY,
    );
    expect(scorecard?.tasaDeDanos).toBeNull();
    expect(scorecard?.merma).toBe(1);
    // Puntualidad 0, cumplimiento 0 y precio 1 (sin sobreprecio): 10 / (40 + 30 + 10).
    expect(scorecard?.score).toBe(13);
    expect(Number.isFinite(scorecard?.score)).toBe(true);
  });

  it("el desglose suma las piezas del scorecard y atribuye los daños por producto y fecha", () => {
    const d = datos({
      ordenes: [orden("ord-1", 100, 97)],
      seguimientos: [
        unSeguimiento({ ordenId: "ord-1", fechaComprometida: "2026-11-10" }),
      ],
      danos: [dano(2)],
    });
    const filas = desgloseDeScorecard("prov-1", d, DESDE, HOY, HOY);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      piezasPedidas: 100,
      piezasRecibidas: 97,
      piezasDanadas: 2,
    });
    expect(filas[0].merma).toBeCloseTo(0.05, 4);
  });

  it("las piezas dañadas del desglose no pasan de las del índice de daños del periodo", () => {
    const d = datos({
      ordenes: [orden("ord-1", 100, 97), orden("ord-2", 50, 50, "2026-11-20")],
      seguimientos: [
        unSeguimiento({ ordenId: "ord-1", fechaComprometida: "2026-11-10" }),
        unSeguimiento({ ordenId: "ord-2", fechaComprometida: "2026-11-25" }),
      ],
      danos: [
        dano(2),
        { ...dano(3), id: "dan-2", fecha: "2026-11-22" },
        { ...dano(5), id: "dan-3", estatus: "CANCELADA" },
        { ...dano(7), id: "dan-4", fecha: "2026-05-01" },
        { ...dano(11), id: "dan-5", proveedorId: "prov-2" },
        { ...dano(13), id: "dan-6", fecha: "2026-10-01" },
      ],
    });
    const filas = desgloseDeScorecard("prov-1", d, DESDE, HOY, HOY);
    const delDesglose = filas.reduce((suma, fila) => suma + fila.piezasDanadas, 0);
    const delIndice = indiceDeDanos(d.danos, "prov-1", DESDE, HOY).piezas;
    expect(delDesglose).toBe(5);
    expect(delIndice).toBe(18);
    expect(delDesglose).toBeLessThanOrEqual(delIndice);
  });
});
