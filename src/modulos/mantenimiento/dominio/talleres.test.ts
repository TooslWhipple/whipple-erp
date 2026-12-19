import { describe, expect, it } from "vitest";

import { crearActivo, crearIngreso, crearOrden, crearSede, crearTipo } from "./fixtures";
import {
  cilindros,
  darSalida,
  entradasPorSemana,
  errorAlAbrirOrden,
  errorAlDarSalida,
  errorAlDiagnosticar,
  errorAlIngresar,
  filasDeTaller,
  ingresar,
  resumenDeTaller,
  semaforo,
  tarifaDeActivo,
  ultimoAlmacen,
  vencimientos,
} from "./talleres";

const HOY = "2026-12-13";
const TALLER = crearSede();
const ALMACEN = crearSede({
  id: "sed-a",
  nombre: "Almacén A",
  tipo: "ALMACEN",
  zona: "Sur",
});

describe("transiciones de un activo en taller", () => {
  it("solo se ingresa un activo disponible u operando, a un taller y con motivo", () => {
    expect(errorAlIngresar(crearActivo(), TALLER, "Falla")).toBeNull();
    expect(
      errorAlIngresar(crearActivo({ estatus: "OPERANDO" }), TALLER, "Falla"),
    ).toBeNull();
    for (const estatus of ["POR_DIAGNOSTICAR", "DIAGNOSTICADO", "EN_TALLER"] as const) {
      expect(errorAlIngresar(crearActivo({ estatus }), TALLER, "Falla")).toMatch(
        /ya está en un taller/,
      );
    }
    expect(errorAlIngresar(crearActivo(), ALMACEN, "Falla")).toMatch(/Elige un taller/);
    expect(errorAlIngresar(crearActivo(), TALLER, " ")).toMatch(/motivo/);
  });

  it("al ingresar queda por diagnosticar en la sede, con su movimiento", () => {
    const { activo, ingreso } = ingresar(crearActivo(), TALLER, HOY, " Falla ");
    expect(activo.estatus).toBe("POR_DIAGNOSTICAR");
    expect(activo.ubicacion).toEqual({ tipo: "TALLER", id: "sed-t", nombre: "Taller T" });
    expect(activo.movimientos.at(-1)).toMatchObject({
      fecha: HOY,
      de: { tipo: "ALMACEN", id: "sed-a" },
      a: { tipo: "TALLER", id: "sed-t" },
    });
    expect(ingreso).toEqual({
      activoId: "act-1",
      sedeId: "sed-t",
      fechaEntrada: HOY,
      motivo: "Falla",
    });
  });

  it("diagnosticar y abrir orden piden el estatus anterior del flujo", () => {
    expect(
      errorAlDiagnosticar(crearActivo({ estatus: "POR_DIAGNOSTICAR" }), "Bomba"),
    ).toBeNull();
    expect(errorAlDiagnosticar(crearActivo({ estatus: "POR_DIAGNOSTICAR" }), "")).toMatch(
      /diagnóstico/,
    );
    expect(errorAlDiagnosticar(crearActivo(), "Bomba")).toMatch(
      /no está por diagnosticar/,
    );
    expect(errorAlAbrirOrden(crearActivo({ estatus: "DIAGNOSTICADO" }))).toBeNull();
    expect(errorAlAbrirOrden(crearActivo({ estatus: "POR_DIAGNOSTICAR" }))).toMatch(
      /Diagnostica/,
    );
  });

  it("la salida exige estar diagnosticado, sin orden abierta y con almacén destino", () => {
    const enTaller = crearActivo({ estatus: "EN_TALLER" });
    expect(errorAlDarSalida(enTaller, [], ALMACEN)).toBeNull();
    expect(
      errorAlDarSalida(
        enTaller,
        [crearOrden({ activoId: "act-1", estatus: "EN_PROCESO" })],
        ALMACEN,
      ),
    ).toMatch(/orden abierta/);
    expect(
      errorAlDarSalida(
        enTaller,
        [crearOrden({ activoId: "act-1", estatus: "FINALIZADA" })],
        ALMACEN,
      ),
    ).toBeNull();
    expect(errorAlDarSalida(enTaller, [], undefined)).toMatch(/almacén/);
    expect(errorAlDarSalida(enTaller, [], TALLER)).toMatch(/almacén/);
    expect(
      errorAlDarSalida(crearActivo({ estatus: "POR_DIAGNOSTICAR" }), [], ALMACEN),
    ).toMatch(/no está listo/);
  });

  it("al salir regresa disponible al almacén y toma su zona", () => {
    const cambios = darSalida(crearActivo({ estatus: "EN_TALLER" }), ALMACEN, HOY);
    expect(cambios.estatus).toBe("DISPONIBLE");
    expect(cambios.zona).toBe("Sur");
    expect(cambios.ubicacion.id).toBe("sed-a");
  });

  it("propone el último almacén en el que estuvo", () => {
    const otro = crearSede({ id: "sed-b", nombre: "Almacén B", tipo: "ALMACEN" });
    const { activo } = ingresar(
      crearActivo({ ubicacion: { tipo: "ALMACEN", id: "sed-b", nombre: "Almacén B" } }),
      TALLER,
      HOY,
      "Falla",
    );
    expect(
      ultimoAlmacen({ ...crearActivo(), ...activo }, [TALLER, ALMACEN, otro])?.id,
    ).toBe("sed-b");
    expect(ultimoAlmacen(crearActivo(), [TALLER])).toBeUndefined();
  });
});

