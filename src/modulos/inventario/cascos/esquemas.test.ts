import { describe, expect, it } from "vitest";

import {
  entradaDeCascos,
  esquemaMovimientoCascos,
  movimientoCascosVacio,
} from "./esquemas";

const HOY = "2026-12-15";
const VALIDO = {
  ...movimientoCascosVacio(HOY),
  clienteId: "cli-1",
  cantidad: 3,
  referencia: " Pedido 12 ",
};

describe("movimiento de cascos", () => {
  it("pasa con lo mínimo y recorta la referencia", () => {
    expect(entradaDeCascos(esquemaMovimientoCascos(HOY).parse(VALIDO))).toEqual({
      clienteId: "cli-1",
      tipo: "TIPO_42",
      sentido: "SALIDA",
      cantidad: 3,
      fecha: HOY,
      referencia: "Pedido 12",
    });
  });

  it("rechaza cantidades no enteras, fechas futuras, sin cliente o sin referencia", () => {
    const esquema = esquemaMovimientoCascos(HOY);
    expect(esquema.safeParse({ ...VALIDO, cantidad: 2.5 }).success).toBe(false);
    expect(esquema.safeParse({ ...VALIDO, cantidad: Number.NaN }).success).toBe(false);
    expect(esquema.safeParse({ ...VALIDO, fecha: "2026-12-16" }).success).toBe(false);
    expect(esquema.safeParse({ ...VALIDO, clienteId: "" }).success).toBe(false);
    expect(esquema.safeParse({ ...VALIDO, referencia: "  " }).success).toBe(false);
  });
});
