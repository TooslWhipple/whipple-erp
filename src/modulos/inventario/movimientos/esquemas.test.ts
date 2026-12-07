import { describe, expect, it } from "vitest";

import {
  TRASPASO_VACIO,
  capturaDeMovimiento,
  esquemaMovimiento,
  esquemaTraspaso,
  movimientoVacio,
  type MovimientoFormulario,
} from "./esquemas";

function mensajes(resultado: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (resultado.error?.issues ?? []).map((issue) => [
      String(issue.path[0]),
      issue.message,
    ]),
  );
}

const ENTRADA: MovimientoFormulario = {
  ...movimientoVacio("ENTRADA", "alm-0001"),
  productoId: "prod-0001",
  cantidad: 10,
  costoUnitario: 245,
  referencia: "Remisión 881",
};

const AJUSTE: MovimientoFormulario = {
  ...movimientoVacio("AJUSTE", "alm-0001"),
  productoId: "prod-0001",
  cantidad: 2,
  sentido: "DISMINUCION",
  motivo: "Material dañado",
};

describe("esquema de movimiento", () => {
  it("rechaza una cantidad de cero o negativa", () => {
    for (const cantidad of [0, -3]) {
      const resultado = esquemaMovimiento().safeParse({ ...ENTRADA, cantidad });
      expect(resultado.success).toBe(false);
      expect(mensajes(resultado).cantidad).toBe("La cantidad debe ser mayor que cero.");
    }
    const vacia = esquemaMovimiento().safeParse({ ...ENTRADA, cantidad: Number.NaN });
    expect(mensajes(vacia).cantidad).toBe("Escribe la cantidad.");
  });

  it("rechaza un ajuste sin motivo", () => {
    const resultado = esquemaMovimiento(10).safeParse({ ...AJUSTE, motivo: "   " });
    expect(resultado.success).toBe(false);
    expect(mensajes(resultado).motivo).toBe("Escribe el motivo del ajuste.");
  });

  it("acepta un ajuste de disminución con cantidad positiva", () => {
    const resultado = esquemaMovimiento(10).safeParse(AJUSTE);
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(capturaDeMovimiento(resultado.data)).toEqual({
        tipo: "AJUSTE",
        datos: {
          productoId: "prod-0001",
          almacenId: "alm-0001",
          cantidad: 2,
          sentido: "DISMINUCION",
          motivo: "Material dañado",
          referencia: undefined,
        },
      });
    }
  });

  it("una salida o disminución no pasa de lo disponible; un aumento sí", () => {
    const salida = esquemaMovimiento(1).safeParse({
      ...AJUSTE,
      tipo: "SALIDA",
      motivo: "",
    });
    expect(mensajes(salida).cantidad).toBe("Solo hay 1 disponibles en el almacén.");
    const disminucion = esquemaMovimiento(0).safeParse(AJUSTE);
    expect(mensajes(disminucion).cantidad).toBe(
      "No hay existencia de este producto en el almacén.",
    );
    expect(
      esquemaMovimiento(0).safeParse({ ...AJUSTE, sentido: "AUMENTO" }).success,
    ).toBe(true);
  });

  it("una entrada exige costo y referencia", () => {
    const resultado = esquemaMovimiento().safeParse({
      ...ENTRADA,
      costoUnitario: undefined,
      referencia: "",
    });
    expect(mensajes(resultado)).toMatchObject({
      costoUnitario: "Escribe el costo unitario.",
      referencia: "Escribe la referencia: factura, remisión o vale.",
    });
    expect(esquemaMovimiento().safeParse(ENTRADA).success).toBe(true);
  });
});

describe("esquema de traspaso", () => {
  const VALIDO = {
    ...TRASPASO_VACIO,
    productoId: "prod-0001",
    almacenOrigenId: "alm-0001",
    almacenDestinoId: "alm-0003",
    cantidad: 3,
  };

  it("rechaza el mismo almacén de origen y destino", () => {
    const resultado = esquemaTraspaso(10).safeParse({
      ...VALIDO,
      almacenDestinoId: "alm-0001",
    });
    expect(resultado.success).toBe(false);
    expect(mensajes(resultado).almacenDestinoId).toBe(
      "Elige un almacén de destino distinto al de origen.",
    );
  });

  it("acepta un traspaso válido y lo rechaza si pasa de lo disponible", () => {
    expect(esquemaTraspaso(10).safeParse(VALIDO).success).toBe(true);
    expect(mensajes(esquemaTraspaso(2).safeParse(VALIDO)).cantidad).toBe(
      "Solo hay 2 disponibles en el almacén.",
    );
  });
});
