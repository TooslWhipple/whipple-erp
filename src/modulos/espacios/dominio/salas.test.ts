import { describe, expect, it } from "vitest";

import { reserva } from "./fixtures";
import {
  HORAS_DE_FIN,
  HORAS_DE_INICIO,
  diasParaReservar,
  franjasLibres,
  puedeReservar,
  salaOcupadaAhora,
  textoDeFranjas,
} from "./salas";

const SALA = "esp-0010";
const HOY = "2026-12-07";
const TEMPRANO = "2026-12-07T07:00:00-06:00";

describe("franjasLibres", () => {
  it("una sala sin reservas está libre todo el día", () => {
    const huecos = franjasLibres([], SALA, HOY);
    expect(huecos).toEqual([{ desde: 8, hasta: 20 }]);
    expect(textoDeFranjas(huecos)).toBe("Libre todo el día");
  });

  it("dos reservas dejan los huecos unidos", () => {
    const reservas = [
      reserva({ horaInicio: 10, horaFin: 12 }),
      reserva({ id: "res-0002", horaInicio: 12, horaFin: 13 }),
      reserva({ id: "res-0003", horaInicio: 15, horaFin: 17 }),
    ];
    const huecos = franjasLibres(reservas, SALA, HOY);
    expect(huecos).toEqual([
      { desde: 8, hasta: 10 },
      { desde: 13, hasta: 15 },
      { desde: 17, hasta: 20 },
    ]);
    expect(textoDeFranjas(huecos)).toBe("Libre 08:00–10:00, 13:00–15:00 y 17:00–20:00");
  });

  it("ignora otras salas, otros días y las canceladas", () => {
    const reservas = [
      reserva({ espacioId: "otra" }),
      reserva({ fecha: "2026-12-08" }),
      reserva({ estado: "CANCELADA" }),
    ];
    expect(franjasLibres(reservas, SALA, HOY)).toEqual([{ desde: 8, hasta: 20 }]);
  });

  it("ocupada hasta el cierre", () => {
    const reservas = [
      reserva({ horaInicio: 8, horaFin: 12 }),
      reserva({ horaInicio: 12, horaFin: 16 }),
      reserva({ horaInicio: 16, horaFin: 20 }),
    ];
    expect(textoDeFranjas(franjasLibres(reservas, SALA, HOY))).toBe(
      "Ocupada todo el día",
    );
  });
});

describe("puedeReservar", () => {
  const reservas = [reserva({ horaInicio: 10, horaFin: 12 })];

  it("cabe en un hueco libre", () => {
    expect(puedeReservar(reservas, SALA, HOY, 12, 14, TEMPRANO)).toBeNull();
  });

  it("una reserva de una hora puede terminar justo donde empieza otra", () => {
    expect(puedeReservar(reservas, SALA, HOY, 9, 10, TEMPRANO)).toBeNull();
  });

  it("rechaza un traslape de una hora", () => {
    expect(puedeReservar(reservas, SALA, HOY, 11, 13, TEMPRANO)).toBe(
      "La sala ya está reservada de 10:00 a 12:00.",
    );
  });

  it("cuatro horas sí, cinco no", () => {
    expect(puedeReservar([], SALA, HOY, 14, 18, TEMPRANO)).toBeNull();
    expect(puedeReservar([], SALA, HOY, 14, 19, TEMPRANO)).toBe(
      "Una reserva dura como máximo 4 horas.",
    );
  });

  it("una cancelada libera la franja", () => {
    const canceladas = [reserva({ horaInicio: 10, horaFin: 12, estado: "CANCELADA" })];
    expect(puedeReservar(canceladas, SALA, HOY, 10, 12, TEMPRANO)).toBeNull();
  });

  it("rechaza fuera de horario, incluida la que cruza el cierre", () => {
    const motivo = "Las salas se reservan de 08:00 a 20:00.";
    expect(puedeReservar([], SALA, HOY, 7, 9, TEMPRANO)).toBe(motivo);
    expect(puedeReservar([], SALA, HOY, 19, 21, TEMPRANO)).toBe(motivo);
  });

  it("rechaza un fin menor o igual al inicio y horas no enteras", () => {
    const motivo = "La hora de fin debe ser posterior a la de inicio.";
    expect(puedeReservar([], SALA, HOY, 12, 12, TEMPRANO)).toBe(motivo);
    expect(puedeReservar([], SALA, HOY, 12, 11, TEMPRANO)).toBe(motivo);
    expect(puedeReservar([], SALA, HOY, 12.5, 14, TEMPRANO)).toBe(
      "Las salas se reservan por horas completas.",
    );
  });

  it("la franja en curso se reserva; una que ya terminó, no", () => {
    const enCurso = "2026-12-07T13:30:00-06:00";
    expect(puedeReservar([], SALA, HOY, 13, 15, enCurso)).toBeNull();
    expect(puedeReservar([], SALA, HOY, 12, 15, enCurso)).toBe("Esa franja ya pasó.");
    expect(puedeReservar([], SALA, "2026-12-06", 14, 15, enCurso)).toBe(
      "Esa franja ya pasó.",
    );
  });
});

describe("salaOcupadaAhora", () => {
  it("ocupada dentro de una reserva activa y libre fuera", () => {
    const reservas = [reserva({ horaInicio: 10, horaFin: 12 })];
    expect(salaOcupadaAhora(reservas, SALA, "2026-12-07T11:59:00-06:00")).toBe(true);
    expect(salaOcupadaAhora(reservas, SALA, "2026-12-07T12:00:00-06:00")).toBe(false);
  });
});

describe("opciones para reservar", () => {
  it("hoy y los seis días siguientes, y las horas de inicio y de fin del horario", () => {
    expect(diasParaReservar("2026-12-30")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
    ]);
    expect([HORAS_DE_INICIO[0], HORAS_DE_INICIO.at(-1)]).toEqual([8, 19]);
    expect([HORAS_DE_FIN[0], HORAS_DE_FIN.at(-1)]).toEqual([9, 20]);
  });
});
