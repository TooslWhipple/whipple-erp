import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de la app de campo (sub-plan 11b del catálogo
 * 88): una pantalla por paso. `datos.ts` lo lista en los paquetes que traen
 * Campo y logística. Toda la app es diseño propio, por validar con Allan.
 */
export const FLUJOS_APP_DE_CAMPO = {
  "app-de-campo": {
    id: "app-de-campo",
    titulo: "De la bodega a la firma del cliente",
    gancho:
      "El cliente sabe cuándo llega su pedido, el operador deja la prueba de entrega y el vendedor trabaja aunque no tenga señal.",
    pasos: [
      {
        id: "reparto",
        ruta: "/logistica/reparto",
        solucion: "app-de-reparto",
        usuarioId: "usr-017",
        queHacer:
          "Pulsa «Llegué», sube una foto de evidencia, firma con el nombre de quien recibe y marca la parada como entregada.",
        frase:
          "El operador ve su siguiente entrega con los materiales, y no puede marcarla sin foto y firma: la prueba de entrega queda en el sistema.",
        requiereTambien: ["planeador-de-rutas"],
        porValidar: true,
      },
      {
        id: "seguimiento",
        ruta: "/logistica/seguimiento",
        solucion: "reparto-con-aviso",
        usuarioId: "usr-009",
        queHacer:
          "Abre la parada entregada para ver sus avisos y su factura, y en una pendiente envía el aviso de «Surtiendo».",
        frase:
          "El cliente recibe un WhatsApp cuando surtimos, cuando sale la unidad con su hora estimada y cuando se entrega con su factura.",
        requiereTambien: ["app-de-reparto"],
        porValidar: true,
      },
      {
        id: "asesores",
        ruta: "/logistica/asesores",
        solucion: "app-de-asesores",
        usuarioId: "usr-010",
        queHacer:
          "Enciende «Sin señal», levanta un pedido, apágalo y pulsa «Sincronizar»; después cobra una factura del cliente.",
        frase:
          "El vendedor levanta pedidos y cobra desde el teléfono aunque no tenga señal: todo se sincroniza solo cuando la recupera.",
        requiereTambien: ["ruta-del-dia", "ventas-y-crm", "cobranza-multiforma"],
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
