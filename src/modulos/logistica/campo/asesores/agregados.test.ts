import { describe, expect, it } from "vitest";

import type { CuentaPorCobrar } from "@/modulos/finanzas";

import { crearRuta, paradasCon } from "../../dominio/fixtures";
import type { AccionEnCola } from "../dominio/asesores";
import { resumenDelCierre } from "../dominio/asesores";
import {
  clientesDeLaRuta,
  facturasPorCobrar,
  filasDeCola,
  textosDelCierre,
} from "./agregados";

const HOY = "2026-12-07";
const MOMENTO = "2026-12-07T10:00:00";

function cuenta(parcial: Partial<CuentaPorCobrar>): CuentaPorCobrar {
  return {
    id: "cxc-1",
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    clienteId: "cli-1",
    folio: "A-1",
    descripcion: "Factura",
    fechaEmision: "2026-11-01",
    subtotal: 1000,
    iva: 160,
    total: 1160,
    pagado: 0,
    saldo: 1160,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    ...parcial,
  };
}

function accion(id: string, parcial: Partial<AccionEnCola>): AccionEnCola {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    usuarioId: "usr-010",
    accion: { tipo: "VISITA", rutaId: "rut-1", paradaId: "p-1" },
    estado: "PENDIENTE",
    ...parcial,
  };
}

describe("pantallas de la app de asesores", () => {
  it("los clientes de la ruta traen su estado y el avance", () => {
    const ruta = crearRuta({
      paradas: paradasCon(["VISITADA", "PENDIENTE", "PENDIENTE"]),
    });
    const { clientes, avance } = clientesDeLaRuta(ruta, (id) => `Cliente ${id}`);
    expect(clientes.map((c) => [c.cliente, c.etiqueta, c.pendiente])).toEqual([
      ["Cliente cli-1", "Visitada", false],
      ["Cliente cli-2", "Pendiente", true],
      ["Cliente cli-3", "Pendiente", true],
    ]);
    expect(avance).toBe("1 de 3 visitas");
  });

  it("una factura vencida y otra por vencer con su saldo, sin las pagadas ni de otro cliente", () => {
    const filas = facturasPorCobrar(
      [
        cuenta({ id: "cxc-2", folio: "A-2", fechaVencimiento: "2026-12-20", saldo: 400 }),
        cuenta({ id: "cxc-1", folio: "A-1", fechaVencimiento: "2026-12-01" }),
        cuenta({ id: "cxc-3", folio: "A-3", saldo: 0 }),
        cuenta({ id: "cxc-4", folio: "A-4", clienteId: "cli-9" }),
      ],
      "cli-1",
      HOY,
    );
    expect(filas.map((f) => [f.folio, f.etiqueta, f.saldo])).toEqual([
      ["A-1", "Vencida", 1160],
      ["A-2", "Por vencer", 400],
    ]);
  });

  it("el resumen del cierre trae el efectivo sugerido", () => {
    const resumen = resumenDelCierre({
      usuarioId: "usr-010",
      hoy: HOY,
      pedidos: [{ vendedorId: "usr-010", fecha: HOY, estado: "ABIERTO", total: 1500 }],
      pagos: [
        {
          tipo: "COBRO",
          registradoPor: "usr-010",
          fecha: HOY,
          metodo: "EFECTIVO",
          monto: 700,
        },
      ],
      tickets: [],
      paradas: paradasCon(["VISITADA", "PENDIENTE"]),
    });
    const textos = textosDelCierre(resumen);
    expect(textos.efectivoSugerido).toContain("700");
    expect(textos.pedidos).toMatch(/^1 pedido · /);
    expect(textos.visitas).toBe("1 de 2 visitas");
  });

  it("la cola trae sus tres estados, de la más reciente a la más antigua", () => {
    const { filas, resumen } = filasDeCola([
      accion("cla-1", { estado: "SINCRONIZADA", resultado: "Pedido PED-1" }),
      accion("cla-2", { estado: "FALLIDA", error: "Ese día no hay cobros que cerrar." }),
      accion("cla-3", { estado: "PENDIENTE" }),
    ]);
    expect(filas.map((f) => [f.id, f.etiqueta, f.detalle, f.puedeReintentar])).toEqual([
      ["cla-3", "Se sincroniza al tener señal", undefined, false],
      ["cla-2", "Falló", "Ese día no hay cobros que cerrar.", true],
      ["cla-1", "Sincronizada", "Pedido PED-1", false],
    ]);
    expect(resumen).toEqual({ pendientes: 1, sincronizadas: 1, fallidas: 1 });
  });
});
