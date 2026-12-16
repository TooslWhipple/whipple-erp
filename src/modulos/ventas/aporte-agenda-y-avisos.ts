import { CalendarCheck, MessageCircle } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Agenda del día y avisos por WhatsApp (sub-plan 08 del catálogo 88),
 * sumados al módulo `ventas` sin editar su manifiesto (C7 y C1.3). Avisos es
 * del área «IA y agentes»: en Constructora y Servicios industriales prende
 * Ventas con solo esa pantalla, sin Ventas y CRM. Sin alertas, tareas ni
 * autorizaciones.
 */
export const aporteAgendaYAvisos: AporteDeModulo = {
  modulo: "ventas",
  soluciones: ["agenda-priorizada", "avisos-por-whatsapp"],
  navegacion: [
    {
      ruta: "/ventas/agenda",
      etiqueta: "Agenda del día",
      icono: CalendarCheck,
      permiso: "ventas.agenda.ver",
      solucion: "agenda-priorizada",
    },
    {
      ruta: "/ventas/avisos",
      etiqueta: "Avisos por WhatsApp",
      icono: MessageCircle,
      permiso: "ventas.avisos.ver",
      solucion: "avisos-por-whatsapp",
    },
  ],
  recursos: [
    { id: "agenda", etiqueta: "Agenda del día", acciones: ["ver", "completar"] },
    {
      id: "avisos",
      etiqueta: "Avisos por WhatsApp",
      acciones: ["ver", "editar", "enviar"],
    },
  ],
};
