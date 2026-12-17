import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujos del Recorrido de demo de espacios y del portal del cliente (sub-plan
 * 12b del catálogo 88): las oficinas y salas de punta a punta, como Gerente comercial,
 * y la app del cliente, como la arrendataria demo. `datos.ts` los lista en
 * Plazas e inmobiliarias y Completo, y el de oficinas y salas también en
 * Constructora. Diseño propio, por validar con Allan.
 */
export const FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE = {
  "oficinas-y-salas": {
    id: "oficinas-y-salas",
    titulo: "Oficinas y salas de punta a punta",
    gancho:
      "Del plano de la sede al contrato firmado y a la recepción: cada oficina libre, apartada o rentada se ve al momento y su renta se factura sola.",
    pasos: [
      {
        id: "plano",
        ruta: "/espacios/plano",
        solucion: "plano-de-espacios",
        usuarioId: "usr-009",
        queHacer:
          "En el piso 1 abre una oficina libre, apártala para un prospecto y muestra que cambia a ámbar; luego abre «Compartir plano».",
        frase:
          "El plano dice al momento qué oficina está libre, apartada o rentada y qué salas tienen hueco hoy; el resumen se cuenta del propio plano.",
        porValidar: true,
      },
      {
        id: "alta-y-contrato",
        ruta: "/espacios/oficinas",
        solucion: "alta-de-espacio",
        usuarioId: "usr-009",
        queHacer:
          "Crea una oficina como borrador, intenta publicarla sin foto y lee los motivos; sube una foto, publícala y genera su contrato con un cliente.",
        frase:
          "Una oficina solo se publica completa y con su tarifa; el contrato toma la renta del tarifario y su mensualidad se factura cada mes con la misma regla que los locales.",
        porValidar: true,
      },
      {
        id: "recepcion",
        ruta: "/espacios/recepcion",
        solucion: "recepcion-y-check-in",
        usuarioId: "usr-009",
        queHacer:
          "Registra la llegada de un visitante y su salida; luego haz el check-in de una reserva de sala del día.",
        frase:
          "La recepción sabe quién está dentro y qué sala se está usando, sin pedir identificaciones ni fotos.",
        requiereTambien: ["plano-de-espacios"],
        porValidar: true,
      },
    ],
  },
  "app-del-cliente": {
    id: "app-del-cliente",
    titulo: "El cliente en su app",
    gancho:
      "El arrendatario y el cliente de oficinas ven sus rentas, pagan por liga, reportan fallas y reservan salas sin llamar a la administración.",
    pasos: [
      {
        id: "inicio",
        ruta: "/portales/cliente",
        solucion: "app-del-cliente",
        usuarioId: "usr-018",
        queHacer:
          "Entra como Lucía Garza Montemayor y muestra su local y su oficina con su renta y su vigencia.",
        frase:
          "Es la misma app para el arrendatario de un local y para quien renta una oficina: cada uno ve solo lo suyo.",
        requiereTambien: ["erp-de-plazas"],
        porValidar: true,
      },
      {
        id: "pagar",
        ruta: "/portales/cliente/rentas",
        solucion: "app-del-cliente",
        usuarioId: "usr-018",
        queHacer:
          "En una renta con saldo pulsa «Pagar», muestra la liga y su vigencia y confirma con tarjeta.",
        frase:
          "El cliente paga su renta por liga y el pago se concilia solo: Finanzas lo ve aplicado sin capturarlo.",
        requiereTambien: ["cobranza-de-rentas", "pagos-y-conciliacion"],
        porValidar: true,
      },
      {
        id: "estado-de-cuenta",
        ruta: "/portales/cliente/estado-de-cuenta",
        solucion: "app-del-cliente",
        usuarioId: "usr-018",
        queHacer: "Muestra el saldo, lo vencido y los cargos y abonos más recientes.",
        frase:
          "El estado de cuenta del cliente es el mismo que ve crédito y cobranza: no hay dos versiones del saldo.",
        requiereTambien: ["credito-y-estado-de-cuenta"],
        porValidar: true,
      },
      {
        id: "casos",
        ruta: "/portales/cliente/casos",
        solucion: "app-del-cliente",
        usuarioId: "usr-018",
        queHacer:
          "Reporta una falla de su local y muestra cómo aparece recibida con su fecha.",
        frase:
          "El reporte llega directo a servicio a clientes con su meta de respuesta; el cliente ve el avance sin llamar.",
        requiereTambien: ["erp-de-plazas"],
        porValidar: true,
      },
      {
        id: "salas",
        ruta: "/portales/cliente/salas",
        solucion: "app-del-cliente",
        usuarioId: "usr-018",
        queHacer:
          "Reserva una hora en una sala, intenta traslapar otra para ver el motivo y cancela la primera.",
        frase:
          "Las salas se reservan por hora sin choques, y la recepción ve la reserva para hacer el check-in.",
        requiereTambien: ["plano-de-espacios"],
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
