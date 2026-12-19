import { describe, expect, it } from "vitest";

import type { Cliente } from "@/modulos/catalogos";

import type { LineaDeCredito } from "../dominio/credito";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { filasDeLineas, filtrarLineas, vistaDeCliente } from "./agregados";

const HOY = "2026-12-15";
const MOMENTO = "2026-12-01T10:00:00";

function cliente(id: string, nombre: string): Cliente {
  return {
    id,
    nombre,
    rfc: "FES120315AB1",
    tipoPersona: "MORAL",
    diasCredito: 30,
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

function linea(id: string, clienteId: string, cambios: Partial<LineaDeCredito> = {}) {
  return {
    id,
    clienteId,
    limite: 100_000,
    plazoDias: 30,
    estado: "ACTIVA",
    vigenteDesde: "2026-01-01",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  } satisfies LineaDeCredito;
}

function cuenta(id: string, clienteId: string, saldo: number): CuentaPorCobrar {
  return {
    id,
    sucursalId: "suc-001",
    folio: id,
    descripcion: "Venta",
    fechaEmision: "2026-12-01",
    fechaVencimiento: "2026-12-31",
    subtotal: saldo,
    iva: 0,
    total: saldo,
    pagado: 0,
    saldo,
    moneda: "MXN",
    cancelada: false,
    origen: "FACTURA_VENTA",
    clienteId,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const CLIENTES = [
  cliente("cli-1", "Al corriente"),
  cliente("cli-2", "Rebasada"),
  cliente("cli-3", "Suspendida"),
  cliente("cli-4", "Sin línea"),
];
const LINEAS = [
  linea("lin-1", "cli-1"),
  linea("lin-2", "cli-2", { limite: 50_000 }),
  linea("lin-3", "cli-3", { estado: "SUSPENDIDA" }),
];
const CUENTAS = [
  cuenta("a", "cli-1", 38_000),
  cuenta("b", "cli-2", 45_000),
  cuenta("c", "cli-2", 20_000),
  cuenta("d", "cli-4", 12_000),
];

describe("agregados de crédito", () => {
  const filas = filasDeLineas(LINEAS, CLIENTES, CUENTAS, HOY);

  it("el filtro por semáforo trae la suya", () => {
    const de = (semaforo: Parameters<typeof filtrarLineas>[1]) =>
      filtrarLineas(filas, semaforo, "").map((fila) => fila.linea.id);
    expect(de("AL_CORRIENTE")).toEqual(["lin-1"]);
    expect(de("REBASADA")).toEqual(["lin-2"]);
    expect(de("SUSPENDIDA")).toEqual(["lin-3"]);
    expect(filtrarLineas(filas, "TODOS", "rebas").map((f) => f.linea.id)).toEqual([
      "lin-2",
    ]);
  });

  it("el disponible de una línea de 100 000 con 38 000 usados es 62%", () => {
    const fila = filas.find((f) => f.linea.id === "lin-1");
    expect(fila?.resumen.porcentajeDisponible).toBeCloseTo(0.62, 5);
  });

  it("un cliente sin línea abre su panel con cartera y sin medidor", () => {
    const vista = vistaDeCliente(
      "cli-4",
      {
        clientes: CLIENTES,
        lineas: LINEAS,
        cuentas: CUENTAS,
        pagos: [],
        solicitudes: [],
      },
      HOY,
    );
    expect(vista?.resumen).toMatchObject({ saldo: 12_000, semaforo: "SIN_LINEA" });
    expect(vista?.resumen.porcentajeDisponible).toBeUndefined();
    expect(vista?.estado.saldoActual).toBe(12_000);
    expect(vista?.validaciones).toHaveLength(4);
  });

  it("la rebasada y la suspendida no están autorizadas para vender", () => {
    const datos = {
      clientes: CLIENTES,
      lineas: LINEAS,
      cuentas: CUENTAS,
      pagos: [],
      solicitudes: [],
    };
    expect(vistaDeCliente("cli-1", datos, HOY)?.autorizacion.autorizado).toBe(true);
    expect(vistaDeCliente("cli-2", datos, HOY)?.autorizacion.autorizado).toBe(false);
    expect(vistaDeCliente("cli-3", datos, HOY)?.autorizacion.autorizado).toBe(false);
    expect(vistaDeCliente("cli-9", datos, HOY)).toBeUndefined();
  });
});
