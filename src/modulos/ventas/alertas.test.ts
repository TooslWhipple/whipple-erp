import { describe, expect, it } from "vitest";

import { alertasCotizacionesPorVencer } from "./alertas";
import type { Cotizacion } from "./dominio/tipos";

const HOY = "2026-12-13";

function cotizacion(
  id: string,
  vigencia: string,
  estado: Cotizacion["estado"] = "ENVIADA",
): Cotizacion {
  return {
    id,
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    sucursalId: "suc-001",
    folio: `COT-${id}`,
    fecha: "2026-12-01",
    vendedorId: "usr-010",
    partidas: [],
    tasaIva: 0.16,
    subtotal: 1000,
    descuento: 0,
    iva: 160,
    total: 1160,
    vigencia,
    estado,
  };
}

describe("alertas de cotizaciones por vencer", () => {
  it("una enviada que vence en 5 días o menos sale ATENCION; vencidas y aceptadas no", () => {
    const alertas = alertasCotizacionesPorVencer(
      [
        cotizacion("a", "2026-12-18"),
        cotizacion("b", "2026-12-13"),
        cotizacion("c", "2026-12-19"),
        cotizacion("d", "2026-12-10"),
        cotizacion("e", "2026-12-15", "ACEPTADA"),
      ],
      HOY,
    );
    expect(alertas.map((a) => [a.id, a.severidad])).toEqual([
      ["ventas.cotizacion-por-vencer:a", "ATENCION"],
      ["ventas.cotizacion-por-vencer:b", "ATENCION"],
    ]);
    expect(alertas[0]).toMatchObject({
      ruta: "/ventas/cotizaciones/a",
      permiso: "ventas.cotizaciones.ver",
      fecha: "2026-12-18",
    });
  });
});
