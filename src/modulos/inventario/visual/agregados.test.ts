import { describe, expect, it } from "vitest";

import { semillaProductos } from "@/modulos/catalogos";
import { enTransitoPorProducto, semillaOrdenesCompra } from "@/modulos/compras";
import { semillaSucursales } from "@/nucleo/sesion/semilla";

import { coberturaPorSucursal, type CoberturaDeProducto } from "../dominio/cobertura";
import { semillaMovimientos } from "../datos/semillas";
import {
  descripcionDeCobertura,
  matrizDeCobertura,
  reposicionSugerida,
  tarjetasDeCobertura,
  filasVisibles,
} from "./agregados";

const PRODUCTOS = new Map([
  ["a", { descripcion: "Varilla corrugada 3/8" }],
  ["b", { descripcion: "Alambre recocido" }],
  ["c", { descripcion: "Cemento gris" }],
]);
const SUCURSALES = [
  { id: "suc-001", nombre: "Matriz" },
  { id: "suc-002", nombre: "Guadalajara" },
];

function fila(parcial: Partial<CoberturaDeProducto>): CoberturaDeProducto {
  return {
    productoId: "a",
    sucursalId: "suc-001",
    existencia: 100,
    enTransito: 0,
    consumoDiario: 5,
    dias: 20,
    nivel: "VIGILAR",
    sugerida: 50,
    ...parcial,
  };
}

const FILAS = [
  fila({ productoId: "a", existencia: 100, consumoDiario: 5 }),
  fila({ productoId: "b", existencia: 20, consumoDiario: 5, dias: 4, nivel: "REPONER" }),
  fila({
    productoId: "c",
    existencia: 30,
    consumoDiario: 0,
    dias: null,
    nivel: "SIN_CONSUMO",
  }),
  fila({
    productoId: "a",
    sucursalId: "suc-002",
    existencia: 0,
    consumoDiario: 2,
    dias: 0,
    nivel: "REPONER",
  }),
];

describe("matriz de cobertura", () => {
  it("una celda combina los productos de la familia: 120 de existencia y 12 días", () => {
    const matriz = matrizDeCobertura(FILAS, PRODUCTOS, SUCURSALES, {
      global: true,
      sucursalId: null,
    });
    expect(matriz.familias).toEqual(["Acero y estructura"]);
    const [matriz1] = matriz.filas;
    expect(matriz1.celdas[0]).toMatchObject({
      existencia: 120,
      consumoDiario: 10,
      dias: 12,
    });
  });

  it("la fila de total suma las dos sucursales", () => {
    const matriz = matrizDeCobertura(FILAS, PRODUCTOS, SUCURSALES, {
      global: true,
      sucursalId: null,
    });
    expect(matriz.filas.map((f) => f.nombre)).toEqual(["Matriz", "Guadalajara"]);
    expect(matriz.total?.celdas[0]).toMatchObject({
      existencia: 120,
      consumoDiario: 12,
      dias: 10,
    });
  });

  it("un usuario de sucursal ve solo su fila y sin total", () => {
    const alcance = { global: false, sucursalId: "suc-002" };
    const matriz = matrizDeCobertura(FILAS, PRODUCTOS, SUCURSALES, alcance);
    expect(matriz.filas.map((f) => f.sucursalId)).toEqual(["suc-002"]);
    expect(matriz.total).toBeNull();
    expect(tarjetasDeCobertura(matriz, filasVisibles(FILAS, alcance))).toEqual({
      familiasSanas: 0,
      enRiesgo: 1,
      sinExistencia: 1,
    });
  });

  it("una familia sin consumo no es columna; con consumo en otra sucursal su celda dice sin consumo", () => {
    const conCemento = [
      ...FILAS,
      fila({
        productoId: "c",
        sucursalId: "suc-002",
        existencia: 10,
        consumoDiario: 1,
        dias: 10,
      }),
    ];
    const matriz = matrizDeCobertura(conCemento, PRODUCTOS, SUCURSALES, {
      global: true,
      sucursalId: null,
    });
    expect(matriz.familias).toEqual(["Cementantes y mezclas", "Acero y estructura"]);
    expect(matriz.filas[0].celdas[0]?.nivel).toBe("SIN_CONSUMO");
  });

  it("la reposición sugerida lista lo que está por reponer con su avance hacia el objetivo", () => {
    const renglones = reposicionSugerida(FILAS, "suc-001", [
      { id: "a", costo: 10, descripcion: "Varilla" },
      { id: "b", costo: 20, descripcion: "Alambre" },
    ]);
    expect(renglones).toEqual([
      expect.objectContaining({
        productoId: "b",
        dias: 4,
        sugerida: 50,
        costoUnitario: 20,
      }),
    ]);
    expect(renglones[0].avance).toBeCloseTo(4 / 30);
  });
});

describe("la matriz sembrada", () => {
  it("trae, con su tránsito real, celdas por reponer, por vigilar y sanas", () => {
    const hoy = "2026-12-15";
    const productos = semillaProductos(hoy);
    const filas = coberturaPorSucursal(
      semillaMovimientos(hoy),
      productos,
      hoy,
      enTransitoPorProducto(semillaOrdenesCompra(hoy)),
    );
    const matriz = matrizDeCobertura(
      filas,
      new Map(productos.map((p) => [p.id, p])),
      semillaSucursales(hoy),
      { global: true, sucursalId: null },
    );
    const niveles = new Set(
      matriz.filas.flatMap((f) => f.celdas).flatMap((c) => (c ? [c.nivel] : [])),
    );
    expect([...niveles]).toEqual(expect.arrayContaining(["REPONER", "VIGILAR", "SANA"]));
  });
});

describe("el subtítulo de la cobertura", () => {
  it("con Compras encendido cuenta lo que viene en camino", () => {
    expect(descripcionDeCobertura(true)).toContain(
      "cubren la existencia y lo que viene en camino",
    );
  });

  it("con Compras apagado no menciona lo que viene en camino", () => {
    const texto = descripcionDeCobertura(false);
    expect(texto).toContain("cubren la existencia, por sucursal y familia");
    expect(texto).not.toContain("en camino");
  });
});
