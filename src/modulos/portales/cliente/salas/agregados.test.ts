import { describe, expect, it } from "vitest";

import {
  semillaEspacios,
  type ReservaDeSala,
  type SedeDeEspacios,
} from "@/modulos/espacios";

import { reservasPorFecha, salasDelDia, salasReservables } from "./agregados";

const HOY = "2026-12-07";
const SEDES: SedeDeEspacios[] = [
  {
    id: "sed-0001",
    sucursalId: "suc-001",
    nombre: "Corporativo Monterrey",
    ciudad: "Monterrey",
    pisos: [],
    creadoEn: HOY,
    actualizadoEn: HOY,
  },
  {
    id: "sed-0002",
    sucursalId: "suc-002",
    nombre: "Providencia Guadalajara",
    ciudad: "Guadalajara",
    pisos: [],
    creadoEn: HOY,
    actualizadoEn: HOY,
  },
];

function reserva(cambios: Partial<ReservaDeSala>): ReservaDeSala {
  return {
    id: "rsv-1",
    sucursalId: "suc-001",
    creadoEn: HOY,
    actualizadoEn: HOY,
    espacioId: "esp-0006",
    clienteId: "cli-otro",
    fecha: HOY,
    horaInicio: 10,
    horaFin: 12,
    estado: "RESERVADA",
    ...cambios,
  };
}

describe("reservar sala en el portal", () => {
  const espacios = semillaEspacios(HOY);

  it("solo las salas reservables de la sede del cliente, sin la identidad de quién reservó", () => {
    const salas = salasReservables(
      espacios,
      SEDES,
      [reserva({}), reserva({ id: "rsv-pasada", fecha: "2026-12-06" })],
      new Set(["sed-0001"]),
      HOY,
    );
    expect(salas.map((s) => [s.sala.id, s.sedeNombre])).toEqual([
      ["esp-0006", "Corporativo Monterrey"],
      ["esp-0012", "Corporativo Monterrey"],
    ]);
    expect(salas[0].ocupacion).toEqual([
      {
        espacioId: "esp-0006",
        fecha: HOY,
        horaInicio: 10,
        horaFin: 12,
        estado: "RESERVADA",
      },
    ]);
    // Guadalajara tiene una sala no reservable en la app: no sale aunque sea su sede.
    expect(
      salasReservables(espacios, SEDES, [], new Set(["sed-0002"]), HOY).map(
        (s) => s.sala.id,
      ),
    ).toEqual(["esp-0018", "esp-0023"]);
    expect(salasReservables(espacios, SEDES, [], new Set(), HOY)).toEqual([]);
  });

  it("los huecos del día elegido", () => {
    const salas = salasReservables(
      espacios,
      SEDES,
      [reserva({})],
      new Set(["sed-0001"]),
      HOY,
    );
    const [deHoy] = salasDelDia(salas, HOY);
    expect(deHoy.texto).toBe("Libre 08:00–10:00 y 12:00–20:00");
    const [deManana] = salasDelDia(salas, "2026-12-08");
    expect(deManana.texto).toBe("Libre todo el día");
  });

  it("las reservas propias por fecha, sin canceladas ni pasadas", () => {
    const grupos = reservasPorFecha(
      [
        reserva({ id: "b", fecha: "2026-12-09", horaInicio: 15, horaFin: 16 }),
        reserva({ id: "a", fecha: "2026-12-09", horaInicio: 9, horaFin: 10 }),
        reserva({ id: "c", fecha: HOY }),
        reserva({ id: "cancelada", fecha: "2026-12-08", estado: "CANCELADA" }),
        reserva({ id: "pasada", fecha: "2026-12-01" }),
      ],
      HOY,
    );
    expect(grupos.map((g) => [g.fecha, g.reservas.map((r) => r.id)])).toEqual([
      [HOY, ["c"]],
      ["2026-12-09", ["a", "b"]],
    ]);
  });
});
