import { describe, expect, it } from "vitest";

import type { Producto } from "../dominio/tipos";
import {
  PRODUCTO_VACIO,
  datosDeProducto,
  esquemaProducto,
  type ProductoFormulario,
} from "./esquemas";

const EXISTENTE: Producto = {
  id: "prod-0001",
  clave: "MAT-001",
  descripcion: "Cemento gris",
  tipo: "PRODUCTO",
  unidad: "PZA",
  precioVenta: 300,
  costo: 245,
  moneda: "MXN",
  tasaIva: 0.16,
  inventariable: true,
  activo: true,
  creadoEn: "2025-06-10T09:00:00",
  actualizadoEn: "2025-06-10T09:00:00",
};

const VALIDO: ProductoFormulario = {
  ...PRODUCTO_VACIO,
  clave: "MAT-100",
  descripcion: "Varilla corrugada",
  costo: 185,
  precioVenta: 240,
};

function mensajes(
  resultado: ReturnType<ReturnType<typeof esquemaProducto>["safeParse"]>,
) {
  return resultado.success
    ? {}
    : Object.fromEntries(
        resultado.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      );
}

describe("esquemaProducto", () => {
  it("acepta un producto válido", () => {
    expect(esquemaProducto([EXISTENTE]).safeParse(VALIDO).success).toBe(true);
  });

  it("rechaza una clave repetida, salvo la del propio producto", () => {
    const repetida = { ...VALIDO, clave: "mat-001" };
    expect(mensajes(esquemaProducto([EXISTENTE]).safeParse(repetida)).clave).toBe(
      "Ya hay un producto con esa clave.",
    );
    expect(esquemaProducto([EXISTENTE], "prod-0001").safeParse(repetida).success).toBe(
      true,
    );
  });

  it("rechaza una tasa de IVA de 0.10 y acepta 0, 0.08 y 0.16", () => {
    expect(
      mensajes(esquemaProducto([]).safeParse({ ...VALIDO, tasaIva: 0.1 })).tasaIva,
    ).toBe("La tasa de IVA debe ser 0, 8 o 16 por ciento.");
    for (const tasaIva of [0, 0.08, 0.16]) {
      expect(esquemaProducto([]).safeParse({ ...VALIDO, tasaIva }).success).toBe(true);
    }
  });

  it("rechaza precio o costo negativos", () => {
    const resultado = esquemaProducto([]).safeParse({
      ...VALIDO,
      costo: -1,
      precioVenta: -5,
    });
    expect(Object.keys(mensajes(resultado)).sort()).toEqual(["costo", "precioVenta"]);
  });

  it("un servicio queda con inventariable en falso", () => {
    const resultado = esquemaProducto([]).safeParse({
      ...VALIDO,
      tipo: "SERVICIO",
      unidad: "SERVICIO",
      inventariable: true,
    });
    expect(resultado.success).toBe(true);
    expect(resultado.data?.inventariable).toBe(false);
  });
});

describe("datosDeProducto", () => {
  it("normaliza la clave y guarda como ausentes marca y modelo vacíos", () => {
    const resultado = esquemaProducto([]).safeParse({ ...VALIDO, clave: " mat-100 " });
    if (!resultado.success) throw resultado.error;
    const datos = datosDeProducto(resultado.data);
    expect(datos.clave).toBe("MAT-100");
    expect(datos.marca).toBeUndefined();
    expect(datos.modelo).toBeUndefined();
  });
});
