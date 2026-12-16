import { describe, expect, it } from "vitest";

import { crearActivo, crearSede, crearTipo } from "../dominio/fixtures";
import { activosRecientes, previoDelRecall, resultadosDeBusqueda } from "./agregados";

const sedes = [
  crearSede({ id: "sed-t", nombre: "Taller T" }),
  crearSede({ id: "sed-a", nombre: "Almacén A", tipo: "ALMACEN" }),
];
const EN_TALLER = { tipo: "TALLER" as const, id: "sed-t", nombre: "Taller T" };

describe("recall de la pantalla Activos", () => {
  it("el recall por rango de fecha de compra y prefijo de serie agrupa los afectados por sede", () => {
    const activos = [
      crearActivo({ id: "a1", serie: "REG-2023-0001", fechaCompra: "2023-03-01" }),
      crearActivo({
        id: "a2",
        serie: "REG-2023-0002",
        fechaCompra: "2023-05-01",
        ubicacion: EN_TALLER,
      }),
      crearActivo({ id: "a3", serie: "REG-2023-0003", fechaCompra: "2023-07-01" }),
      crearActivo({
        id: "a4",
        serie: "REG-2023-0004",
        fechaCompra: "2023-08-01",
        ubicacion: { tipo: "OBRA", id: "pry-1", nombre: "Obra" },
      }),
      crearActivo({ id: "a5", serie: "REG-2024-0005", fechaCompra: "2024-02-01" }),
      crearActivo({ id: "a6", serie: "CIL-2023-0006", fechaCompra: "2023-04-01" }),
    ];
    const { afectados, reparto } = previoDelRecall(activos, sedes, {
      prefijoSerie: "reg-",
      compraDesde: "2023-01-01",
      compraHasta: "2023-12-31",
    });
    expect(afectados.map((a) => a.id)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(
      reparto.porSede.map((g) => [g.sede.nombre, g.activos.map((a) => a.id)]),
    ).toEqual([
      ["Almacén A", ["a1", "a3"]],
      ["Taller T", ["a2"]],
    ]);
    expect(reparto.sinAviso.map((a) => a.id)).toEqual(["a4"]);
  });

  it("la búsqueda pide tres caracteres y trae el tipo de cada activo", () => {
    const activos = [crearActivo()];
    expect(resultadosDeBusqueda(activos, [crearTipo()], "GE")).toBeNull();
    expect(resultadosDeBusqueda(activos, [crearTipo()], "gen-0")).toEqual([
      { activo: activos[0], tipo: crearTipo() },
    ]);
  });
});

describe("activos recientes", () => {
  it("sin búsqueda devuelve a lo más 10 por fechaCompra descendente y creadoEn si empatan", () => {
    const activos = Array.from({ length: 12 }, (_, i) =>
      crearActivo({
        id: `a${i}`,
        serie: `S-${i}`,
        fechaCompra: `2024-01-${String(i + 1).padStart(2, "0")}`,
      }),
    );
    activos.push(
      crearActivo({
        id: "x1",
        fechaCompra: "2024-01-12",
        creadoEn: "2026-01-01T00:00:00-06:00",
      }),
      crearActivo({
        id: "x2",
        fechaCompra: "2024-01-12",
        creadoEn: "2026-06-01T00:00:00-06:00",
      }),
    );
    const filas = activosRecientes(activos, [crearTipo()]);
    expect(filas).toHaveLength(10);
    expect(filas.slice(0, 3).map((f) => f.activo.id)).toEqual(["x2", "a11", "x1"]);
    expect(filas[9]?.activo.id).toBe("a4");
  });
});
