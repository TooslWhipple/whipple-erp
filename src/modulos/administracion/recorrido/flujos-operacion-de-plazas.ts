import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujos del Recorrido de demo de la operación de plazas (sub-plan 12 del
 * catálogo 88): la cobranza de rentas, y el servicio a clientes con el
 * tablero de plaza, las comisiones y las campañas. `datos.ts` los lista en los
 * paquetes Plazas e inmobiliarias y Completo, y la cobranza de rentas también
 * en Constructora, que la prende (C8.9). Diseño propio, por validar con Allan.
 */
export const FLUJOS_OPERACION_DE_PLAZAS = {
  "cobranza-de-rentas": {
    id: "cobranza-de-rentas",
    titulo: "Rentas que se facturan y se cobran solas",
    gancho:
      "Cada contrato factura su renta el día de su aniversario, carga recargos al que se atrasa y se cobra renta y recargos de una vez.",
    pasos: [
      {
        id: "emitir",
        ruta: "/inmuebles/cobranza-de-rentas",
        solucion: "cobranza-de-rentas",
        usuarioId: "usr-003",
        queHacer:
          "Revisa los cinco indicadores y la nota de cuántos contratos facturan; pulsa «Emitir rentas ahora» dos veces y muestra que la segunda no crea nada.",
        frase:
          "Las rentas se emiten solas en el aniversario de cada contrato; volver a correr la emisión nunca duplica una factura.",
      },
      {
        id: "cobrar",
        ruta: "/inmuebles/cobranza-de-rentas",
        solucion: "cobranza-de-rentas",
        usuarioId: "usr-003",
        queHacer:
          "Pulsa «Cobrar» en una renta por vencer, registra la transferencia y búscala en la pestaña «Pagadas».",
        frase:
          "Cobrar una renta liquida también sus recargos, y Finanzas la ve como «Renta de local» en sus cuentas por cobrar.",
      },
      {
        id: "avisar",
        ruta: "/inmuebles/cobranza-de-rentas",
        solucion: "cobranza-de-rentas",
        usuarioId: "usr-003",
        queHacer:
          "Pulsa «Enviar avisos» y muestra la etapa de gestión de cada renta en la tabla.",
        frase:
          "Los recordatorios de pago salen por las mismas reglas de la cobranza automática: antes del vencimiento, el día de pago y con cada atraso.",
        requiereTambien: ["cobranza-automatica"],
      },
    ],
  },
  "servicio-a-clientes": {
    id: "servicio-a-clientes",
    titulo: "El locatario, atendido y medido",
    gancho:
      "Cada falla del locatario tiene meta de respuesta, llega a mantenimiento y, del lado comercial, cada contrato paga su comisión y dice de qué campaña vino.",
    pasos: [
      {
        id: "abrir-caso",
        ruta: "/inmuebles/servicio-a-clientes",
        solucion: "erp-de-plazas",
        usuarioId: "usr-015",
        queHacer:
          "Abre un caso de fuga en un local ocupado, respóndelo y muestra cómo cambia su meta de primera respuesta.",
        frase:
          "Cada caso tiene su meta de primera respuesta según la prioridad, y el tablero avisa cuáles van fuera de tiempo.",
      },
      {
        id: "escalar",
        ruta: "/inmuebles/servicio-a-clientes",
        solucion: "erp-de-plazas",
        usuarioId: "usr-015",
        queHacer:
          "En el panel del caso pulsa «Escalar a mantenimiento» y abre la orden correctiva desde su enlace.",
        frase:
          "Una falla del locatario se vuelve una orden de mantenimiento de la plaza sin volver a capturarla.",
        requiereTambien: ["mantenimiento-de-equipo"],
      },
      {
        id: "tablero-de-plaza",
        ruta: "/inmuebles/tablero-de-plaza",
        solucion: "erp-de-plazas",
        usuarioId: "usr-009",
        queHacer:
          "Elige la plaza del caso escalado y muestra el uso, la barra de estatus de los locales y sus últimos mantenimientos.",
        frase:
          "En una sola vista, cuánto de la plaza está firmado, qué se está negociando y qué mantenimiento lleva.",
      },
      {
        id: "asistente-de-plazas",
        ruta: "/copiloto/plazas",
        solucion: "erp-de-plazas",
        usuarioId: "usr-009",
        queHacer:
          "Pregunta por la ocupación de las plazas del norte en los últimos 12 meses y abre la fuente de la respuesta.",
        frase:
          "Las preguntas de siempre sobre las plazas se contestan con los datos de hoy y dicen de dónde salen.",
      },
      {
        id: "comisiones",
        ruta: "/inmuebles/comisiones",
        solucion: "erp-de-plazas",
        usuarioId: "usr-009",
        queHacer:
          "Muestra el estado de cuenta por vendedor, marca una comisión como pagada y abre el esquema.",
        frase:
          "Las comisiones salen al firmar, con el bono de quien no pidió excepción de precio, y cambiar el esquema no reescribe lo ya generado.",
      },
      {
        id: "campanas",
        ruta: "/inmuebles/campanas",
        solucion: "erp-de-plazas",
        usuarioId: "usr-009",
        queHacer:
          "Compara las campañas por prospectos, conversión y costo por prospecto, y da de alta una nueva.",
        frase:
          "Se sabe qué campaña trajo a cada prospecto y cuánto costó cada contrato que cerró.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
