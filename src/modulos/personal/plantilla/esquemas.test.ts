import { describe, expect, it } from "vitest";

import { unEmpleado } from "../dominio/fixtures";
import {
  datosDeEmpleado,
  esquemaEmpleado,
  formularioDeEmpleado,
  type EmpleadoFormulario,
} from "./esquemas";

const VALIDO: EmpleadoFormulario = {
  nombre: "Lorena Garza Salinas",
  puesto: "Auxiliar de almacén",
  departamento: "Compras y almacén",
  zona: "San Nicolás",
  sueldoMensual: 16_000,
  ingreso: "2026-11-02",
  usuarioId: "",
};

function errores(valores: EmpleadoFormulario): string[] {
  const resultado = esquemaEmpleado.safeParse(valores);
  return resultado.success ? [] : resultado.error.issues.map((i) => i.path.join("."));
}

describe("formulario de empleado", () => {
  it("exige nombre, puesto, departamento y zona", () => {
    expect(
      errores({ ...VALIDO, nombre: " ", puesto: "", departamento: "", zona: "  " }),
    ).toEqual(["nombre", "puesto", "departamento", "zona"]);
  });

  it("rechaza un sueldo vacío, en cero o negativo", () => {
    expect(errores({ ...VALIDO, sueldoMensual: "" })).toEqual(["sueldoMensual"]);
    expect(errores({ ...VALIDO, sueldoMensual: 0 })).toEqual(["sueldoMensual"]);
    expect(errores({ ...VALIDO, sueldoMensual: -1 })).toEqual(["sueldoMensual"]);
    const vacio = esquemaEmpleado.safeParse({ ...VALIDO, sueldoMensual: "" });
    expect(vacio.error?.issues[0].message).toBe("Escribe el sueldo mensual.");
  });

  it("rechaza un ingreso con formato inválido", () => {
    expect(errores({ ...VALIDO, ingreso: "02/11/2026" })).toEqual(["ingreso"]);
    expect(errores({ ...VALIDO, ingreso: "" })).toEqual(["ingreso"]);
  });

  it("acepta un empleado sin usuario ligado y lo entrega sin liga", () => {
    const resultado = esquemaEmpleado.safeParse(VALIDO);
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(datosDeEmpleado(resultado.data).usuarioId).toBeUndefined();
    }
  });

  it("el alta arranca vacía con ingreso hoy y la edición con los datos del empleado", () => {
    expect(formularioDeEmpleado(undefined, "2026-12-07")).toMatchObject({
      sueldoMensual: "",
      ingreso: "2026-12-07",
      usuarioId: "",
    });
    const empleado = unEmpleado({ usuarioId: "usr-006" });
    expect(formularioDeEmpleado(empleado, "2026-12-07")).toMatchObject({
      sueldoMensual: empleado.sueldoMensual,
      usuarioId: "usr-006",
    });
  });
});
