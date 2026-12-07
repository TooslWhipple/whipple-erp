import { describe, expect, it } from "vitest";

import {
  PARTIDA_VACIA,
  datosDeRequisicion,
  esquemaGenerarOrden,
  esquemaRequisicion,
  requisicionVacia,
  type RequisicionFormulario,
} from "./esquemas";

const HOY = "2026-12-07";

const VALIDA: RequisicionFormulario = {
  ...requisicionVacia("2026-12-15"),
  partidas: [
    { ...PARTIDA_VACIA, productoId: "prod-0001", cantidad: 20 },
    { ...PARTIDA_VACIA, descripcion: "Lona para cubrir material", cantidad: 3 },
  ],
};

function rutas(resultado: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (resultado.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]),
  );
}

describe("esquema de requisición", () => {
  it("acepta una requisición válida y arma sus datos", () => {
    const resultado = esquemaRequisicion(HOY).safeParse(VALIDA);
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(datosDeRequisicion(resultado.data)).toEqual({
        proyectoId: undefined,
        fechaRequerida: "2026-12-15",
        notas: undefined,
        partidas: [
          { productoId: "prod-0001", descripcion: "", unidad: "PZA", cantidad: 20 },
          { descripcion: "Lona para cubrir material", unidad: "PZA", cantidad: 3 },
        ],
      });
    }
  });

  it("rechaza una requisición sin partidas", () => {
    const resultado = esquemaRequisicion(HOY).safeParse({ ...VALIDA, partidas: [] });
    expect(resultado.success).toBe(false);
    expect(rutas(resultado).partidas).toBe("Agrega al menos una partida.");
  });

  it("rechaza una partida sin producto ni descripción", () => {
    const resultado = esquemaRequisicion(HOY).safeParse({
      ...VALIDA,
      partidas: [
        VALIDA.partidas[0],
        { ...PARTIDA_VACIA, cantidad: 2, descripcion: "   " },
      ],
    });
    expect(resultado.success).toBe(false);
    expect(rutas(resultado)["partidas.1.descripcion"]).toBe(
      "Elige un producto o describe lo que pides.",
    );
  });

  it("rechaza una fecha requerida anterior a la fecha de la requisición", () => {
    const resultado = esquemaRequisicion(HOY).safeParse({
      ...VALIDA,
      fechaRequerida: "2026-12-06",
    });
    expect(resultado.success).toBe(false);
    expect(rutas(resultado).fechaRequerida).toBe(
      "La fecha requerida no puede ser anterior a la de la requisición.",
    );
    expect(
      esquemaRequisicion(HOY).safeParse({ ...VALIDA, fechaRequerida: HOY }).success,
    ).toBe(true);
  });

  it("rechaza una cantidad de cero", () => {
    const resultado = esquemaRequisicion(HOY).safeParse({
      ...VALIDA,
      partidas: [{ ...VALIDA.partidas[0], cantidad: 0 }],
    });
    expect(rutas(resultado)["partidas.0.cantidad"]).toBe(
      "La cantidad debe ser mayor que cero.",
    );
  });
});

describe("esquema para generar la orden", () => {
  const BASE = {
    proveedorId: "prov-0002",
    almacenId: "alm-0001",
    fechaEntrega: "",
    notas: "",
    costos: [100, 0],
  };

  it("exige proveedor y almacén, y una entrega que no sea pasada", () => {
    expect(esquemaGenerarOrden(HOY).safeParse(BASE).success).toBe(true);
    const resultado = esquemaGenerarOrden(HOY).safeParse({
      ...BASE,
      proveedorId: "",
      almacenId: "",
      fechaEntrega: "2026-12-01",
    });
    expect(rutas(resultado)).toEqual({
      proveedorId: "Elige el proveedor.",
      almacenId: "Elige el almacén de entrega.",
      fechaEntrega: "La fecha de entrega no puede ser anterior a hoy.",
    });
    expect(
      rutas(esquemaGenerarOrden(HOY).safeParse({ ...BASE, costos: [-1] }))["costos.0"],
    ).toBe("El costo no puede ser negativo.");
  });
});
