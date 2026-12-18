import { describe, expect, it } from "vitest";

import { unEmpleado } from "./fixtures";
import {
  agruparPorNombre,
  antiguedadEnAnios,
  costoMensualConCargas,
  costoPorSucursal,
  departamentosDe,
  esUsuarioInterno,
  resumenDePlantilla,
  siguienteNumeroDeEmpleado,
  zonasDe,
} from "./plantilla";

describe("costo de personal", () => {
  it("un sueldo de 20 000 con 32 % de cargas cuesta 26 400", () => {
    expect(costoMensualConCargas(20_000, 0.32)).toBe(26_400);
  });

  it("solo cuentan los activos, se agrupan por sucursal y una sucursal sin activos no trae llave", () => {
    const costo = costoPorSucursal(
      [
        unEmpleado({ id: "a", sueldoMensual: 20_000 }),
        unEmpleado({ id: "b", sueldoMensual: 10_000 }),
        unEmpleado({ id: "c", sueldoMensual: 50_000, activo: false }),
        unEmpleado({ id: "d", sucursalId: "suc-002", sueldoMensual: 15_000 }),
        unEmpleado({ id: "e", sucursalId: "suc-003", activo: false }),
      ],
      0.32,
    );
    expect(costo).toEqual({ "suc-001": 39_600, "suc-002": 19_800 });
    expect("suc-003" in costo).toBe(false);
  });
});

describe("antigüedad", () => {
  it("quien ingresó hace dos años y once meses lleva 2", () => {
    expect(antiguedadEnAnios("2024-01-17", "2026-12-17")).toBe(2);
  });

  it("un día antes del aniversario cuenta un año menos", () => {
    expect(antiguedadEnAnios("2023-12-18", "2026-12-17")).toBe(2);
    expect(antiguedadEnAnios("2023-12-17", "2026-12-17")).toBe(3);
  });

  it("con un bisiesto de por medio también", () => {
    expect(antiguedadEnAnios("2024-02-29", "2025-02-28")).toBe(0);
    expect(antiguedadEnAnios("2024-02-29", "2025-03-01")).toBe(1);
    expect(antiguedadEnAnios("2023-03-01", "2024-02-29")).toBe(0);
  });
});

describe("número de empleado", () => {
  it("sin empleados es 0001 y con 0001 y 0007 es 0008", () => {
    expect(siguienteNumeroDeEmpleado([])).toBe("0001");
    expect(siguienteNumeroDeEmpleado(["0001", "0007"])).toBe("0008");
  });

  it("ignora lo que no es numérico", () => {
    expect(siguienteNumeroDeEmpleado(["A-12", "0003", ""])).toBe("0004");
  });
});

describe("usuario interno", () => {
  it("un usuario con proveedorId, clienteId, inversionistaId o pacienteId no es interno", () => {
    expect(esUsuarioInterno({})).toBe(true);
    expect(esUsuarioInterno({ proveedorId: "prov-0004" })).toBe(false);
    expect(esUsuarioInterno({ clienteId: "cli-0002" })).toBe(false);
    expect(esUsuarioInterno({ inversionistaId: "inv-0001" })).toBe(false);
    expect(esUsuarioInterno({ pacienteId: "pac-0001" })).toBe(false);
  });
});

describe("resumen de la plantilla", () => {
  it("cuenta activos, costo con cargas, sueldo y antigüedad promedio", () => {
    const resumen = resumenDePlantilla(
      [
        unEmpleado({ id: "a", sueldoMensual: 20_000, ingreso: "2024-12-17" }),
        unEmpleado({ id: "b", sueldoMensual: 30_000, ingreso: "2021-12-17" }),
        unEmpleado({ id: "c", sueldoMensual: 90_000, activo: false }),
      ],
      0.32,
      "2026-12-17",
    );
    expect(resumen).toEqual({
      activos: 2,
      costoMensual: 66_000,
      sueldoPromedio: 25_000,
      antiguedadPromedio: 3.5,
    });
  });

  it("sin empleados todo es cero", () => {
    expect(resumenDePlantilla([], 0.32, "2026-12-17")).toEqual({
      activos: 0,
      costoMensual: 0,
      sueldoPromedio: 0,
      antiguedadPromedio: 0,
    });
  });
});

describe("agrupar por nombre normalizado", () => {
  it("«Administración» y «ADMINISTRACION» salen como un solo departamento", () => {
    const empleados = [
      unEmpleado({ id: "a", departamento: "Administración", zona: "Norte" }),
      unEmpleado({ id: "b", departamento: "ADMINISTRACION", zona: "Sur" }),
      unEmpleado({ id: "c", departamento: "Obra", zona: "norte " }),
    ];
    expect(departamentosDe(empleados)).toEqual(["Administración", "Obra"]);
    expect(zonasDe(empleados)).toEqual(["Norte", "Sur"]);
    const grupos = agruparPorNombre(empleados, (e) => e.departamento);
    expect(grupos.map((g) => [g.nombre, g.filas.length])).toEqual([
      ["Administración", 2],
      ["Obra", 1],
    ]);
  });
});
