import { Gavel, HardHat } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoObra: ManifiestoModulo = {
  id: "obra",
  nombre: "Control de obra",
  descripcion: "Avance, cortes semanales, estimaciones y licitaciones de contratistas.",
  icono: HardHat,
  area: "Proyectos y obra",
  esencial: false,
  requiere: ["proyectos", "finanzas"],
  soluciones: ["control-de-obra"],
  alertas: async () => (await import("./alertas")).alertasDeObraActiva(),
  navegacion: [
    {
      ruta: "/obra",
      etiqueta: "Control de obra",
      icono: HardHat,
      permiso: "obra.control.ver",
      solucion: "control-de-obra",
    },
    {
      ruta: "/mis-licitaciones",
      etiqueta: "Mis licitaciones",
      icono: Gavel,
      permiso: "obra.portal-contratista.ver",
      solucion: "control-de-obra",
    },
  ],
  recursos: [
    { id: "control", etiqueta: "Control de obra", acciones: ["ver"] },
    { id: "cortes", etiqueta: "Cortes", acciones: ["ver", "capturar", "validar"] },
    {
      id: "estimaciones",
      etiqueta: "Estimaciones",
      acciones: ["ver", "registrar", "autorizar"],
    },
    { id: "licitaciones", etiqueta: "Licitaciones", acciones: ["ver", "gestionar"] },
    {
      id: "portal-contratista",
      etiqueta: "Portal de contratista",
      acciones: ["ver", "responder"],
    },
  ],
};
