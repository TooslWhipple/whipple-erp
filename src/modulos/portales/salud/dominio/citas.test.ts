import { describe, expect, it } from "vitest";

import { unMedico, unPaciente, unaCita } from "./fixtures";
import {
  avisoDeCita,
  estadoVisibleDeCita,
  horariosDisponibles,
  motivoParaNoAgendar,
  motivoParaNoCancelar,
  proximaCita,
  ETIQUETA_ESTADO_CITA,
} from "./citas";
import type { EntradaDeCita } from "./tipos";

// 2026-12-07 es lunes; 2026-12-12 es sábado.
const LUNES_10_15 = "2026-12-07T10:15:00-06:00";
const LUNES_08_00 = "2026-12-07T08:00:00-06:00";

describe("horarios disponibles", () => {
  it("un médico de 09:00 a 11:00 con citas de 30 minutos ofrece 4 horarios", () => {
    expect(horariosDisponibles(unMedico(), [], "2026-12-08", LUNES_08_00)).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "10:30",
    ]);
  });

  it("quita el horario ocupado por otro paciente", () => {
    const ocupados = [{ medicoId: "med-1", fecha: "2026-12-08", hora: "09:30" }];
    expect(horariosDisponibles(unMedico(), ocupados, "2026-12-08", LUNES_08_00)).toEqual([
      "09:00",
      "10:00",
      "10:30",
    ]);
  });

  it("el ocupado de otro médico no estorba", () => {
    const ocupados = [{ medicoId: "med-2", fecha: "2026-12-08", hora: "09:30" }];
    expect(
      horariosDisponibles(unMedico(), ocupados, "2026-12-08", LUNES_08_00),
    ).toHaveLength(4);
  });

  it("un sábado no ofrece nada a un médico de lunes a viernes y sí a uno de los siete días", () => {
    expect(horariosDisponibles(unMedico(), [], "2026-12-12", LUNES_08_00)).toEqual([]);
    const todosLosDias = unMedico({ diasDeConsulta: [1, 2, 3, 4, 5, 6, 7] });
    expect(horariosDisponibles(todosLosDias, [], "2026-12-12", LUNES_08_00)).toHaveLength(
      4,
    );
  });

  it("a las 10:15 de hoy no ofrece las 09:00 ni las 10:00", () => {
    expect(horariosDisponibles(unMedico(), [], "2026-12-07", LUNES_10_15)).toEqual([
      "10:30",
    ]);
  });

  it("un día pasado no ofrece nada", () => {
    expect(horariosDisponibles(unMedico(), [], "2026-12-04", LUNES_08_00)).toEqual([]);
  });
});

describe("agendar", () => {
  const entrada = (parcial: Partial<EntradaDeCita> = {}): EntradaDeCita => ({
    medicoId: "med-1",
    fecha: "2026-12-08",
    hora: "09:00",
    motivo: "Revisión",
    ...parcial,
  });

  it("acepta un horario libre", () => {
    expect(
      motivoParaNoAgendar(entrada(), unMedico(), [], [], LUNES_08_00),
    ).toBeUndefined();
  });

  it("rechaza un horario ocupado o fuera de la jornada", () => {
    const ocupados = [{ medicoId: "med-1", fecha: "2026-12-08", hora: "09:00" }];
    expect(motivoParaNoAgendar(entrada(), unMedico(), ocupados, [], LUNES_08_00)).toMatch(
      /ya no está disponible/,
    );
    expect(
      motivoParaNoAgendar(entrada({ hora: "15:00" }), unMedico(), [], [], LUNES_08_00),
    ).toMatch(/ya no está disponible/);
  });

  it("rechaza una segunda cita con el mismo médico el mismo día", () => {
    const previa = unaCita({ fecha: "2026-12-08", hora: "10:00" });
    expect(motivoParaNoAgendar(entrada(), unMedico(), [], [previa], LUNES_08_00)).toMatch(
      /con este médico ese día/,
    );
  });

  it("rechaza dos citas a la misma hora con médicos distintos", () => {
    const previa = unaCita({ medicoId: "med-2", fecha: "2026-12-08", hora: "09:00" });
    expect(motivoParaNoAgendar(entrada(), unMedico(), [], [previa], LUNES_08_00)).toMatch(
      /a esa hora/,
    );
  });

  it("una cita cancelada de antes no estorba", () => {
    const previa = unaCita({ fecha: "2026-12-08", hora: "09:00", estado: "CANCELADA" });
    expect(
      motivoParaNoAgendar(entrada(), unMedico(), [], [previa], LUNES_08_00),
    ).toBeUndefined();
  });

  it("a 31 días se rechaza y a 30 se acepta", () => {
    const abierto = unMedico({ diasDeConsulta: [1, 2, 3, 4, 5, 6, 7] });
    expect(
      motivoParaNoAgendar(entrada({ fecha: "2027-01-07" }), abierto, [], [], LUNES_08_00),
    ).toMatch(/30 días/);
    expect(
      motivoParaNoAgendar(entrada({ fecha: "2027-01-06" }), abierto, [], [], LUNES_08_00),
    ).toBeUndefined();
  });
});

