import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de la app de salud (sub-plan 20b del catálogo
 * 88): la paciente entra con su propio usuario, en el teléfono, y registra sus
 * tomas, agenda su cita y revisa su adherencia sin llamar al consultorio.
 * `datos.ts` lo lista en Plazas e inmobiliarias y Completo. Todo es diseño
 * propio, por validar con Allan.
 */
export const FLUJOS_SALUD = {
  "app-de-salud": {
    id: "app-de-salud",
    titulo: "El paciente en su teléfono",
    gancho:
      "El paciente abre su app y ve su próxima cita, registra cada toma de su tratamiento y agenda o cancela citas sin llamar al consultorio; el día antes le llega el recordatorio por WhatsApp.",
    pasos: [
      {
        id: "mi-salud",
        ruta: "/portales/salud",
        solucion: "app-de-salud",
        usuarioId: "usr-021",
        queHacer:
          "Lee la próxima cita y registra una de las tomas de hoy con «Registrar toma».",
        frase:
          "Ve su próxima cita con su aviso por WhatsApp y marca cada toma de su medicamento con un toque.",
      },
      {
        id: "mis-citas",
        ruta: "/portales/salud/citas",
        solucion: "app-de-salud",
        usuarioId: "usr-021",
        queHacer:
          "Pulsa «Agendar cita», elige médico y fecha, toma uno de los horarios libres y confirma.",
        frase:
          "Agenda con el médico que quiere en un horario realmente libre; cancelar exige avisar con 24 horas.",
      },
      {
        id: "mi-tratamiento",
        ruta: "/portales/salud/tratamiento",
        solucion: "app-de-salud",
        usuarioId: "usr-021",
        queHacer:
          "Lee la adherencia de cada indicación y el historial de tomas de los últimos 7 días.",
        frase:
          "El tratamiento queda a la vista, con la adherencia de cada medicamento y su historial de tomas.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
