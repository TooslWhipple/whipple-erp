import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import type { Producto } from "@/modulos/catalogos";

import type { Cotizacion } from "../dominio/tipos";
import { CUALQUIER_VENDEDOR } from "../dominio/visibilidad";
import {
  conteoPorEstado,
  cotizacionesVisibles,
  filtrarPorEstado,
  importeEnEstado,
  nombreDestinatario,
  productosVendibles,
} from "./agregados";

const HOY = "2026-12-07";

function cotizacion(cambios: Partial<Cotizacion> = {}): Cotizacion {
  return {
    id: "cot-0001",
    sucursalId: "suc-001",
    folio: "COT-2026-0001",
    fecha: "2026-12-01",
    vigencia: "2026-12-16",
    vendedorId: "usr-010",
    clienteId: "cli-0001",
    partidas: [],
    tasaIva: TASA_IVA,
    subtotal: 100,
    descuento: 0,
    iva: 16,
    total: 116,
    estado: "ENVIADA",
    creadoEn: "2026-12-01T10:00:00",
    actualizadoEn: "2026-12-01T10:00:00",
    ...cambios,
  };
}

const COTIZACIONES = [
  cotizacion({ id: "c1" }),
  cotizacion({ id: "c2", vigencia: "2026-12-05" }),
  cotizacion({ id: "c3", estado: "BORRADOR", vendedorId: "usr-011" }),
  cotizacion({ id: "c4", estado: "ACEPTADA", total: 500 }),
];

describe("cotizaciones", () => {
  it("cuenta por estado visible: una enviada con vigencia pasada es vencida", () => {
    const conteo = conteoPorEstado(COTIZACIONES, HOY);
    expect(conteo).toMatchObject({
      TODAS: 4,
      ENVIADA: 1,
      VENCIDA: 1,
      BORRADOR: 1,
      ACEPTADA: 1,
    });
    expect(filtrarPorEstado(COTIZACIONES, "VENCIDA", HOY).map((c) => c.id)).toEqual([
      "c2",
    ]);
    expect(importeEnEstado(COTIZACIONES, "ACEPTADA", HOY)).toBe(500);
  });

  it("un vendedor sin ver-equipo solo ve las suyas", () => {
    expect(
      cotizacionesVisibles(
        COTIZACIONES,
        { usuarioId: "usr-011", verEquipo: false },
        "usr-010",
      ),
    ).toHaveLength(1);
    expect(
      cotizacionesVisibles(
        COTIZACIONES,
        { usuarioId: "usr-001", verEquipo: true },
        CUALQUIER_VENDEDOR,
      ),
    ).toHaveLength(4);
  });

  it("nombra al cliente o al prospecto", () => {
    const clientes = [{ id: "cli-0001", nombre: "Aceros" }];
    const prospectos = [{ id: "pros-0001", empresa: "Naves" }];
    expect(nombreDestinatario({ clienteId: "cli-0001" }, clientes, prospectos)).toBe(
      "Aceros",
    );
    expect(nombreDestinatario({ prospectoId: "pros-0001" }, clientes, prospectos)).toBe(
      "Naves (prospecto)",
    );
  });

  it("solo ofrece productos activos en MXN", () => {
    const base = { activo: true, moneda: "MXN" } as Producto;
    const productos = [
      { ...base, id: "p1", clave: "B" },
      { ...base, id: "p2", clave: "A", moneda: "USD" },
      { ...base, id: "p3", clave: "C", activo: false },
      { ...base, id: "p4", clave: "A" },
    ] as Producto[];
    expect(productosVendibles(productos).map((p) => p.id)).toEqual(["p4", "p1"]);
  });
});
