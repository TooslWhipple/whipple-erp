import { describe, expect, it } from "vitest";

import { semillaProductos } from "@/modulos/catalogos";
import { normalizarBusqueda } from "@/nucleo/formato";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";

import { corteFinal } from "../dominio/caja";
import {
  PALABRAS_CON_PESO,
  semillaCajas,
  semillaMovimientosDeCaja,
  semillaPesos,
  semillaSesiones,
} from "./semillas";

const HOY = "2026-12-07";
const MAXIMO_FILAS = 300;

describe("semillas del punto de venta", () => {
  const cajas = semillaCajas(HOY);
  const sesiones = semillaSesiones(HOY);
  const movimientos = semillaMovimientosDeCaja(HOY);
  const pesos = semillaPesos(HOY);

  it("son deterministas y cada colección trae 300 filas o menos", () => {
    expect(semillaSesiones(HOY)).toEqual(sesiones);
    for (const coleccion of [cajas, sesiones, movimientos, pesos]) {
      expect(coleccion.length).toBeGreaterThan(0);
      expect(coleccion.length).toBeLessThanOrEqual(MAXIMO_FILAS);
    }
  });

  it("tres cajas con límite de 20 000; solo la caja-0001 trae usuario y es usr-019", () => {
    expect(cajas.map((c) => [c.id, c.nombre, c.sucursalId])).toEqual([
      ["caja-0001", "Caja 1 Matriz", "suc-001"],
      ["caja-0002", "Caja 2 Matriz", "suc-001"],
      ["caja-0003", "Caja Guadalajara", "suc-002"],
    ]);
    expect(cajas.every((c) => c.limiteDeEfectivo === 20_000)).toBe(true);
    expect(cajas.filter((c) => c.usuarioId !== undefined)).toEqual([
      expect.objectContaining({ id: "caja-0001", usuarioId: "usr-019" }),
    ]);
  });

  it("todo cajero existe y es de la sucursal de su caja", () => {
    const usuarios = new Map(semillaUsuarios(HOY).map((u) => [u.id, u]));
    const cajasPorId = new Map(cajas.map((c) => [c.id, c]));
    for (const sesion of sesiones) {
      const caja = cajasPorId.get(sesion.cajaId);
      expect(usuarios.get(sesion.cajeroId)?.sucursalId).toBe(caja?.sucursalId);
      expect(sesion.sucursalId).toBe(caja?.sucursalId);
    }
  });

  it("ninguna sesión está abierta, ni dos de una caja comparten fecha, y todas son antes de hoy", () => {
    expect(sesiones.every((s) => s.estado === "CERRADA" && s.fecha < HOY)).toBe(true);
    const llaves = sesiones.map((s) => `${s.cajaId}|${s.fecha}`);
    expect(new Set(llaves).size).toBe(llaves.length);
  });

  it("el corte de cada sesión coincide con corteFinal sobre sus movimientos; la mayoría cuadra", () => {
    for (const sesion of sesiones) {
      expect(sesion.corte).toBeDefined();
      if (!sesion.corte) continue;
      expect(sesion.corte).toEqual(
        corteFinal(sesion, movimientos, sesion.corte.conteo, sesion.corte.notas),
      );
    }
    const diferencias = sesiones.map((s) => s.corte?.diferencia);
    expect(diferencias.filter((d) => d === 0).length).toBe(sesiones.length - 2);
    expect(diferencias.filter((d) => d !== 0).sort()).toEqual([-20, 10]);
  });

  it("los movimientos sembrados son retiros, uno por turno y sin ventas", () => {
    expect(movimientos.every((m) => m.tipo === "RETIRO")).toBe(true);
    expect(movimientos.map((m) => m.sesionId)).toEqual(sesiones.map((s) => s.id));
  });

  it("los siete pesos apuntan a productos que existen y que empiezan con una de las cinco palabras", () => {
    const productos = new Map(semillaProductos(HOY).map((p) => [p.id, p]));
    expect(pesos).toHaveLength(7);
    for (const peso of pesos) {
      const descripcion = normalizarBusqueda(
        productos.get(peso.productoId)?.descripcion ?? "",
      );
      expect(PALABRAS_CON_PESO.some((palabra) => descripcion.startsWith(palabra))).toBe(
        true,
      );
      expect(peso.kgPorPieza).toBeGreaterThan(0);
    }
    const conPeso = new Set(pesos.map((p) => p.productoId));
    for (const producto of productos.values()) {
      const descripcion = normalizarBusqueda(producto.descripcion);
      expect(conPeso.has(producto.id)).toBe(
        PALABRAS_CON_PESO.some((palabra) => descripcion.startsWith(palabra)),
      );
    }
  });
});
