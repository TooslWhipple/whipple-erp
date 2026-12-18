import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";
import { repoMensajes } from "@/nucleo/mensajeria";

import { repoCitas, repoPacientes } from "./datos/repositorios";
import { unaCita } from "./dominio/fixtures";
import { citasPorRecordar, tareasDeSalud } from "./tareas";

const HOY = "2026-12-07";
const MANANA = sumarDias(HOY, 1);
const [TAREA] = tareasDeSalud();

beforeEach(() => {
  prepararDatosDePrueba({ hoy: HOY });
});

async function mensajesDe(citaId: string) {
  return (await repoMensajes.listarTodas()).filter((m) => m.origen.id === citaId);
}

async function citaDeMananaDeLaPaciente() {
  const cita = (await repoCitas.listarTodas()).find(
    (c) => c.pacienteId === "pac-0001" && c.fecha === MANANA && c.estado === "PROGRAMADA",
  );
  return cita!;
}

describe("la tarea de recordatorios", () => {
  it("se declara para la app de salud en portales", () => {
    expect(TAREA.clave).toBe("portales.recordatorios-de-citas");
    expect(TAREA.etiqueta).toBe("Recordatorios de citas");
    expect(TAREA.modulo).toBe("portales");
    expect(TAREA.solucion).toBe("app-de-salud");
  });

  it("envía el recordatorio de la cita de mañana de pac-0001 por WhatsApp, automático, con origen portales", async () => {
    const cita = await citaDeMananaDeLaPaciente();
    await TAREA.ejecutar(HOY);
    const [mensaje] = await mensajesDe(cita.id);
    expect(mensaje.canal).toBe("WHATSAPP");
    expect(mensaje.automatico).toBe(true);
    expect(mensaje.estado).toBe("ENVIADO");
    expect(mensaje.origen.modulo).toBe("portales");
    expect(mensaje.cuerpo).toContain("09:00");
    expect((await repoCitas.obtener(cita.id))?.recordatorioEnviado).toBe(true);
  });

  it("correrla otra vez no lo repite", async () => {
    const cita = await citaDeMananaDeLaPaciente();
    await TAREA.ejecutar(HOY);
    const resumen = await TAREA.ejecutar(HOY);
    expect(await mensajesDe(cita.id)).toHaveLength(1);
    expect(resumen).toBe("0 recordatorios enviados, 0 fallidos");
  });

  it("su resumen cuenta lo enviado y lo fallido", async () => {
    const resumen = await TAREA.ejecutar(HOY);
    expect(resumen).toMatch(/^\d+ recordatorios? enviados?, 0 fallidos$/);
  });

  it("un paciente sin teléfono deja un mensaje FALLIDO, su cita queda marcada y la tarea sigue", async () => {
    const cita = await citaDeMananaDeLaPaciente();
    await repoPacientes.actualizar("pac-0001", { telefono: "" });
    const otra = await repoCitas.crear({
      ...unaCita({
        pacienteId: "pac-0003",
        medicoId: "med-0001",
        hora: "12:00",
        fecha: MANANA,
      }),
      sucursalId: "suc-001",
    });
    const resumen = await TAREA.ejecutar(HOY);
    const [fallido] = await mensajesDe(cita.id);
    expect(fallido.estado).toBe("FALLIDO");
    expect((await repoCitas.obtener(cita.id))?.recordatorioEnviado).toBe(true);
    expect((await mensajesDe(otra.id))[0].estado).toBe("ENVIADO");
    expect(resumen).toMatch(/, 1 fallido$/);
    await TAREA.ejecutar(HOY);
    expect(await mensajesDe(cita.id)).toHaveLength(1);
  });
});

describe("citas por recordar", () => {
  it("una cita cancelada o de pasado mañana no se recuerda", () => {
    const citas = [
      unaCita({ id: "a", fecha: MANANA }),
      unaCita({ id: "b", fecha: MANANA, estado: "CANCELADA" }),
      unaCita({ id: "c", fecha: sumarDias(HOY, 2) }),
      unaCita({ id: "d", fecha: HOY }),
      unaCita({ id: "e", fecha: MANANA, recordatorioEnviado: true }),
    ];
    expect(citasPorRecordar(citas, HOY).map((c) => c.id)).toEqual(["a"]);
  });
});
