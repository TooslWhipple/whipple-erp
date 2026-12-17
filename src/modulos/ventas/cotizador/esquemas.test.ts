import { describe, expect, it } from "vitest";

import {
  cotizadorVacio,
  esquemaCotizador,
  type ContextoDelCotizador,
  type CotizadorFormulario,
} from "./esquemas";

/** Los errores por ruta («lineas.0.cantidad»), el primero de cada una, o vacío si es válido. */
function erroresDelCotizador(
  valores: CotizadorFormulario,
  contexto: ContextoDelCotizador,
): Record<string, string> {
  const resultado = esquemaCotizador(contexto).safeParse(valores);
  if (resultado.success) return {};
  return Object.fromEntries(
    [...resultado.error.issues].reverse().map((i) => [i.path.join("."), i.message]),
  );
}

const VENDEDOR: ContextoDelCotizador = {
  esVendedor: true,
  productosEnDolares: new Set(["prod-usd"]),
};

const COMPLETA: CotizadorFormulario = {
  ...cotizadorVacio("suc-001"),
  clienteId: "cli-0001",
  descuento: 8,
  lineas: [{ productoId: "prod-0001", cantidad: 10 }],
};

describe("esquema del cotizador", () => {
  it("acepta una cotización completa", () => {
    expect(erroresDelCotizador(COMPLETA, VENDEDOR)).toEqual({});
  });

  it("rechaza sin líneas y con cantidad cero", () => {
    expect(erroresDelCotizador({ ...COMPLETA, lineas: [] }, VENDEDOR).lineas).toMatch(
      /al menos un producto/,
    );
    expect(
      erroresDelCotizador(
        { ...COMPLETA, lineas: [{ productoId: "prod-0001", cantidad: 0 }] },
        VENDEDOR,
      )["lineas.0.cantidad"],
    ).toMatch(/mayor que cero/);
  });

  it("rechaza un descuento arriba del tope o que no es múltiplo de 0.5", () => {
    expect(
      erroresDelCotizador({ ...COMPLETA, descuento: 20.5 }, VENDEDOR).descuento,
    ).toMatch(/20%/);
    expect(
      erroresDelCotizador({ ...COMPLETA, descuento: 5.25 }, VENDEDOR).descuento,
    ).toMatch(/pasos/);
  });

  it("rechaza tipo de cambio cero con un producto en dólares, no sin él", () => {
    const enDolares = {
      ...COMPLETA,
      tipoCambio: 0,
      lineas: [{ productoId: "prod-usd", cantidad: 1 }],
    };
    expect(erroresDelCotizador(enDolares, VENDEDOR).tipoCambio).toMatch(/dólares/);
    expect(erroresDelCotizador({ ...COMPLETA, tipoCambio: 0 }, VENDEDOR)).toEqual({});
  });

  it("rechaza una cotización sin cliente ni prospecto", () => {
    expect(
      erroresDelCotizador({ ...COMPLETA, clienteId: "" }, VENDEDOR).clienteId,
    ).toMatch(/cliente/);
    expect(
      erroresDelCotizador({ ...COMPLETA, destinatario: "prospecto" }, VENDEDOR)
        .prospectoId,
    ).toMatch(/prospecto/);
  });

  it("pide vendedor cuando quien cotiza no es vendedor", () => {
    const director = { ...VENDEDOR, esVendedor: false };
    expect(erroresDelCotizador(COMPLETA, director).vendedorId).toMatch(/vendedor/);
    expect(erroresDelCotizador({ ...COMPLETA, vendedorId: "usr-010" }, director)).toEqual(
      {},
    );
  });
});
