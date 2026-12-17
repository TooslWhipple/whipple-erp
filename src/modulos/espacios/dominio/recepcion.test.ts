import { describe, expect, it } from "vitest";

import { reserva } from "./fixtures";
import {
  puedeHacerCheckIn,
  puedeHacerCheckOut,
  textoDeEstancia,
  visitasAbiertas,
} from "./recepcion";
import type { VisitaDeRecepcion } from "./tipos";

const DE_10_A_12 = reserva({ horaInicio: 10, horaFin: 12 });

function visita(cambios: Partial<VisitaDeRecepcion> = {}): VisitaDeRecepcion {
  return {
    id: "vis-0001",
    sucursalId: "suc-001",
    creadoEn: "2026-12-07T09:00:00-06:00",
    actualizadoEn: "2026-12-07T09:00:00-06:00",
    sedeId: "sed-0001",
    nombre: "Ana Pérez",
    anfitrion: "Oficina 101",
    motivo: "Junta",
    llegadaEl: "2026-12-07T10:15:00-06:00",
    ...cambios,
  };
}

describe("puedeHacerCheckIn", () => {
  it("abre 15 minutos antes del inicio y no 16", () => {
    expect(puedeHacerCheckIn(DE_10_A_12, "2026-12-07T09:45:00-06:00")).toBeNull();
    expect(puedeHacerCheckIn(DE_10_A_12, "2026-12-07T09:44:00-06:00")).toBe(
      "El check-in abre 15 minutos antes de las 10:00.",
    );
  });

  it("se puede durante la reserva y no al terminar", () => {
    expect(puedeHacerCheckIn(DE_10_A_12, "2026-12-07T11:59:00-06:00")).toBeNull();
    expect(puedeHacerCheckIn(DE_10_A_12, "2026-12-07T12:00:00-06:00")).toBe(
      "La reserva ya terminó.",
    );
  });

  it("rechaza fuera de la fecha de la reserva", () => {
    expect(puedeHacerCheckIn(DE_10_A_12, "2026-12-06T10:00:00-06:00")).toBe(
      "El check-in abre 15 minutos antes de las 10:00.",
    );
    expect(puedeHacerCheckIn(DE_10_A_12, "2026-12-08T10:00:00-06:00")).toBe(
      "La reserva ya terminó.",
    );
  });

  it("solo en una reserva pendiente", () => {
    expect(
      puedeHacerCheckIn(
        { ...DE_10_A_12, estado: "EN_CURSO" },
        "2026-12-07T10:00:00-06:00",
      ),
    ).toBe("Solo una reserva pendiente admite check-in.");
  });
});

describe("puedeHacerCheckOut", () => {
  it("solo en curso", () => {
    expect(puedeHacerCheckOut({ estado: "EN_CURSO" })).toBeNull();
    expect(puedeHacerCheckOut({ estado: "RESERVADA" })).toBe(
      "Solo una reserva en curso admite check-out.",
    );
    expect(puedeHacerCheckOut({ estado: "COMPLETADA" })).not.toBeNull();
  });
});

describe("visitas", () => {
  it("las abiertas son las que no tienen salida, de la más reciente a la más antigua", () => {
    const visitas = [
      visita({ id: "a", llegadaEl: "2026-12-07T09:00:00-06:00" }),
      visita({ id: "b", salidaEl: "2026-12-07T11:00:00-06:00" }),
      visita({ id: "c", llegadaEl: "2026-12-07T11:30:00-06:00" }),
    ];
    expect(visitasAbiertas(visitas).map((v) => v.id)).toEqual(["c", "a"]);
  });

  it("el texto de estancia, dentro y con salida", () => {
    expect(textoDeEstancia(visita(), "2026-12-07T11:35:00-06:00")).toBe(
      "Dentro desde 10:15 · 1 h 20 min",
    );
    expect(
      textoDeEstancia(
        visita({ salidaEl: "2026-12-07T10:40:00-06:00" }),
        "2026-12-07T12:00:00-06:00",
      ),
    ).toBe("10:15–10:40 · 25 min");
  });
});
