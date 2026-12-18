import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujos del Recorrido de demo de la gestión fiscal y el centro de
 * inteligencia (sub-plan 18b del catálogo 88): el contador revisa las
 * anomalías de los CFDI y el IVA del mes, y el gerente comercial ve qué tema
 * cae y atiende a un detractor. `datos.ts` lista cada uno en los paquetes que
 * prenden su solución. Todo es diseño propio, por validar con Allan.
 */
export const FLUJOS_FISCAL_E_INTELIGENCIA = {
  "gestion-fiscal": {
    id: "gestion-fiscal",
    titulo: "El contador ve lo raro antes que el SAT",
    gancho:
      "El sistema revisa cada CFDI, dice cuál tiene algo raro y por qué, y estima el IVA del mes antes de que llegue la fecha.",
    pasos: [
      {
        id: "anomalias",
        ruta: "/copiloto/fiscal",
        solucion: "gestion-fiscal",
        usuarioId: "usr-005",
        queHacer:
          "Lee la tabla de anomalías y pulsa «¿Qué anomalías hay en mis CFDI?» para verlas por severidad.",
        frase:
          "El contador no abre factura por factura: el sistema ya las revisó y le dice cuáles atender primero.",
        requiereTambien: ["buzon-sat"],
      },
      {
        id: "iva-del-mes",
        ruta: "/copiloto/fiscal",
        solucion: "gestion-fiscal",
        usuarioId: "usr-005",
        queHacer:
          "Pulsa «¿Cuánto IVA voy a pagar este mes?» y enseña de dónde sale; aclara que es un estimado, no una declaración.",
        frase:
          "Sabe a medio mes si va a pagar IVA o si lo tiene a favor, sin armar una hoja de cálculo.",
        requiereTambien: ["buzon-sat"],
      },
    ],
  },
  inteligencia: {
    id: "inteligencia",
    titulo: "Lo que dicen los clientes",
    gancho:
      "Las encuestas de clientes y socios se leen solas: qué tema está cayendo, quién quedó molesto y nadie ha llamado.",
    pasos: [
      {
        id: "tema-que-cae",
        ruta: "/copiloto/inteligencia",
        solucion: "centro-de-inteligencia",
        usuarioId: "usr-009",
        queHacer:
          "Enseña el NPS por mes y la tarjeta del tema que más cae; luego pulsa «¿Qué tema preocupa más?».",
        frase:
          "El gerente ve qué está molestando a sus clientes este mes, no cuando ya se fueron.",
      },
      {
        id: "dar-seguimiento",
        ruta: "/copiloto/inteligencia",
        solucion: "centro-de-inteligencia",
        usuarioId: "usr-009",
        queHacer:
          "En la tabla, pulsa «Dar seguimiento» en un detractor de más de siete días, escribe una nota y mira cómo baja el indicador.",
        frase:
          "Cada cliente molesto tiene quien lo atienda, y queda escrito qué se acordó con él.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
