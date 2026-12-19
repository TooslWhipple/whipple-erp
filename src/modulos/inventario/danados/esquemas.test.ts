import { describe, expect, it } from "vitest";

import { unDano } from "../dominio/fixtures";
import {
  REGISTRO_INICIAL,
  edicionDeFormulario,
  entradaDeRegistro,
  esquemaEvaluacionDano,
  esquemaRegistroDano,
  formularioDeEvaluacion,
} from "./esquemas";

const REGISTRO = {
  ...REGISTRO_INICIAL,
  productoId: "prod-1",
  almacenId: "alm-1",
  cantidad: 3,
  descripcion: " Llegó roto ",
};

describe("registro de un daño", () => {
  it("pasa con lo mínimo y el proveedor vacío sale como indefinido", () => {
    const entrada = entradaDeRegistro(esquemaRegistroDano(5).parse(REGISTRO));
    expect(entrada).toEqual({
      productoId: "prod-1",
      almacenId: "alm-1",
      cantidad: 3,
      tipoDano: "ROTO",
      descripcion: "Llegó roto",
      proveedorId: undefined,
    });
  });

  it("rechaza piezas no enteras, de más o sin producto", () => {
    expect(esquemaRegistroDano().safeParse({ ...REGISTRO, cantidad: 1.5 }).success).toBe(
      false,
    );
    expect(esquemaRegistroDano(2).safeParse(REGISTRO).success).toBe(false);
    expect(esquemaRegistroDano().safeParse({ ...REGISTRO, productoId: "" }).success).toBe(
      false,
    );
    expect(
      esquemaRegistroDano().safeParse({ ...REGISTRO, descripcion: " " }).success,
    ).toBe(false);
  });
});

describe("evaluación de un daño", () => {
  it("un daño vuelve igual del formulario", () => {
    const dano = unDano({
      disposicion: "REPARACION_PROVEEDOR",
      proveedorId: "prov-1",
      costoReparacion: 120,
    });
    expect(
      edicionDeFormulario(esquemaEvaluacionDano.parse(formularioDeEvaluacion(dano))),
    ).toEqual({
      disposicion: "REPARACION_PROVEEDOR",
      proveedorId: "prov-1",
      costoReparacion: 120,
      cantidad: 3,
      descripcion: "Llegó roto",
    });
  });

  it("la devolución sin proveedor no pasa y el costo de reparación solo queda en la reparación con proveedor", () => {
    const valores = formularioDeEvaluacion(unDano());
    expect(
      esquemaEvaluacionDano.safeParse({
        ...valores,
        disposicion: "DEVOLUCION_A_PROVEEDOR",
      }).success,
    ).toBe(false);
    expect(
      edicionDeFormulario({
        ...valores,
        disposicion: "REPARACION_INTERNA",
        costoReparacion: 50,
      }).costoReparacion,
    ).toBeUndefined();
  });
});
