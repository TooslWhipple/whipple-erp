import { describe, expect, it } from "vitest";

import { COORDENADAS_SUCURSAL } from "@/modulos/mapas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  coordenadasDeCliente,
  ubicacionDeSucursal,
  ubicacionDeSucursalSiExiste,
} from "./ubicacion";

describe("ubicación de demostración", () => {
  it("la misma entrada da las mismas coordenadas", () => {
    expect(coordenadasDeCliente("cli-0001", "suc-001")).toEqual(
      coordenadasDeCliente("cli-0001", "suc-001"),
    );
  });

  it("dos clientes dan puntos distintos cerca de la Matriz", () => {
    const matriz = COORDENADAS_SUCURSAL["suc-001"];
    const a = coordenadasDeCliente("cli-0001", "suc-001");
    const b = coordenadasDeCliente("cli-0002", "suc-001");
    expect(a).not.toEqual(b);
    for (const c of [a, b]) {
      expect(Math.hypot(c.lat - matriz.lat, c.lng - matriz.lng)).toBeLessThanOrEqual(
        0.07 + 1e-5,
      );
    }
    expect(ubicacionDeSucursal("suc-001")).toEqual(matriz);
  });

  it("una sucursal sin ubicación lanza un error de negocio", () => {
    expect(() => coordenadasDeCliente("cli-0001", "suc-999")).toThrow(ErrorDeNegocio);
    expect(ubicacionDeSucursalSiExiste("suc-999")).toBeNull();
  });
});
