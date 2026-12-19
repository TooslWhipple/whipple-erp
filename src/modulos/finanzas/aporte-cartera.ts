import { BellRing, ClipboardList, CreditCard, FileSignature } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

import { TIPO_EXCEPCION_DE_CREDITO } from "./dominio/credito";

/*
 * Cobranza y crédito (sub-plan 09 del catálogo 88), sumados al módulo
 * `finanzas` sin editar su manifiesto (C7 y C1.3), igual que el aporte de
 * pagos del 07. Solo importa tipos y datos planos (el tipo de autorización
 * es una constante del dominio, sin servicios); alertas y tareas se cargan
 * con `import()` para no cerrar el ciclo registro, aporte, servicios y
 * registro (C1.10).
 */
export const aporteFinanzasCartera: AporteDeModulo = {
  modulo: "finanzas",
  soluciones: [
    "cobranza-automatica",
    "solicitudes-de-credito",
    "credito-y-estado-de-cuenta",
    "hojas-de-recuperacion",
  ],
  navegacion: [
    {
      ruta: "/finanzas/cobranza-automatica",
      etiqueta: "Cobranza automática",
      icono: BellRing,
      permiso: "finanzas.cobranza-automatica.ver",
      solucion: "cobranza-automatica",
    },
    {
      ruta: "/finanzas/solicitudes-de-credito",
      etiqueta: "Solicitudes de crédito",
      icono: FileSignature,
      permiso: "finanzas.solicitudes-credito.ver",
      solucion: "solicitudes-de-credito",
    },
    {
      ruta: "/finanzas/credito",
      etiqueta: "Crédito y estado de cuenta",
      icono: CreditCard,
      permiso: "finanzas.credito.ver",
      solucion: "credito-y-estado-de-cuenta",
    },
    {
      ruta: "/finanzas/hojas-de-recuperacion",
      etiqueta: "Hojas de recuperación",
      icono: ClipboardList,
      permiso: "finanzas.hojas-recuperacion.ver",
      solucion: "hojas-de-recuperacion",
    },
  ],
  recursos: [
    {
      id: "cobranza-automatica",
      etiqueta: "Cobranza automática",
      acciones: ["ver", "editar", "ejecutar"],
    },
    {
      id: "solicitudes-credito",
      etiqueta: "Solicitudes de crédito",
      acciones: ["ver", "crear", "editar", "resolver"],
    },
    {
      id: "credito",
      etiqueta: "Crédito y estado de cuenta",
      acciones: ["ver", "editar", "enviar", "autorizar"],
    },
    {
      id: "hojas-recuperacion",
      etiqueta: "Hojas de recuperación",
      acciones: ["ver", "crear", "editar"],
    },
  ],
  tiposAutorizacion: { [TIPO_EXCEPCION_DE_CREDITO]: "Excepción de crédito" },
  alertas: async () => (await import("./alertas-cartera")).alertasDeCartera(),
  tareas: async () => (await import("./tareas-cartera")).tareasDeCartera(),
};
