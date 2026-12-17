import { describe, expect, it } from "vitest";

import * as ventas from "./index";

/*
 * API pública de `ventas` para los hijos 13b y 14 del catálogo 88 (C8.8 fila
 * 13 y C8.8b): cada nombre existe con el valor del Contrato, y el índice no
 * exporta componentes de React.
 */

describe("índice de ventas", () => {
  it("exporta las constantes del Contrato con su valor", () => {
    expect(ventas.MARGEN_OBJETIVO).toBe(0.3);
    expect(ventas.MARGEN_PISO).toBe(0.25);
    expect(ventas.TIPO_DE_CAMBIO_POR_OMISION).toBe(18.5);
    expect(ventas.TIPO_AUTORIZACION_DESCUENTO).toBe("ventas.descuento-especial");
  });

  it("exporta las funciones y el repositorio que consumen el 13b y el 14", () => {
    for (const nombre of [
      "precioDeReferencia",
      "tipoDeVentaDeCliente",
      "mejorPromocion",
      "departamentoDeProducto",
      "fechaDeCaducidad",
      "saldoDePuntos",
      "acumularPuntos",
      "canjearPuntos",
      "solicitarDescuento",
    ] as const) {
      expect(typeof ventas[nombre], nombre).toBe("function");
    }
    expect(ventas.repoPromociones.coleccion).toBe("ventas.promociones");
    expect(ventas.fechaDeCaducidad(2026)).toBe("2026-12-31");
    expect(ventas.precioDeReferencia({ costo: 750, moneda: "MXN" })).toBe(1_000);
  });

  it("no exporta componentes de React", () => {
    const componentes = Object.entries(ventas).filter(
      ([nombre, valor]) => typeof valor === "function" && /^[A-Z]/.test(nombre),
    );
    expect(componentes.map(([nombre]) => nombre)).toEqual([]);
  });
});
