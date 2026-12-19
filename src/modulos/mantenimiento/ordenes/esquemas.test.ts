import { describe, expect, it } from "vitest";

import { crearOrden } from "../dominio/fixtures";
import { entradaDeFormulario, esquemaOrden, formularioDeOrden } from "./esquemas";

const HOY = "2026-12-13";

describe("captura de una orden", () => {
  it("una orden existente vuelve igual del formulario, sin selectores vacíos", () => {
    const orden = crearOrden({ proveedorId: "prv-1" });
    const entrada = entradaDeFormulario(
      esquemaOrden.parse(formularioDeOrden(orden, {}, HOY)),
    );
    expect(entrada).toEqual({
      centroId: "cmt-1",
      activoId: undefined,
      equipo: orden.equipo,
      titulo: orden.titulo,
      descripcion: "",
      tipo: "CORRECTIVO",
      horasObjetivo: undefined,
      categoria: "MECANICA",
      proveedorId: "prv-1",
      sedeId: undefined,
      fechaProgramada: "2026-06-15",
      costoEstimado: 10_000,
      motivoSobregiro: undefined,
    });
  });

  it("una orden nueva toma los valores iniciales de otra pantalla", () => {
    const valores = formularioDeOrden(
      undefined,
      { centroId: "cmt-9", activoId: "act-1", horasObjetivo: 500, tipo: "PREVENTIVO" },
      HOY,
    );
    expect(valores).toMatchObject({
      centroId: "cmt-9",
      activoId: "act-1",
      horasObjetivo: 500,
      tipo: "PREVENTIVO",
      fechaProgramada: HOY,
    });
  });

  it("exige centro, título, equipo, fecha y un costo no negativo", () => {
    const resultado = esquemaOrden.safeParse({
      ...formularioDeOrden(undefined, {}, HOY),
      fechaProgramada: "",
      costoEstimado: -5,
      horasObjetivo: 0,
    });
    expect(resultado.success).toBe(false);
    const campos = resultado.error?.issues.map((i) => i.path[0]);
    expect(campos).toEqual(
      expect.arrayContaining([
        "centroId",
        "equipo",
        "titulo",
        "fechaProgramada",
        "costoEstimado",
        "horasObjetivo",
      ]),
    );
  });
});
