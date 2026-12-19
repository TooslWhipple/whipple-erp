import { describe, expect, it } from "vitest";

import {
  semillaOrdenesCompra,
  semillaRecepciones,
  type OrdenCompra,
} from "@/modulos/compras";

import type { DocumentoDeProveedor } from "../dominio/discrepancias";
import { semillaDocumentosDeProveedor } from "../datos/semillas-discrepancias";
import { conteoPorEstatus, filasDeDiscrepancias } from "./agregados";

function orden(
  id: string,
  cantidad: number,
  costo: number,
  recibida: number,
  iva: number,
): OrdenCompra {
  return {
    id,
    sucursalId: "suc-001",
    folio: `OC-2026-${id.slice(-4)}`,
    proveedorId: "prov-0004",
    almacenId: "alm-0001",
    fecha: "2026-12-01",
    partidas: [
      {
        id: "p1",
        descripcion: "Varilla",
        unidad: "PZA",
        cantidad,
        costoUnitario: costo,
        cantidadRecibida: recibida,
      },
    ],
    iva,
    cancelada: false,
    emitidaPor: "usr-006",
    creadoEn: "2026-12-01T09:00:00",
    actualizadoEn: "2026-12-01T09:00:00",
  };
}

function factura(ordenId: string, total: number): DocumentoDeProveedor {
  return {
    id: `dpr-${ordenId}`,
    sucursalId: "suc-001",
    ordenId,
    proveedorId: "prov-0004",
    tipo: "FACTURA",
    folio: `F-${ordenId}`,
    fecha: "2026-12-05",
    total,
    creadoEn: "2026-12-05T09:00:00",
    actualizadoEn: "2026-12-05T09:00:00",
  };
}

const PROVEEDORES = new Map([["prov-0004", "Aceros y Varillas Monterrey"]]);

describe("filasDeDiscrepancias", () => {
  it("con 6 de 10 piezas a 100 e IVA de 160 y una factura de 696, la orden queda conciliada", () => {
    const [fila] = filasDeDiscrepancias(
      [orden("ord-0001", 10, 100, 6, 160)],
      [{ ordenId: "ord-0001", fecha: "2026-12-04" }],
      [factura("ord-0001", 696)],
      PROVEEDORES,
    );
    expect(fila.totalArticulos).toBe(696);
    expect(fila.resumen.discrepancia).toBe(0);
    expect(fila.estatus).toBe("CONCILIADA");
    expect(fila.ultimaRecepcion).toBe("2026-12-04");
    expect(fila.proveedor).toBe("Aceros y Varillas Monterrey");
  });

  it("con 1 000 recibido y una factura de 1 160 queda pendiente por 160", () => {
    const [fila] = filasDeDiscrepancias(
      [orden("ord-0002", 10, 100, 10, 0)],
      [],
      [factura("ord-0002", 1_160)],
      PROVEEDORES,
    );
    expect(fila.totalArticulos).toBe(1_000);
    expect(fila.resumen.discrepancia).toBe(160);
    expect(fila.estatus).toBe("PENDIENTE");
  });

  it("una orden con algo recibido y sin documentos sale «Sin documentos»; sin nada recibido o cancelada no sale", () => {
    const filas = filasDeDiscrepancias(
      [
        orden("ord-0003", 10, 100, 2, 32),
        orden("ord-0004", 10, 100, 0, 160),
        { ...orden("ord-0005", 10, 100, 10, 160), cancelada: true },
      ],
      [],
      [],
      PROVEEDORES,
    );
    expect(filas.map((fila) => [fila.orden.id, fila.estatus])).toEqual([
      ["ord-0003", "SIN_DOCUMENTOS"],
    ]);
  });

  it("con las semillas reales hay filas pendientes y conciliadas", () => {
    const hoy = "2026-12-15";
    const filas = filasDeDiscrepancias(
      semillaOrdenesCompra(hoy),
      semillaRecepciones(hoy),
      semillaDocumentosDeProveedor(hoy),
      PROVEEDORES,
    );
    const conteo = conteoPorEstatus(filas);
    expect(conteo.PENDIENTE).toBeGreaterThan(0);
    expect(conteo.CONCILIADA).toBeGreaterThan(0);
    expect(conteo.TODAS).toBe(filas.length);
  });
});