describe("antigüedad, semáforo y riesgo diario", () => {
  it("verde hasta 30 días, amarillo de 31 a 60 y rojo con más de 60", () => {
    expect([30, 31, 60, 61].map(semaforo)).toEqual([
      "VERDE",
      "AMARILLO",
      "AMARILLO",
      "ROJO",
    ]);
  });

  it("resume el taller: promedio, más de 30 (con los de más de 60), más de 60 y riesgo diario", () => {
    const tipos = [
      crearTipo({ clave: "GEN", tarifaDiaria: 1_000 }),
      crearTipo({ id: "teq-2", clave: "BOM", tarifaDiaria: undefined }),
    ];
    const activos = [
      crearActivo({ id: "a1", estatus: "EN_TALLER" }),
      crearActivo({ id: "a2", estatus: "POR_DIAGNOSTICAR", tipoClave: "BOM" }),
      crearActivo({ id: "a3", estatus: "DIAGNOSTICADO" }),
      crearActivo({ id: "a4", estatus: "DIAGNOSTICADO", componenteClave: "cilindro" }),
    ];
    const ingresos = [
      crearIngreso({ id: "i1", activoId: "a1", fechaEntrada: "2026-12-03" }),
      crearIngreso({ id: "i2", activoId: "a2", fechaEntrada: "2026-11-03" }),
      crearIngreso({ id: "i3", activoId: "a3", fechaEntrada: "2026-10-04" }),
      crearIngreso({
        id: "i4",
        activoId: "a4",
        fechaEntrada: "2026-12-13",
        sedeId: "otra",
      }),
      crearIngreso({
        id: "i5",
        activoId: "a1",
        fechaEntrada: "2026-01-01",
        fechaSalida: "2026-02-01",
      }),
    ];
    const filas = filasDeTaller(activos, ingresos, [], HOY, "sed-t");
    expect(filas.map((f) => [f.activo.id, f.dias, f.semaforo])).toEqual([
      ["a3", 70, "ROJO"],
      ["a2", 40, "AMARILLO"],
      ["a1", 10, "VERDE"],
    ]);
    expect(resumenDeTaller(filas, tipos)).toEqual({
      equipos: 3,
      antiguedadPromedio: 40,
      mas30: 2,
      mas60: 1,
      riesgoDiario: 2_000,
    });
    const todas = filasDeTaller(activos, ingresos, [], HOY);
    expect(resumenDeTaller(todas, tipos).riesgoDiario, "las piezas no suman").toBe(2_000);
  });

  it("la tarifa de un activo es la de su tipo; una pieza suelta o un tipo sin tarifa valen 0", () => {
    const tipos = [
      crearTipo({ clave: "GEN", tarifaDiaria: 1_000 }),
      crearTipo({ id: "teq-2", clave: "BOM", tarifaDiaria: undefined }),
    ];
    expect(tarifaDeActivo(crearActivo(), tipos)).toBe(1_000);
    expect(tarifaDeActivo(crearActivo({ tipoClave: "BOM" }), tipos)).toBe(0);
    expect(tarifaDeActivo(crearActivo({ componenteClave: "cilindro" }), tipos)).toBe(0);
  });

  it("un taller sin equipos da ceros", () => {
    expect(resumenDeTaller([], [])).toEqual({
      equipos: 0,
      antiguedadPromedio: 0,
      mas30: 0,
      mas60: 0,
      riesgoDiario: 0,
    });
  });

  it("entradas de las últimas 12 semanas por lunes", () => {
    const semanas = entradasPorSemana(
      [
        { fechaEntrada: "2026-12-07" },
        { fechaEntrada: "2026-12-13" },
        { fechaEntrada: "2026-09-20" },
        { fechaEntrada: "2026-09-21" },
      ],
      HOY,
    );
    expect(semanas).toHaveLength(12);
    expect(semanas[0]).toEqual({ semana: "2026-09-21", entradas: 1 });
    expect(semanas[11]).toEqual({ semana: "2026-12-07", entradas: 2 });
  });
});

describe("pestañas Cilindros y Vencimientos", () => {
  it("cilindros: familia cilindros o componente cilindro, con certificación", () => {
    const tipos = [
      crearTipo({ clave: "EQB", familia: "CILINDROS" }),
      crearTipo({ id: "t2" }),
    ];
    const activos = [
      crearActivo({ id: "c1", tipoClave: "EQB", certificacionHasta: "2027-01-01" }),
      crearActivo({
        id: "c2",
        componenteClave: "cilindro",
        certificacionHasta: "2027-01-01",
      }),
      crearActivo({ id: "c3", tipoClave: "EQB" }),
      crearActivo({ id: "c4", certificacionHasta: "2027-01-01" }),
    ];
    expect(cilindros(activos, tipos).map((a) => a.id)).toEqual(["c1", "c2"]);
  });

  it("vencimientos: a 60 días o menos, o ya vencidos, los más urgentes primero", () => {
    const activos = [
      crearActivo({
        id: "v1",
        garantiaHasta: "2027-02-11",
        certificacionHasta: "2026-12-01",
      }),
      crearActivo({ id: "v2", garantiaHasta: "2027-02-12" }),
      crearActivo({ id: "v3", certificacionHasta: "2026-12-20" }),
    ];
    expect(
      vencimientos(activos, HOY).map((v) => [v.activo.id, v.concepto, v.dias]),
    ).toEqual([
      ["v1", "CERTIFICACION", -12],
      ["v3", "CERTIFICACION", 7],
      ["v1", "GARANTIA", 60],
    ]);
  });
});
