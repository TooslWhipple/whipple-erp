import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { horariosDeJornada } from "../dominio/citas";
import { adherencia, horariosSugeridos } from "../dominio/tratamiento";
import {
  semillaCitas,
  semillaIndicaciones,
  semillaMedicos,
  semillaPacientes,
  semillaTomas,
} from "./semillas";

// Un lunes, un viernes y un sábado.
const FECHAS = ["2026-12-07", "2026-12-11", "2026-12-12"];

describe.each(FECHAS)("semillas de salud sembradas el %s", (hoy) => {
  const medicos = semillaMedicos(hoy);
  const pacientes = semillaPacientes(hoy);
  const citas = semillaCitas(hoy);
  const indicaciones = semillaIndicaciones(hoy);
  const tomas = semillaTomas(hoy);

  it("cada colección trae 300 filas o menos", () => {
    for (const coleccion of [medicos, pacientes, citas, indicaciones, tomas]) {
      expect(coleccion.length).toBeLessThanOrEqual(300);
    }
    expect(medicos).toHaveLength(4);
    expect(pacientes).toHaveLength(12);
  });

  it("la paciente de la demo tiene nombre, teléfono y sus dos citas con su médico de cabecera", () => {
    const paciente = pacientes.find((p) => p.id === "pac-0001");
    expect(paciente?.nombre).toBe("Andrea Treviño Salinas");
    expect(paciente?.telefono).toBeTruthy();
    const medico = medicos.find((m) => m.id === paciente?.medicoDeCabeceraId);
    expect(medico?.sucursalId).toBe("suc-001");
    const mias = citas.filter(
      (c) => c.pacienteId === "pac-0001" && c.estado === "PROGRAMADA",
    );
    const manana = mias.find((c) => c.fecha === sumarDias(hoy, 1));
    expect(manana?.hora).toBe("09:00");
    expect(mias).toHaveLength(2);
    for (const cita of mias) {
      expect(cita.medicoId).toBe(medico?.id);
      expect(cita.sucursalId).toBe("suc-001");
      expect(horariosDeJornada(medico!, cita.fecha)).toContain(cita.hora);
    }
  });

  it("cada cita cae en un horario válido de su médico y en su sucursal", () => {
    for (const cita of citas) {
      const medico = medicos.find((m) => m.id === cita.medicoId);
      expect(medico).toBeDefined();
      expect(cita.sucursalId).toBe(medico?.sucursalId);
      expect(horariosDeJornada(medico!, cita.fecha)).toContain(cita.hora);
    }
  });

  it("ningún médico tiene dos citas a la misma hora", () => {
    const llaves = citas.map((c) => `${c.medicoId}|${c.fecha}|${c.hora}`);
    expect(new Set(llaves).size).toBe(llaves.length);
  });

  it("la adherencia de la paciente de la demo está entre 70 % y 90 %", () => {
    const propias = indicaciones.filter((i) => i.pacienteId === "pac-0001");
    const fraccion = adherencia(propias, tomas, hoy);
    expect(fraccion).toBeGreaterThanOrEqual(0.7);
    expect(fraccion).toBeLessThanOrEqual(0.9);
    const vigentes = propias.filter((i) => i.desde <= hoy && hoy <= i.hasta);
    expect(vigentes).toHaveLength(2);
  });

  it("ninguna toma es de hoy y todas caen en un horario sugerido de su indicación", () => {
    for (const toma of tomas) {
      expect(toma.fecha < hoy).toBe(true);
      const indicacion = indicaciones.find((i) => i.id === toma.indicacionId);
      expect(horariosSugeridos(indicacion!)).toContain(toma.hora);
    }
  });
});
