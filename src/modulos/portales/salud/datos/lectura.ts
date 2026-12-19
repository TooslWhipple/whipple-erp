import { sumarDias } from "@/nucleo/fechas";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { DIAS_MAXIMOS_PARA_AGENDAR } from "../dominio/citas";
import type { DatosDeSalud, OcupadoDeMedico } from "../dominio/tipos";
import {
  repoCitas,
  repoIndicaciones,
  repoMedicos,
  repoPacientes,
  repoTomas,
} from "./repositorios";

/*
 * Lectura de la app de salud (decisión 4 del sub-plan 20b): todo con
 * `listarTodas`, porque la paciente puede tener citas con médicos de otra
 * sucursal que la de su usuario, y recortado al paciente antes de llegar a las
 * pantallas. Los horarios ocupados de los médicos salen sin datos de quien los
 * ocupa, como la ocupación de las salas del portal del cliente.
 */
export async function leerDatosDeSalud(
  pacienteId: string,
  hoy: FechaISO,
): Promise<DatosDeSalud> {
  const [paciente, medicos, citas, indicaciones, tomas] = await Promise.all([
    repoPacientes.obtener(pacienteId),
    repoMedicos.listarTodas(),
    repoCitas.listarTodas(),
    repoIndicaciones.listarTodas(),
    repoTomas.listarTodas(),
  ]);
  if (!paciente?.activo) {
    throw new ErrorDeNegocio("Tu ficha de paciente ya no está disponible.");
  }
  const limite = sumarDias(hoy, DIAS_MAXIMOS_PARA_AGENDAR);
  const propias = indicaciones.filter((i) => i.pacienteId === pacienteId);
  const idsDeIndicaciones = new Set(propias.map((i) => i.id));
  const ocupados: OcupadoDeMedico[] = citas
    .filter((c) => c.estado === "PROGRAMADA" && c.fecha >= hoy && c.fecha <= limite)
    .map((c) => ({ medicoId: c.medicoId, fecha: c.fecha, hora: c.hora }));
  return {
    paciente,
    medicos,
    citas: citas.filter((c) => c.pacienteId === pacienteId),
    indicaciones: propias,
    tomas: tomas.filter((t) => idsDeIndicaciones.has(t.indicacionId)),
    ocupados,
  };
}
