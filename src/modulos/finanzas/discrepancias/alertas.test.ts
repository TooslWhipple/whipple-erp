import { describe, expect, it } from "vitest";

import type { OrdenCompra } from "@/modulos/compras";

import type { FilaDiscrepancia } from "./agregados";
import { alertasDiscrepancias } from "./alertas";

const HOY = "2026-12-15";

function fila(
  id: string,
  ultimaRecepcion: string,
  estatus: FilaDiscrepancia["estatus"] = "PENDIENTE",
): FilaDiscrepancia {
  return {
    orden: {
      id,
      folio: `OC-${id}`,
      sucursalId: "suc-001",
      proveedorId: "prov-0004",
      almacenId: "alm-0001",
      fecha: "2026-12-01",
      partidas: [],
      iva: 0,
      cancelada: false,
      emitidaPor: "usr-006",
      creadoEn: "2026-12-01T09:00:00",
      actualizadoEn: "2026-12-01T09:00:00",
    } satisfies OrdenCompra,
    proveedor: "Aceros y Varillas Monterrey",
    ultimaRecepcion,
    totalArticulos: 1_000,
    resumen: {
      totalFacturado: 1_160,
      totalNotasDeCredito: 0,
      totalRecibido: 1_000,
      discrepancia: 160,
    },
    estatus,
    documentos: [],
  };
}

describe("alertasDiscrepancias", () => {
  it("una orden pendiente con recepción de hace 7 días da ATENCION; una de hace 3, no", () => {
    const alertas = alertasDiscrepancias(
      [fila("ord-1", "2026-12-08"), fila("ord-2", "2026-12-12")],
      HOY,
      true,
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({
      id: "finanzas.discrepancia-abierta:ord-1",
      severidad: "ATENCION",
      ruta: "/finanzas/discrepancias?id=ord-1",
      permiso: "finanzas.discrepancias.ver",
      sucursalId: "suc-001",
    });
  });

  it("una conciliada no avisa y con Compras apagado no hay alerta", () => {
    expect(
      alertasDiscrepancias([fila("ord-1", "2026-12-01", "CONCILIADA")], HOY, true),
    ).toEqual([]);
    expect(alertasDiscrepancias([fila("ord-1", "2026-12-01")], HOY, false)).toEqual([]);
  });
});
