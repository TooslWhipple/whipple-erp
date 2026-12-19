import { describe, expect, it } from "vitest";

import { espacio, reserva } from "../dominio/fixtures";
import type { VisitaDeRecepcion } from "../dominio/tipos";
import { indicadoresDeRecepcion, reservasDelDia, visitasDeLaSede } from "./agregados";

const HOY = "2026-12-07";
const AHORA = "2026-12-07T12:30:00-06:00";

function visita(cambios: Partial<VisitaDeRecepcion>): VisitaDeRecepcion {
  return {
    id: "vis-0001",
    sucursalId: "suc-001",
    creadoEn: `${HOY}T08:00:00`,
    actualizadoEn: `${HOY}T08:00:00`,
    sedeId: "sed-0001",
    nombre: "Visitante",
    anfitrion: "Oficina 101",
    motivo: "Junta",
    llegadaEl: `${HOY}T09:00:00`,
    ...cambios,
  };
}

const VISITAS = [
  visita({ id: "dentro", llegadaEl: `${HOY}T10:00:00` }),
  visita({ id: "salio", llegadaEl: `${HOY}T09:00:00`, salidaEl: `${HOY}T09:30:00` }),
  visita({ id: "de-ayer-dentro", llegadaEl: "2026-12-06T18:00:00" }),
  visita({
    id: "de-ayer",
    llegadaEl: "2026-12-06T10:00:00",
    salidaEl: "2026-12-06T11:00:00",
  }),
  visita({ id: "otra-sede", sedeId: "sed-0002" }),
];

const SALAS = [
  espacio({ id: "sala-a", tipo: "SALA_DE_JUNTAS" }),
  espacio({ id: "sala-b", tipo: "SALA_DE_JUNTAS" }),
  espacio({ id: "sala-otra", tipo: "SALA_DE_JUNTAS", sedeId: "sed-0002" }),
];

const RESERVAS = [
  reserva({ id: "tarde", espacioId: "sala-a", horaInicio: 16, horaFin: 17 }),
  reserva({ id: "temprano", espacioId: "sala-b", horaInicio: 9, horaFin: 10 }),
  reserva({
    id: "en-curso",
    espacioId: "sala-a",
    horaInicio: 12,
    horaFin: 14,
    estado: "EN_CURSO",
  }),
  reserva({ id: "cancelada", espacioId: "sala-a", estado: "CANCELADA" }),
  reserva({ id: "manana", espacioId: "sala-a", fecha: "2026-12-08" }),
  reserva({ id: "otra-sede", espacioId: "sala-otra" }),
];

describe("recepción", () => {
  it("lista primero los visitantes dentro y luego las salidas de hoy, solo de la sede", () => {
    expect(visitasDeLaSede(VISITAS, "sed-0001", HOY).map((v) => v.id)).toEqual([
      "dentro",
      "de-ayer-dentro",
      "salio",
    ]);
  });

  it("las reservas de la sede elegida y de hoy, ordenadas por hora, sin canceladas", () => {
    expect(reservasDelDia(RESERVAS, SALAS, "sed-0001", HOY).map((r) => r.id)).toEqual([
      "temprano",
      "en-curso",
      "tarde",
    ]);
  });

  it("cuenta visitantes dentro y check-ins pendientes del día", () => {
    const visitas = visitasDeLaSede(VISITAS, "sed-0001", HOY);
    const reservas = reservasDelDia(RESERVAS, SALAS, "sed-0001", HOY);
    expect(indicadoresDeRecepcion(visitas, reservas, HOY, AHORA)).toEqual({
      dentro: 2,
      visitasDeHoy: 2,
      reservasDeHoy: 3,
      checkInsPendientes: 1,
    });
  });
});
