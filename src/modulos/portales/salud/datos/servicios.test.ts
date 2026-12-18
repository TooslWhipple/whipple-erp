import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { horariosDisponibles } from "../dominio/citas";
import { tomasDeHoy } from "../dominio/tratamiento";
import { leerDatosDeSalud } from "./lectura";
import { repoCitas, repoIndicaciones, repoTomas } from "./repositorios";
import { agendarCita, cancelarCita, registrarToma } from "./servicios";

// Un lunes a las 10:00, con la sucursal activa en la matriz.
const HOY = "2026-12-07";
const AHORA = "2026-12-07T10:00:00-06:00";
const MIERCOLES = sumarDias(HOY, 2);

beforeEach(() => {
  prepararDatosDePrueba({ hoy: HOY, ahora: AHORA });
});

/** El primer horario libre de un médico ese día, según la lectura de la paciente. */
async function horarioLibre(medicoId: string, fecha: string): Promise<string> {
  const datos = await leerDatosDeSalud("pac-0001", HOY);
  const medico = datos.medicos.find((m) => m.id === medicoId);
  const [primero] = horariosDisponibles(medico!, datos.ocupados, fecha, AHORA);
  return primero;
}

describe("lectura de la app de salud", () => {
  it("pac-0001 no recibe citas, indicaciones ni tomas de otro paciente", async () => {
    const datos = await leerDatosDeSalud("pac-0001", HOY);
    expect(datos.paciente.nombre).toBe("Andrea Treviño Salinas");
    expect(datos.citas.length).toBeGreaterThan(0);
    expect(datos.citas.every((c) => c.pacienteId === "pac-0001")).toBe(true);
    expect(datos.indicaciones.every((i) => i.pacienteId === "pac-0001")).toBe(true);
    const ids = new Set(datos.indicaciones.map((i) => i.id));
    expect(datos.tomas.length).toBeGreaterThan(0);
    expect(datos.tomas.every((t) => ids.has(t.indicacionId))).toBe(true);
    expect(datos.medicos.some((m) => m.sucursalId === "suc-002")).toBe(true);
  });

  it("un id inexistente lanza ErrorDeNegocio", async () => {
    await expect(leerDatosDeSalud("pac-9999", HOY)).rejects.toBeInstanceOf(
      ErrorDeNegocio,
    );
  });

  it("un horario ocupado por otro paciente sale en `ocupados` y no como disponible", async () => {
    const ajena = (await repoCitas.listarTodas()).find(
      (c) =>
        c.pacienteId !== "pac-0001" &&
        c.estado === "PROGRAMADA" &&
        c.fecha > HOY &&
        c.fecha <= sumarDias(HOY, 30),
    );
    expect(ajena).toBeDefined();
    const datos = await leerDatosDeSalud("pac-0001", HOY);
    expect(datos.ocupados).toContainEqual({
      medicoId: ajena!.medicoId,
      fecha: ajena!.fecha,
      hora: ajena!.hora,
    });
    expect(JSON.stringify(datos.ocupados)).not.toContain(ajena!.pacienteId);
    const medico = datos.medicos.find((m) => m.id === ajena!.medicoId);
    expect(
      horariosDisponibles(medico!, datos.ocupados, ajena!.fecha, AHORA),
    ).not.toContain(ajena!.hora);
  });
});

describe("agendar", () => {
  it("en un horario libre crea la cita programada en la sucursal del médico", async () => {
    const hora = await horarioLibre("med-0003", MIERCOLES);
    const cita = await agendarCita("pac-0001", {
      medicoId: "med-0003",
      fecha: MIERCOLES,
      hora,
      motivo: "  Revisión general ",
    });
    expect(cita.estado).toBe("PROGRAMADA");
    expect(cita.sucursalId).toBe("suc-002");
    expect(cita.motivo).toBe("Revisión general");
    expect(cita.pacienteId).toBe("pac-0001");
  });

  it("en uno ocupado por otro paciente se rechaza", async () => {
    const hora = await horarioLibre("med-0003", MIERCOLES);
    await agendarCita("pac-0001", {
      medicoId: "med-0003",
      fecha: MIERCOLES,
      hora,
      motivo: "Control",
    });
    await expect(
      agendarCita("pac-0002", {
        medicoId: "med-0003",
        fecha: MIERCOLES,
        hora,
        motivo: "Control",
      }),
    ).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("con un médico que no existe se rechaza", async () => {
    await expect(
      agendarCita("pac-0001", {
        medicoId: "med-9999",
        fecha: MIERCOLES,
        hora: "09:00",
        motivo: "Control",
      }),
    ).rejects.toBeInstanceOf(ErrorDeNegocio);
  });
});

describe("cancelar", () => {
  it("a menos de 24 horas se rechaza en el servicio", async () => {
    const manana = (await repoCitas.listarTodas()).find(
      (c) => c.pacienteId === "pac-0001" && c.fecha === sumarDias(HOY, 1),
    );
    await expect(cancelarCita("pac-0001", manana!.id)).rejects.toThrow(
      /menos de 24 horas/,
    );
  });

  it("la cita de otro paciente se rechaza", async () => {
    const mia = (await repoCitas.listarTodas()).find(
      (c) => c.pacienteId === "pac-0001" && c.fecha === sumarDias(HOY, 5),
    );
    await expect(cancelarCita("pac-0002", mia!.id)).rejects.toThrow(
      "No se encontró la cita entre las tuyas.",
    );
  });

  it("una cita de suc-002 con la sucursal activa en suc-001 se cancela", async () => {
    const hora = await horarioLibre("med-0003", MIERCOLES);
    const cita = await agendarCita("pac-0001", {
      medicoId: "med-0003",
      fecha: MIERCOLES,
      hora,
      motivo: "Control",
    });
    const cancelada = await cancelarCita("pac-0001", cita.id);
    expect(cancelada.estado).toBe("CANCELADA");
  });
});

describe("registrar tomas", () => {
  async function indicacionCadaOchoHoras() {
    const indicacion = (await repoIndicaciones.listarTodas()).find(
      (i) => i.pacienteId === "pac-0001" && i.cadaHoras === 8 && i.hasta >= HOY,
    );
    return indicacion!;
  }

  it("la de las 16:00 deja pendiente la de las 08:00", async () => {
    const indicacion = await indicacionCadaOchoHoras();
    await registrarToma("pac-0001", indicacion.id, "16:00");
    const filas = tomasDeHoy([indicacion], await repoTomas.listarTodas(), HOY);
    expect(filas.find((f) => f.hora === "16:00")?.registrada).toBe(true);
    expect(filas.find((f) => f.hora === "08:00")?.registrada).toBe(false);
  });

  it("el mismo horario dos veces se rechaza", async () => {
    const indicacion = await indicacionCadaOchoHoras();
    await registrarToma("pac-0001", indicacion.id, "08:00");
    await expect(registrarToma("pac-0001", indicacion.id, "08:00")).rejects.toThrow(
      "Esa toma ya está registrada.",
    );
  });

  it("una hora que no es sugerida se rechaza", async () => {
    const indicacion = await indicacionCadaOchoHoras();
    await expect(
      registrarToma("pac-0001", indicacion.id, "12:00"),
    ).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("la indicación de otro paciente se rechaza", async () => {
    const indicacion = await indicacionCadaOchoHoras();
    await expect(registrarToma("pac-0002", indicacion.id, "08:00")).rejects.toThrow(
      "No se encontró la indicación entre las tuyas.",
    );
  });
});
