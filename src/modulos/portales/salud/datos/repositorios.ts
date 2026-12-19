import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatFecha } from "@/nucleo/formato";

import type {
  CitaMedica,
  Indicacion,
  Medico,
  Paciente,
  TomaRegistrada,
} from "../dominio/tipos";
import {
  semillaCitas,
  semillaIndicaciones,
  semillaMedicos,
  semillaPacientes,
  semillaTomas,
} from "./semillas";

/*
 * Repositorios de la app de salud (C9.10). Los médicos y las citas son de la
 * sucursal del médico; pacientes, indicaciones y tomas, de empresa.
 */

export const repoMedicos: Repositorio<Medico> = crearRepositorio<Medico>({
  coleccion: "portales.medicos",
  etiqueta: "Médicos",
  prefijoId: "med",
  porSucursal: true,
  semilla: semillaMedicos,
  describir: (m) => `${m.nombre}, ${m.especialidad}`,
});

export const repoPacientes: Repositorio<Paciente> = crearRepositorio<Paciente>({
  coleccion: "portales.pacientes",
  etiqueta: "Pacientes",
  prefijoId: "pac",
  semilla: semillaPacientes,
  describir: (p) => p.nombre,
});

export const repoCitas: Repositorio<CitaMedica> = crearRepositorio<CitaMedica>({
  coleccion: "portales.citas",
  etiqueta: "Citas médicas",
  prefijoId: "cit",
  porSucursal: true,
  semilla: semillaCitas,
  describir: (c) =>
    `Cita del ${formatFecha(c.fecha)} a las ${c.hora} del paciente ${c.pacienteId} con el médico ${c.medicoId}`,
});

export const repoIndicaciones: Repositorio<Indicacion> = crearRepositorio<Indicacion>({
  coleccion: "portales.indicaciones",
  etiqueta: "Indicaciones",
  prefijoId: "ind",
  semilla: semillaIndicaciones,
  describir: (i) => `${i.medicamento}, ${i.dosis}, del paciente ${i.pacienteId}`,
});

export const repoTomas: Repositorio<TomaRegistrada> = crearRepositorio<TomaRegistrada>({
  coleccion: "portales.tomas",
  etiqueta: "Tomas registradas",
  prefijoId: "tom",
  semilla: semillaTomas,
  describir: (t) =>
    `Toma de las ${t.hora} del ${formatFecha(t.fecha)} de la indicación ${t.indicacionId}`,
});
