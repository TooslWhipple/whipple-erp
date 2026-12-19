import { describe, expect, it } from "vitest";

import { sumar } from "@/nucleo/dinero";

import { pendientePorRecibir } from "../dominio/compras";
import { llegadasSinGuia } from "../dominio/llegadas";
import { pedidoAbierto } from "../dominio/pedidos";
import { estatusDeRecepcion } from "../dominio/recepciones";
import { semillaOrdenesCompra, semillaRecepciones } from "./semillas";
import { semillaExpedientes, semillaLlegadas } from "./semillas-recepcion";

const HOY = "2026-12-07";
const ordenes = new Map(semillaOrdenesCompra(HOY).map((o) => [o.id, o]));
const recepciones = semillaRecepciones(HOY);
const expedientes = semillaExpedientes(HOY);
const llegadas = semillaLlegadas(HOY);

describe("semilla de expedientes de recepción", () => {
  it("cada expediente apunta a una recepción sembrada o a una orden abierta; hay 3 precapturados", () => {
    for (const expediente of expedientes) {
      if (expediente.recepcionId) {
        const recepcion = recepciones.find((r) => r.id === expediente.recepcionId);
        expect(recepcion?.ordenId, expediente.id).toBe(expediente.ordenId);
      } else {
        const orden = ordenes.get(expediente.ordenId);
        expect(orden && pedidoAbierto(orden), expediente.id).toBe(true);
      }
    }
    expect(expedientes.filter((e) => e.estatus === "PRECAPTURADO")).toHaveLength(3);
    expect(expedientes.filter((e) => e.estatus === "COSTEADO")).toHaveLength(15);
    expect(new Set(expedientes.map((e) => e.id)).size).toBe(expedientes.length);
  });

  it("cada costeado reparte exactos sus gastos", () => {
    for (const expediente of expedientes.filter((e) => e.estatus === "COSTEADO")) {
      const total = sumar(expediente.gastos.map((g) => g.importe));
      expect(expediente.costeo?.totalGastos).toBe(total);
      expect(sumar(expediente.costeo?.lineas.map((l) => l.gasto) ?? [])).toBe(total);
    }
  });

  it("las recepciones sin expediente salen CAPTURADO", () => {
    const conExpediente = new Set(expedientes.map((e) => e.recepcionId));
    const sinExpediente = recepciones.filter((r) => !conExpediente.has(r.id));
    expect(sinExpediente.length).toBe(recepciones.length - 15);
    for (const recepcion of sinExpediente) {
      expect(estatusDeRecepcion(recepcion, expedientes)).toBe("CAPTURADO");
    }
  });

  it("las precapturas no rebasan lo pendiente de su orden", () => {
    for (const expediente of expedientes.filter((e) => e.estatus === "PRECAPTURADO")) {
      const orden = ordenes.get(expediente.ordenId);
      if (!orden) throw new Error(`Sin orden: ${expediente.ordenId}`);
      const pendientes = new Map(pendientePorRecibir(orden).map((p) => [p.partidaId, p]));
      expect(expediente.lineas.length).toBeGreaterThan(0);
      for (const linea of expediente.lineas) {
        expect(linea.cantidad).toBeGreaterThan(0);
        expect(linea.cantidad).toBeLessThanOrEqual(
          pendientes.get(linea.partidaId)?.pendiente ?? 0,
        );
      }
    }
  });
});

describe("semilla de llegadas", () => {
  it("llegadasSinGuia con 1 día devuelve 2, una por sucursal, y hay una de hoy", () => {
    const sinGuia = llegadasSinGuia(llegadas, HOY, 1);
    expect(sinGuia).toHaveLength(2);
    expect(new Set(sinGuia.map((l) => l.sucursalId))).toEqual(
      new Set(["suc-001", "suc-002"]),
    );
    expect(llegadas.filter((l) => l.llegoEn.startsWith(HOY))).toHaveLength(1);
    for (const llegada of llegadas) {
      const orden = ordenes.get(llegada.ordenId);
      expect(orden && pedidoAbierto(orden)).toBe(true);
      expect(llegada.fotosGuia).toEqual([]);
      expect(llegada.sucursalId).toBe(orden?.sucursalId);
    }
  });

  it("ninguna colección pasa de 300 filas y es determinista", () => {
    expect(expedientes.length).toBeLessThanOrEqual(300);
    expect(llegadas.length).toBeLessThanOrEqual(300);
    expect(semillaExpedientes(HOY)).toEqual(expedientes);
    expect(semillaLlegadas(HOY)).toEqual(llegadas);
  });
});
