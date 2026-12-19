import { describe, expect, it } from "vitest";

import type { SugerenciaDeBalanceo } from "../dominio/balanceo";
import { unTraspaso } from "../dominio/fixtures";
import { indicadoresDeBalanceo, puedeEnviar, puedeRecibir } from "./agregados";

function sugerencia(cambios: Partial<SugerenciaDeBalanceo> = {}): SugerenciaDeBalanceo {
  return {
    productoId: "prod-1",
    origenSucursalId: "suc-001",
    destinoSucursalId: "suc-002",
    cantidad: 58,
    diasOrigen: null,
    diasDestino: 9,
    existenciaOrigen: 602,
    existenciaDestino: 23,
    consumoOrigen: 0,
    consumoDestino: 2.69,
    ...cambios,
  };
}

describe("indicadores del balanceo", () => {
  it("cuadran con las sugerencias y con los traspasos en tránsito (un recibido no cuenta)", () => {
    expect(
      indicadoresDeBalanceo(
        [
          sugerencia(),
          sugerencia({ productoId: "prod-2", cantidad: 12 }),
          sugerencia({ cantidad: 3, destinoSucursalId: "suc-003" }),
        ],
        [unTraspaso(), unTraspaso({ id: "tsu-2", estado: "RECIBIDO" })],
      ),
    ).toEqual({ productosConFaltante: 2, piezasSugeridas: 73, traspasosEnTransito: 1 });
    expect(indicadoresDeBalanceo([], [])).toEqual({
      productosConFaltante: 0,
      piezasSugeridas: 0,
      traspasosEnTransito: 0,
    });
  });
});

describe("quién envía y quién recibe", () => {
  it("una sugerencia se ofrece a enviar solo a la sucursal de origen", () => {
    expect(puedeEnviar(sugerencia(), "suc-001")).toEqual({ valido: true });
    expect(puedeEnviar(sugerencia(), "suc-002")).toMatchObject({ valido: false });
    expect(puedeEnviar(sugerencia(), null)).toMatchObject({ valido: false });
  });

  it("un traspaso en tránsito se ofrece a recibir solo a la sucursal de destino", () => {
    expect(puedeRecibir(unTraspaso(), "suc-002")).toBe(true);
    expect(puedeRecibir(unTraspaso(), "suc-001")).toBe(false);
    expect(puedeRecibir(unTraspaso(), null)).toBe(false);
    expect(puedeRecibir(unTraspaso({ estado: "RECIBIDO" }), "suc-002")).toBe(false);
  });
});
