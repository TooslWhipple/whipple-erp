import { BellRing, Inbox, Mail, ShieldCheck } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoBandeja: ManifiestoModulo = {
  id: "bandeja",
  nombre: "Bandeja",
  descripcion:
    "Tus pendientes, las alertas de la operación, las autorizaciones y los mensajes enviados.",
  icono: Inbox,
  area: "Plataforma",
  esencial: false,
  requiere: [],
  soluciones: ["alertas-y-mi-bandeja", "autorizaciones"],
  navegacion: [
    {
      ruta: "/bandeja",
      etiqueta: "Mi bandeja",
      icono: Inbox,
      permiso: "bandeja.pendientes.ver",
      solucion: "alertas-y-mi-bandeja",
    },
    {
      ruta: "/bandeja/alertas",
      etiqueta: "Alertas",
      icono: BellRing,
      permiso: "bandeja.alertas.ver",
      solucion: "alertas-y-mi-bandeja",
    },
    {
      ruta: "/bandeja/autorizaciones",
      etiqueta: "Autorizaciones",
      icono: ShieldCheck,
      permiso: "bandeja.autorizaciones.ver",
      solucion: "autorizaciones",
    },
    {
      ruta: "/bandeja/mensajes",
      etiqueta: "Mensajes enviados",
      icono: Mail,
      permiso: "bandeja.mensajes.ver",
      solucion: "alertas-y-mi-bandeja",
    },
  ],
  recursos: [
    { id: "pendientes", etiqueta: "Mi bandeja", acciones: ["ver"] },
    { id: "alertas", etiqueta: "Alertas", acciones: ["ver", "configurar"] },
    { id: "autorizaciones", etiqueta: "Autorizaciones", acciones: ["ver"] },
    { id: "mensajes", etiqueta: "Mensajes enviados", acciones: ["ver"] },
  ],
};
