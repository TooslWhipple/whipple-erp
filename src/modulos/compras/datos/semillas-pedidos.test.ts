import { describe, expect, it } from "vitest";

import { estadoDeOrden } from "../dominio/compras";
import { pedidosAbiertos, retrasoEnDias } from "../dominio/pedidos";
import { semillaOrdenesCompra } from "./semillas";
import { semillaSeguimientos } from "./semillas-pedidos";

const HOY = "2026-12-07";
const ordenes = semillaOrdenesCompra(HOY);
const seguimientos = semillaSeguimientos(HOY);
const porOrden = new Map(seguimientos.map((s) => [s.ordenId, s]));

describe("semilla de seguimientos", () => {
  it("hay un seguimiento por cada orden no cancelada sembrada y ninguno extra", () => {
    const vigentes = ordenes.filter((o) => !o.cancelada);
    expect(seguimientos).toHaveLength(vigentes.length);
    expect(new Set(seguimientos.map((s) => s.ordenId))).toEqual(
      new Set(vigentes.map((o) => o.id)),
    );
    expect(new Set(seguimientos.map((s) => s.id)).size).toBe(seguimientos.length);
    expect(seguimientos.length).toBeLessThanOrEqual(300);
  });

  it("las recibidas completas están en ENTREGADO, comprometidas en o después de su orden", () => {
    for (const orden of ordenes.filter((o) => estadoDeOrden(o) === "RECIBIDA")) {
      const seguimiento = porOrden.get(orden.id);
      expect(seguimiento?.etapa, orden.id).toBe("ENTREGADO");
      expect(seguimiento && seguimiento.fechaComprometida >= orden.fecha).toBe(true);
      expect(seguimiento?.sucursalId).toBe(orden.sucursalId);
    }
  });

  it("hay al menos 3 pedidos abiertos con retraso y 2 sin él; las abiertas se comprometen a su entrega", () => {
    const abiertos = pedidosAbiertos(ordenes);
    expect(abiertos).toHaveLength(10);
    const retrasos = abiertos.map((orden) => {
      const seguimiento = porOrden.get(orden.id);
      if (!seguimiento) throw new Error(`Sin seguimiento: ${orden.id}`);
      expect(seguimiento.fechaComprometida).toBe(orden.fechaEntrega);
      expect(seguimiento.eta >= seguimiento.fechaComprometida).toBe(true);
      expect(seguimiento.bitacora.length).toBeGreaterThanOrEqual(1);
      expect(seguimiento.bitacora.length).toBeLessThanOrEqual(3);
      return retrasoEnDias(seguimiento, orden, HOY);
    });
    expect(retrasos.filter((d) => d > 0).length).toBeGreaterThanOrEqual(3);
    expect(retrasos.filter((d) => d === 0).length).toBeGreaterThanOrEqual(2);
  });

  it("la orden emitida oc-emi-0004 del proveedor demo prov-0004, en suc-002, tiene retraso y aviso", () => {
    const orden = ordenes.find((o) => o.id === "oc-emi-0004");
    const seguimiento = porOrden.get("oc-emi-0004");
    expect(orden).toMatchObject({ proveedorId: "prov-0004", sucursalId: "suc-002" });
    expect(orden && estadoDeOrden(orden)).toBe("EMITIDA");
    expect(seguimiento?.fechaComprometida).toBeTruthy();
    expect(seguimiento?.bitacora.length).toBeGreaterThanOrEqual(1);
    expect(
      orden && seguimiento && retrasoEnDias(seguimiento, orden, HOY),
    ).toBeGreaterThan(0);
  });

  it("es determinista y se arma con otras fechas de siembra", () => {
    expect(semillaSeguimientos(HOY)).toEqual(seguimientos);
    for (const hoy of ["2026-01-02", "2026-12-15", "2027-03-01"]) {
      expect(semillaSeguimientos(hoy)).toHaveLength(seguimientos.length);
    }
  });
});
