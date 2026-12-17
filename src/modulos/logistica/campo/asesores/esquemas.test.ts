import { describe, expect, it } from "vitest";

import {
  COBRO_EN_RUTA_VACIO,
  PEDIDO_VACIO,
  esquemaCobro,
  esquemaPedido,
} from "./esquemas";

const PEDIDO = {
  clienteId: "cli-0001",
  renglones: [{ productoId: "prd-0001", cantidad: 4 }],
  firmadoPor: "Rosa Treviño",
};

describe("formularios de la app de asesores", () => {
  const esquema = esquemaPedido(["cli-0001"]);

  it("un pedido completo de un cliente de la ruta pasa", () => {
    expect(esquema.safeParse(PEDIDO).success).toBe(true);
  });

  it("el pedido sin renglones, sin firma o de otro cliente se rechaza", () => {
    expect(esquema.safeParse({ ...PEDIDO, renglones: [] }).success).toBe(false);
    expect(esquema.safeParse({ ...PEDIDO, firmadoPor: " " }).success).toBe(false);
    expect(esquema.safeParse({ ...PEDIDO, clienteId: "cli-0099" }).success).toBe(false);
    expect(esquema.safeParse(PEDIDO_VACIO).success).toBe(false);
  });

  it("una cantidad no entera o cero se rechaza", () => {
    for (const cantidad of [0, 1.5]) {
      const renglones = [{ productoId: "prd-0001", cantidad }];
      expect(esquema.safeParse({ ...PEDIDO, renglones }).success).toBe(false);
    }
  });

  it("un cobro sin cuenta o sin monto se rechaza", () => {
    const cobro = { ...COBRO_EN_RUTA_VACIO, cuentaId: "cxc-0001", monto: 500 };
    expect(esquemaCobro.safeParse(cobro).success).toBe(true);
    expect(esquemaCobro.safeParse({ ...cobro, cuentaId: "" }).success).toBe(false);
    expect(esquemaCobro.safeParse({ ...cobro, monto: Number.NaN }).success).toBe(false);
  });
});
