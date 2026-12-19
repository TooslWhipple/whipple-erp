import { describe, expect, it } from "vitest";

import type { CoberturaDeProducto } from "@/modulos/inventario";

import { unaOrden } from "../dominio/fixtures-abasto";
import {
  contarPorNivel,
  filtrarProveedores,
  partidasDeOrdenSugerida,
  planeacionDeProveedores,
} from "../dominio/mrp";
import { indicadoresDePlaneacion, proveedoresCriticos } from "./agregados";

const HOY = "2026-12-07";

function fila(productoId: string, existencia: number): CoberturaDeProducto {
  return {
    productoId,
    sucursalId: "suc-001",
    existencia,
    enTransito: 0,
    consumoDiario: 10,
    dias: existencia / 10,
    nivel: "REPONER",
    sugerida: 0,
  };
}

function ordenDe(proveedorId: string, productoId: string) {
  return unaOrden({
    id: `ord-${productoId}`,
    proveedorId,
    partidas: [{ ...unaOrden().partidas[0], productoId, cantidadRecibida: 10 }],
  });
}

const planeacion = planeacionDeProveedores(
  [fila("a", 100), fila("b", 200), fila("c", 400), fila("d", 600), fila("e", 50)],
  [
    ordenDe("prov-1", "a"),
    ordenDe("prov-1", "b"),
    ordenDe("prov-2", "c"),
    ordenDe("prov-3", "d"),
    ordenDe("prov-4", "e"),
  ],
  [],
  HOY,
);
const NOMBRES = new Map([
  ["prov-1", "Aceros"],
  ["prov-2", "Cementos"],
  ["prov-3", "Ferretería"],
  ["prov-4", "Pinturas"],
]);

describe("planeación MRP", () => {
  it("el banner cuenta los proveedores en CRITICO", () => {
    expect(
      proveedoresCriticos(planeacion.tarjetas)
        .map((t) => t.proveedorId)
        .sort(),
    ).toEqual(["prov-1", "prov-4"]);
    expect(indicadoresDePlaneacion(planeacion)).toEqual({
      proveedores: 4,
      criticos: 2,
      enRiesgo: 1,
      sinProveedor: 0,
    });
  });

  it("las pestañas suman el total de tarjetas", () => {
    const conteo = contarPorNivel(planeacion.tarjetas);
    expect(conteo.CRITICO + conteo.EN_RIESGO + conteo.VIGILAR + conteo.CUBIERTO).toBe(
      conteo.TODOS,
    );
  });

  it("la tabla ordena del más crítico al más cubierto", () => {
    expect(
      filtrarProveedores(planeacion.tarjetas, "TODOS", "", NOMBRES).map((t) => t.nivel),
    ).toEqual(["CRITICO", "CRITICO", "VIGILAR", "CUBIERTO"]);
    expect(
      filtrarProveedores(planeacion.tarjetas, "TODOS", "ceme", NOMBRES).map(
        (t) => t.proveedorId,
      ),
    ).toEqual(["prov-2"]);
  });

  it("la orden sugerida solo trae productos CRITICO y EN_RIESGO con cantidades enteras", () => {
    const tarjeta = planeacion.tarjetas.find((t) => t.proveedorId === "prov-1");
    if (!tarjeta) throw new Error("Sin tarjeta de prov-1.");
    const partidas = partidasDeOrdenSugerida(
      tarjeta,
      new Map([
        ["a", 10],
        ["b", 20],
      ]),
    );
    expect(partidas.map((p) => p.productoId)).toEqual(["a", "b"]);
    for (const partida of partidas) expect(Number.isInteger(partida.cantidad)).toBe(true);
  });
});
