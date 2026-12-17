import { describe, expect, it } from "vitest";

import { crearServicio, hito } from "./fixtures";
import {
  ESTADOS_DE_SERVICIO,
  HITOS_DE_TRAZABILIDAD,
  avanceDelServicio,
  esCancelable,
  estaActivo,
  eventosDeTrazabilidad,
  siguienteEstado,
  transicionValida,
} from "./trazabilidad";

describe("ciclo de trazabilidad", () => {
  it("avanza en el orden de la decisión 5 y termina en planta", () => {
    expect(ESTADOS_DE_SERVICIO).toEqual([
      "PENDIENTE",
      "ASIGNADO",
      "EN_CAMINO",
      "RECOLECTADO",
      "EN_ALMACEN",
      "SALIO_DE_ALMACEN",
      "EN_PLANTA",
      "CANCELADO",
    ]);
    expect(HITOS_DE_TRAZABILIDAD).toEqual([
      "RECOLECTADO",
      "EN_ALMACEN",
      "SALIO_DE_ALMACEN",
      "EN_PLANTA",
    ]);
    expect(siguienteEstado("PENDIENTE")).toBe("ASIGNADO");
    expect(siguienteEstado("SALIO_DE_ALMACEN")).toBe("EN_PLANTA");
    expect(siguienteEstado("EN_PLANTA")).toBeUndefined();
    expect(siguienteEstado("CANCELADO")).toBeUndefined();
  });

  it("solo admite el siguiente estado: saltarse uno no es válido", () => {
    expect(transicionValida("ASIGNADO", "EN_CAMINO")).toBe(true);
    expect(transicionValida("ASIGNADO", "RECOLECTADO")).toBe(false);
    expect(transicionValida("RECOLECTADO", "EN_PLANTA")).toBe(false);
    expect(transicionValida("EN_ALMACEN", "RECOLECTADO")).toBe(false);
    expect(transicionValida("CANCELADO", "PENDIENTE")).toBe(false);
  });

  it("cancela desde pendiente o asignado; en camino, recolectado y posteriores no", () => {
    expect(transicionValida("PENDIENTE", "CANCELADO")).toBe(true);
    expect(transicionValida("ASIGNADO", "CANCELADO")).toBe(true);
    for (const estado of [
      "EN_CAMINO",
      "RECOLECTADO",
      "EN_ALMACEN",
      "SALIO_DE_ALMACEN",
      "EN_PLANTA",
      "CANCELADO",
    ] as const) {
      expect(esCancelable(estado)).toBe(false);
    }
  });

  it("activo es asignado o en camino", () => {
    expect(estaActivo({ estado: "ASIGNADO" })).toBe(true);
    expect(estaActivo({ estado: "EN_CAMINO" })).toBe(true);
    expect(estaActivo({ estado: "PENDIENTE" })).toBe(false);
    expect(estaActivo({ estado: "RECOLECTADO" })).toBe(false);
  });

  it("el avance va de 0 a 1 y un cancelado no avanza", () => {
    expect(avanceDelServicio("PENDIENTE")).toBe(0);
    expect(avanceDelServicio("EN_PLANTA")).toBe(1);
    expect(avanceDelServicio("CANCELADO")).toBe(0);
  });
});

describe("eventosDeTrazabilidad", () => {
  it("salen del más antiguo al más reciente, con la fecha sin hora y el folio y la hora en el detalle", () => {
    const servicio = crearServicio({
      folio: "REC-2026-0007",
      estado: "EN_PLANTA",
      hitos: [
        hito("EN_PLANTA", "2026-01-03", "16:40"),
        hito("RECOLECTADO", "2026-01-02", "09:15"),
        hito("SALIO_DE_ALMACEN", "2026-01-03", "08:05"),
        hito("EN_ALMACEN", "2026-01-02", "13:30"),
      ],
    });
    const eventos = eventosDeTrazabilidad(servicio);
    expect(eventos.map((e) => e.titulo)).toEqual([
      "Recolectado",
      "Entró a almacén",
      "Salió de almacén",
      "Llegó a planta tratadora",
    ]);
    expect(eventos[0].fecha).toBe("2026-01-02");
    expect(eventos[0].detalle).toBe("REC-2026-0007 · 09:15");
    expect(eventos[3].detalle).toBe("REC-2026-0007 · 16:40");
  });

  it("sin hitos no hay eventos", () => {
    expect(eventosDeTrazabilidad(crearServicio())).toEqual([]);
  });
});
