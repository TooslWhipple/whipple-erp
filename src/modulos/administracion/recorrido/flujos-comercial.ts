import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo comercial (sub-plan 13 del catálogo 88): del
 * cotizador con descuento autorizado en dos niveles al descuento especial
 * sobre un pedido, las promociones vigentes y los puntos del cliente.
 * `datos.ts` lo lista en los paquetes Distribuidora y Completo. Lo marcado
 * `porValidar` es diseño propio, por validar con Allan (decisiones 3, 4, 10,
 * 12, 15 y 17).
 */
export const FLUJOS_COMERCIAL = {
  comercial: {
    id: "comercial",
    titulo: "De la cotización al descuento autorizado",
    gancho:
      "El vendedor cotiza viendo su margen y la existencia; el descuento fuera de política no sale sin la firma de quien corresponde.",
    pasos: [
      {
        id: "cotizar",
        ruta: "/ventas/cotizador",
        solucion: "cotizador",
        usuarioId: "usr-010",
        queHacer:
          "Elige un cliente, agrega tres productos, sube el descuento a 8%, guarda el borrador y pulsa «Solicitar autorización» con un motivo.",
        frase:
          "El vendedor ve al teclear el precio neto contra lista, el margen contra el objetivo y el piso, y si alcanza la existencia; más de 5% pide dos firmas.",
        porValidar: true,
      },
      {
        id: "autorizar-gerente",
        ruta: "/bandeja/autorizaciones",
        solucion: "autorizaciones",
        usuarioId: "usr-009",
        queHacer:
          "Abre «Descuento de cotización» y autoriza el primer nivel; muestra que el segundo ya no es suyo.",
        frase:
          "La Gerente comercial firma su nivel desde su bandeja; el siguiente nivel es de Dirección.",
        requiereTambien: ["cotizador"],
      },
      {
        id: "autorizar-direccion",
        ruta: "/bandeja/autorizaciones",
        solucion: "autorizaciones",
        usuarioId: "usr-001",
        queHacer: "Autoriza el segundo nivel del mismo descuento.",
        frase:
          "Dirección cierra el descuento que rebasa la política; sin su firma, la cotización no se puede enviar.",
        requiereTambien: ["cotizador"],
        porValidar: true,
      },
      {
        id: "enviar",
        ruta: "/ventas/cotizador",
        solucion: "cotizador",
        usuarioId: "usr-010",
        queHacer:
          "Abre de nuevo la cotización, pulsa «Enviar al cliente» y luego elige «Recotizar desde el historial» para el mismo cliente.",
        frase:
          "Ya autorizada sale al cliente; la próxima vez se recotiza con los precios anteriores y vuelve a pasar por la aprobación.",
      },
      {
        id: "descuento-especial",
        ruta: "/ventas/descuentos",
        solucion: "solicitudes-de-descuento",
        usuarioId: "usr-010",
        queHacer:
          "Pulsa «Nueva solicitud», elige un pedido abierto y pide 10% sobre dos piezas con su motivo; muestra las cuatro pestañas.",
        frase:
          "Un descuento sobre un pedido se pide por partida y por piezas, con tope de 40%, y se aplica solo cuando el gerente lo acepta.",
        porValidar: true,
      },
      {
        id: "promociones",
        ruta: "/ventas/promociones",
        solucion: "promociones",
        usuarioId: "usr-010",
        queHacer:
          "Filtra por departamento y usa «Probar promoción» con un cemento para ver cuál gana.",
        frase:
          "Las campañas y liquidaciones viven en un solo lugar; si dos aplican, gana la de mayor descuento.",
        porValidar: true,
      },
      {
        id: "puntos",
        ruta: "/ventas/puntos",
        solucion: "programa-de-puntos",
        usuarioId: "usr-010",
        queHacer:
          "Abre un cliente con saldo y muestra sus acumulaciones por factura, sus canjes y la caducidad del año anterior.",
        frase:
          "Cada factura suma puntos al cliente; los de cada año vencen el 31 de diciembre y se canjean en mostrador.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
