import { describe, expect, it } from "vitest";

import {
  PARTIDA_ORDEN_VACIA,
  datosDeOrden,
  entradaDeRecepcion,
  esquemaFactura,
  esquemaOrden,
  esquemaRecepcion,
  ordenVacia,
  recepcionPropuesta,
} from "./esquemas";

const HOY = "2026-12-07";

function rutas(resultado: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (resultado.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]),
  );
}

describe("esquema de orden directa", () => {
  it("acepta una orden válida y rechaza partidas sin producto ni descripción", () => {
    const valida = {
      ...ordenVacia("alm-0001"),
      proveedorId: "prov-0002",
      partidas: [
        {
          ...PARTIDA_ORDEN_VACIA,
          productoId: "prod-0001",
          cantidad: 2,
          costoUnitario: 10,
        },
      ],
    };
    const resultado = esquemaOrden(HOY).safeParse(valida);
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(datosDeOrden(resultado.data).partidas).toEqual([
        {
          productoId: "prod-0001",
          descripcion: "",
          unidad: "PZA",
          cantidad: 2,
          costoUnitario: 10,
        },
      ]);
    }
    const sinDescripcion = esquemaOrden(HOY).safeParse({
      ...valida,
      partidas: [{ ...PARTIDA_ORDEN_VACIA, cantidad: 1, costoUnitario: 1 }],
    });
    expect(rutas(sinDescripcion)["partidas.0.descripcion"]).toBe(
      "Elige un producto o describe lo que compras.",
    );
  });
});

describe("esquema de recepción", () => {
  const PENDIENTES = [
    { partidaId: "p1", pendiente: 6, importe: 600 },
    { partidaId: "p2", pendiente: 0, importe: 0 },
  ];

  it("propone lo pendiente y no deja pasar de ello", () => {
    expect(recepcionPropuesta(PENDIENTES)).toEqual({ cantidades: [6, 0], notas: "" });
    const resultado = esquemaRecepcion(PENDIENTES).safeParse({
      cantidades: [7, 1],
      notas: "",
    });
    expect(rutas(resultado)).toEqual({
      "cantidades.0": "Solo faltan 6 por recibir.",
      "cantidades.1": "Esta partida ya se recibió completa.",
    });
  });

  it("exige al menos una cantidad y arma las líneas", () => {
    expect(
      rutas(esquemaRecepcion(PENDIENTES).safeParse({ cantidades: [0, 0], notas: "" })),
    ).toEqual({
      cantidades: "Captura la cantidad recibida de al menos una partida.",
    });
    const resultado = esquemaRecepcion(PENDIENTES).safeParse({
      cantidades: [3, 0],
      notas: "",
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(
        entradaDeRecepcion(
          {
            partidas: [
              {
                id: "p1",
                descripcion: "a",
                unidad: "PZA",
                cantidad: 10,
                costoUnitario: 1,
                cantidadRecibida: 4,
              },
              {
                id: "p2",
                descripcion: "b",
                unidad: "PZA",
                cantidad: 1,
                costoUnitario: 1,
                cantidadRecibida: 1,
              },
            ],
          },
          resultado.data,
        ),
      ).toEqual({
        lineas: [
          { partidaId: "p1", cantidad: 3 },
          { partidaId: "p2", cantidad: 0 },
        ],
        notas: undefined,
      });
    }
  });
});

describe("esquema de factura del proveedor", () => {
  it("exige folio y una fecha que no sea futura", () => {
    expect(esquemaFactura(HOY).safeParse({ folio: "F-1", fecha: HOY }).success).toBe(
      true,
    );
    expect(
      rutas(esquemaFactura(HOY).safeParse({ folio: " ", fecha: "2026-12-08" })),
    ).toEqual({
      folio: "Escribe el folio de la factura del proveedor.",
      fecha: "La fecha de la factura no puede ser futura.",
    });
  });
});
