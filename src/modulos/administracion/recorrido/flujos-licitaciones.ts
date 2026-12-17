import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de licitaciones y contratos (sub-plan 13b del
 * catálogo 88): del escaneo diario de portales a la validación de una
 * licitación y al contrato marco que consume sus pedidos. `datos.ts` lo lista
 * en Constructora, Servicios industriales y Completo. Todo es diseño propio,
 * por validar con Allan (decisión 16).
 */
export const FLUJOS_LICITACIONES = {
  licitaciones: {
    id: "licitaciones",
    titulo: "De la oportunidad al contrato",
    gancho:
      "Las licitaciones se detectan solas cada mañana; Comercial decide en qué participar y lleva el saldo de cada contrato marco.",
    pasos: [
      {
        id: "validar-licitacion",
        ruta: "/obra/licitaciones-de-venta",
        solucion: "licitaciones-y-contratos",
        usuarioId: "usr-009",
        queHacer:
          "Muestra el escaneo de hoy y sus ocho portales, elige la licitación de mayor encaje, revisa su pre-propuesta y pulsa «Validar».",
        frase:
          "El sistema revisa los portales y sugiere si conviene participar, con su encaje y lo que falta; la decisión y la firma siguen siendo de Comercial.",
        porValidar: true,
      },
      {
        id: "contrato-marco",
        ruta: "/obra/contratos-marco",
        solucion: "licitaciones-y-contratos",
        usuarioId: "usr-009",
        queHacer:
          "Abre el contrato que está por agotarse, muestra su barra y sus pedidos, y liga otro pedido del mismo cliente con «Ligar pedido».",
        frase:
          "Cada contrato marco lleva su monto máximo y sus precios pactados; los pedidos ligados consumen el saldo y el sistema avisa antes de que se agote o venza.",
        porValidar: true,
      },
      {
        id: "consulta-control-de-obra",
        ruta: "/obra/contratos-marco",
        solucion: "licitaciones-y-contratos",
        usuarioId: "usr-007",
        queHacer:
          "Entra como Control de obra y abre el mismo contrato: lo consulta, sin botones para ligar ni editar.",
        frase:
          "Obra ve lo que Comercial ya comprometió con el cliente, sin poder cambiarlo.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
