import { sumarDias } from "@/nucleo/fechas";
import { formatCantidad, formatFechaLarga } from "@/nucleo/formato";
import { enviarMensaje } from "@/nucleo/mensajeria";
import type { TareaProgramada } from "@/nucleo/programador/tipos";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { repoCitas, repoMedicos, repoPacientes } from "./datos/repositorios";
import type { CitaMedica } from "./dominio/tipos";

/**
 * Las citas que piden recordatorio: programadas, de mañana y sin recordatorio
 * (decisión 6 del sub-plan 20b).
 */
export function citasPorRecordar(
  citas: readonly CitaMedica[],
  hoy: FechaISO,
): CitaMedica[] {
  const manana = sumarDias(hoy, 1);
  return citas.filter(
    (c) => c.estado === "PROGRAMADA" && c.fecha === manana && !c.recordatorioEnviado,
  );
}

/**
 * Envía por WhatsApp (simulado) el recordatorio de cada cita de mañana de la
 * sucursal en turno. La cita se marca aunque el mensaje salga `FALLIDO` (un
 * paciente sin teléfono): un solo intento por cita, así correrla otra vez no
 * crea otro mensaje fallido. Un `ErrorDeNegocio` cuenta como fallido y no
 * marca; cualquier otro error se relanza para no callar un defecto.
 */
async function enviarRecordatorios(hoy: FechaISO): Promise<string> {
  const [citas, pacientes, medicos] = await Promise.all([
    repoCitas.listar(),
    repoPacientes.listarTodas(),
    repoMedicos.listarTodas(),
  ]);
  let enviados = 0;
  let fallidos = 0;
  for (const cita of citasPorRecordar(citas, hoy)) {
    const paciente = pacientes.find((p) => p.id === cita.pacienteId);
    const medico = medicos.find((m) => m.id === cita.medicoId);
    if (!paciente || !medico) {
      fallidos += 1;
      continue;
    }
    try {
      const mensaje = await enviarMensaje({
        canal: "WHATSAPP",
        destinatario: { nombre: paciente.nombre, contacto: paciente.telefono },
        cuerpo: `Hola ${paciente.nombre}, te recordamos tu cita de mañana, ${formatFechaLarga(cita.fecha)}, a las ${cita.hora} con ${medico.nombre} en el ${medico.consultorio}.`,
        origen: {
          modulo: "portales",
          id: cita.id,
          etiqueta: `Cita del ${cita.fecha} a las ${cita.hora}`,
        },
        automatico: true,
        sucursalId: cita.sucursalId,
      });
      await repoCitas.actualizar(cita.id, { recordatorioEnviado: true });
      if (mensaje.estado === "ENVIADO") enviados += 1;
      else fallidos += 1;
    } catch (error) {
      if (!(error instanceof ErrorDeNegocio)) throw error;
      fallidos += 1;
    }
  }
  return `${formatCantidad(enviados, "recordatorio enviado", "recordatorios enviados")}, ${formatCantidad(fallidos, "fallido", "fallidos")}`;
}

/** Recordatorios de citas: una vez por día y por sucursal, con la app de salud prendida. */
export const tareaRecordatoriosDeCitas: TareaProgramada = {
  clave: "portales.recordatorios-de-citas",
  etiqueta: "Recordatorios de citas",
  modulo: "portales",
  solucion: "app-de-salud",
  ejecutar: enviarRecordatorios,
};

/** Las tareas de salud; es lo que carga el aporte con `import()`. */
export function tareasDeSalud(): TareaProgramada[] {
  return [tareaRecordatoriosDeCitas];
}
