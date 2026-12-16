import { describe, expect, it } from "vitest";

import { filtrarDanos } from "@/modulos/inventario";

import { filasDeDanos, resumenDeDanos } from "./danos";
import { OTRO_PROVEEDOR, PROVEEDOR, unDano, unProducto } from "./fixtures";

describe("mercancía dañada del proveedor", () => {
  it("con daños de dos proveedores solo salen los suyos", () => {
    const danos = [
      unDano(),
      unDano({ id: "dan-2", folio: "DAN-2026-0002", proveedorId: OTRO_PROVEEDOR }),
    ];
    expect(
      filasDeDanos(danos, [unProducto()], PROVEEDOR, "TODOS").map((f) => f.id),
    ).toEqual(["dan-1"]);
  });

  it("un daño de 3 piezas a costo 100 con devolución al proveedor muestra cargo 300 pendiente", () => {
    const [fila] = filasDeDanos([unDano()], [unProducto()], PROVEEDOR, "TODOS");
    expect(fila).toMatchObject({
      clave: "VAR-38",
      producto: "Varilla corrugada 3/8",
      piezas: 3,
      cargo: 300,
      estadoCargo: "PENDIENTE",
    });
    expect(resumenDeDanos([unDano()], PROVEEDOR)).toEqual({
      registros: 1,
      piezas: 3,
      importe: 300,
      cargoPendiente: 300,
      cargoDescontado: 0,
    });
  });

  it("un daño cancelado no suma en el resumen ni da cargo", () => {
    const danos = [
      unDano(),
      unDano({
        id: "dan-2",
        folio: "DAN-2026-0002",
        fecha: "2026-11-20",
        estatus: "CANCELADA",
        cantidad: 5,
      }),
    ];
    const cancelado = filasDeDanos(danos, [unProducto()], PROVEEDOR, "CANCELADAS");
    expect(cancelado).toHaveLength(1);
    expect(cancelado[0]).toMatchObject({ cargo: 0, estadoCargo: "SIN_CARGO" });
    expect(resumenDeDanos(danos, PROVEEDOR)).toMatchObject({
      registros: 1,
      piezas: 3,
      importe: 300,
      cargoPendiente: 300,
    });
  });

  it("un cargo ya descontado sale como descontado", () => {
    const descontado = unDano({
      estatus: "FINALIZADA",
      cargoDescontadoEn: "2026-12-05",
    });
    expect(resumenDeDanos([descontado], PROVEEDOR)).toMatchObject({
      cargoPendiente: 0,
      cargoDescontado: 300,
    });
  });

  it("la pestaña Finalizadas, pedida con filtrarDanos del 10, deja solo los finalizados", () => {
    const danos = [
      unDano(),
      unDano({ id: "dan-2", folio: "DAN-2026-0002", estatus: "FINALIZADA" }),
      unDano({ id: "dan-3", folio: "DAN-2026-0003", estatus: "REALIZANDO" }),
    ];
    const filas = filasDeDanos(danos, [unProducto()], PROVEEDOR, "FINALIZADAS");
    expect(filas.map((f) => f.id)).toEqual(
      filtrarDanos(danos, "FINALIZADAS").map((d) => d.id),
    );
    expect(filas.map((f) => f.estatus)).toEqual(["FINALIZADA"]);
  });

  it("no lleva evidencia, almacén ni quién lo registró, y tolera un producto fuera del catálogo", () => {
    const [fila] = filasDeDanos([unDano()], [], PROVEEDOR, "TODOS");
    for (const prohibido of ["adjuntos", "almacenId", "registradoPor", "sucursalId"]) {
      expect(fila, prohibido).not.toHaveProperty(prohibido);
    }
    expect(fila).not.toHaveProperty("clave");
  });

  it("sin daños el resumen queda en cero", () => {
    expect(resumenDeDanos([], PROVEEDOR)).toEqual({
      registros: 0,
      piezas: 0,
      importe: 0,
      cargoPendiente: 0,
      cargoDescontado: 0,
    });
  });
});
