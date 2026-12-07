import { describe, expect, it } from "vitest";

import { crearContratoObra, crearCorte } from "../dominio/fixtures";
import {
  conteoCortes,
  contratosCapturables,
  eventosDeCorte,
  filasCortes,
  filtrarCortes,
  resumenCaptura,
  semanasCapturables,
  volumenesDeCorte,
} from "./cortes";

// Contrato del lunes 2026-01-05 al viernes 2026-01-30: cuatro semanas.
const contrato = crearContratoObra({ inicioPlan: "2026-01-05", finPlan: "2026-01-30" });
const usuarios = [
  { id: "usr-008", nombre: "Residente" },
  { id: "usr-007", nombre: "Control" },
];

describe("semanasCapturables", () => {
  it("ofrece desde la semana de inicio hasta la semana en curso, sin las de corte vivo", () => {
    const cortes = [crearCorte({ semana: "2026-01-05" })];
    // Jueves 2026-01-22: la semana en curso es la del 2026-01-19.
    expect(semanasCapturables(contrato, cortes, "2026-01-22")).toEqual([
      "2026-01-12",
      "2026-01-19",
    ]);
  });

  it("una semana con corte rechazado vuelve a ofrecerse", () => {
    const cortes = [crearCorte({ semana: "2026-01-05", estado: "RECHAZADO" })];
    expect(semanasCapturables(contrato, cortes, "2026-01-08")).toEqual(["2026-01-05"]);
  });

  it("llega a la semana del fin planeado cuando es anterior a la en curso", () => {
    const completo = [
      crearCorte({
        id: "a",
        semana: "2026-01-05",
        volumenes: [{ conceptoId: "c-1", volumen: 25 }],
      }),
      crearCorte({
        id: "b",
        semana: "2026-01-12",
        volumenes: [{ conceptoId: "c-1", volumen: 25 }],
      }),
      crearCorte({
        id: "c",
        semana: "2026-01-19",
        volumenes: [{ conceptoId: "c-1", volumen: 25 }],
      }),
    ];
    // Con el contrato al 100% no se ofrece nada después del fin planeado.
    const alCien = [
      ...completo,
      crearCorte({
        id: "d",
        semana: "2026-01-26",
        volumenes: [{ conceptoId: "c-1", volumen: 25 }],
      }),
    ];
    expect(semanasCapturables(contrato, alCien, "2026-02-18")).toEqual([]);
    // Sin la última semana: se ofrece la del fin planeado y, como el avance es
    // menor que 0.999, también las posteriores hasta la en curso.
    expect(semanasCapturables(contrato, completo, "2026-02-18")).toEqual([
      "2026-01-26",
      "2026-02-02",
      "2026-02-09",
      "2026-02-16",
    ]);
  });

  it("pasado el fin planeado, un contrato terminado solo ofrece las semanas del plan que falten", () => {
    const terminado = [
      crearCorte({
        id: "a",
        semana: "2026-01-12",
        volumenes: [{ conceptoId: "c-1", volumen: 100 }],
      }),
    ];
    expect(semanasCapturables(contrato, terminado, "2026-02-18")).toEqual([
      "2026-01-05",
      "2026-01-19",
      "2026-01-26",
    ]);
  });

  it("un contrato que no ha iniciado no ofrece semanas", () => {
    expect(semanasCapturables(contrato, [], "2026-01-01")).toEqual([]);
    expect(contratosCapturables([contrato], [], "2026-01-01")).toEqual([]);
    expect(contratosCapturables([contrato], [], "2026-01-06")).toEqual([contrato]);
  });
});

describe("resumenCaptura", () => {
  it("da lo disponible sin contar cortes rechazados", () => {
    const cortes = [
      crearCorte({ id: "v", volumenes: [{ conceptoId: "c-1", volumen: 30 }] }),
      crearCorte({
        id: "p",
        semana: "2026-01-12",
        estado: "FIRMADO_SUPERVISOR",
        volumenes: [{ conceptoId: "c-1", volumen: 10 }],
      }),
      crearCorte({
        id: "r",
        semana: "2026-01-19",
        estado: "RECHAZADO",
        volumenes: [{ conceptoId: "c-1", volumen: 50 }],
      }),
    ];
    const resumen = resumenCaptura(contrato, cortes, { "c-1": "5" });
    expect(resumen.filas[0]).toMatchObject({
      anterior: 40,
      disponible: 60,
      semana: 5,
      nuevoAcumulado: 45,
      avance: 0.45,
    });
    expect(resumen.importe).toBe(5_000);
    expect(resumen.avanceNuevo).toBeCloseTo(0.45);
  });

  it("un texto vacío o que no es número cuenta como cero", () => {
    expect(resumenCaptura(contrato, [], { "c-1": "abc" }).filas[0].semana).toBe(0);
    expect(resumenCaptura(contrato, [], {}).importe).toBe(0);
  });
});

describe("tabla y detalle de cortes", () => {
  const cortes = [
    crearCorte({ id: "a" }),
    crearCorte({ id: "b", semana: "2026-01-12", estado: "FIRMADO_SUPERVISOR" }),
    crearCorte({
      id: "c",
      semana: "2026-01-19",
      estado: "RECHAZADO",
      comentario: "No cuadra",
    }),
  ];

  it("filtra por estado y por contrato, y cuenta por filtro", () => {
    expect(filtrarCortes(cortes, "POR_VALIDAR").map((c) => c.id)).toEqual(["b"]);
    expect(filtrarCortes(cortes, "TODOS", "co-9")).toEqual([]);
    expect(conteoCortes(cortes)).toEqual({
      TODOS: 3,
      POR_VALIDAR: 1,
      VALIDADOS: 1,
      RECHAZADOS: 1,
    });
  });

  it("las filas van de la semana más reciente a la más antigua, con importe y nombres", () => {
    const filas = filasCortes(cortes, [contrato], usuarios);
    expect(filas.map((f) => f.corte.id)).toEqual(["c", "b", "a"]);
    expect(filas[2]).toMatchObject({
      importe: 10_000,
      avanceSemana: 0.1,
      capturo: "Residente",
      valido: "Control",
    });
  });

  it("el detalle da el volumen de la semana contra el acumulado vivo", () => {
    expect(volumenesDeCorte(cortes[1], contrato, cortes)[0]).toMatchObject({
      semana: 10,
      acumulado: 20,
    });
  });

  it("el historial de firmas dice quién capturó y quién resolvió", () => {
    expect(eventosDeCorte(cortes[0], usuarios).map((e) => e.titulo)).toEqual([
      "Residente capturó y firmó",
      "Control validó",
    ]);
    expect(eventosDeCorte(cortes[2], usuarios)[1]).toMatchObject({
      titulo: "Control rechazó",
      detalle: "No cuadra",
      tono: "rojo",
    });
  });
});