describe("cancelar", () => {
  const cita = unaCita({ fecha: "2026-12-08", hora: "09:00" });

  it("a 23 horas se rechaza", () => {
    expect(motivoParaNoCancelar(cita, "2026-12-07T10:00:00-06:00")).toMatch(
      /menos de 24 horas/,
    );
  });

  it("a 24 horas justas y a 25 se acepta", () => {
    expect(motivoParaNoCancelar(cita, "2026-12-07T09:00:00-06:00")).toBeUndefined();
    expect(motivoParaNoCancelar(cita, "2026-12-07T08:00:00-06:00")).toBeUndefined();
  });

  it("una cita que no está programada no se cancela", () => {
    expect(
      motivoParaNoCancelar(unaCita({ estado: "CANCELADA" }), "2026-12-01T08:00:00-06:00"),
    ).toBeDefined();
  });
});

describe("estado y próxima cita", () => {
  it("una cita pasada programada es «Por confirmar asistencia»", () => {
    const pasada = unaCita({ fecha: "2026-12-06" });
    const estado = estadoVisibleDeCita(pasada, LUNES_08_00);
    expect(estado).toBe("POR_CONFIRMAR");
    expect(ETIQUETA_ESTADO_CITA[estado]).toBe("Por confirmar asistencia");
    expect(estadoVisibleDeCita(unaCita({ fecha: "2026-12-09" }), LUNES_08_00)).toBe(
      "PROGRAMADA",
    );
  });

  it("la próxima cita ignora las pasadas y las canceladas", () => {
    const citas = [
      unaCita({ id: "a", fecha: "2026-12-05" }),
      unaCita({ id: "b", fecha: "2026-12-08", estado: "CANCELADA" }),
      unaCita({ id: "c", fecha: "2026-12-12" }),
      unaCita({ id: "d", fecha: "2026-12-10" }),
    ];
    expect(proximaCita(citas, LUNES_08_00)?.id).toBe("d");
    expect(proximaCita([], LUNES_08_00)).toBeUndefined();
  });
});

describe("aviso de la cita", () => {
  const hoy = "2026-12-07";

  it("dice que ya se envió con el recordatorio enviado", () => {
    expect(
      avisoDeCita(
        unaCita({ fecha: "2026-12-08", recordatorioEnviado: true }),
        unPaciente(),
        hoy,
      ),
    ).toBe("Ya te enviamos el recordatorio por WhatsApp");
  });

  it("promete el aviso para una cita de pasado mañana", () => {
    expect(avisoDeCita(unaCita({ fecha: "2026-12-09" }), unPaciente(), hoy)).toBe(
      "Te avisaremos por WhatsApp un día antes",
    );
  });

  it("no dice nada para una de hoy o de mañana sin recordatorio", () => {
    expect(
      avisoDeCita(unaCita({ fecha: "2026-12-07" }), unPaciente(), hoy),
    ).toBeUndefined();
    expect(
      avisoDeCita(unaCita({ fecha: "2026-12-08" }), unPaciente(), hoy),
    ).toBeUndefined();
  });

  it("no dice nada a un paciente sin teléfono", () => {
    const sinTelefono = unPaciente({ telefono: undefined });
    expect(
      avisoDeCita(unaCita({ fecha: "2026-12-09" }), sinTelefono, hoy),
    ).toBeUndefined();
    expect(
      avisoDeCita(
        unaCita({ fecha: "2026-12-08", recordatorioEnviado: true }),
        sinTelefono,
        hoy,
      ),
    ).toBeUndefined();
  });
});
