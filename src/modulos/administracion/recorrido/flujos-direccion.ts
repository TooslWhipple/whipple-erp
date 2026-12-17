import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de dirección y analítica (sub-plan 17 del
 * catálogo 88): el Director general ve lo urgente del día, compara sus
 * sucursales y recibe sus reportes por correo sin pedirlos. `datos.ts` lo
 * lista en Constructora, Distribuidora, Plazas y Completo. Todo es diseño
 * propio, por validar con Allan.
 */
export const FLUJOS_DIRECCION = {
  direccion: {
    id: "direccion",
    titulo: "La dirección ve todo en tres pantallas",
    gancho:
      "Lo urgente del día reunido por área, cuánto deja cada sucursal y los reportes que llegan solos al correo.",
    pasos: [
      {
        id: "operativo",
        ruta: "/tablero/operativo",
        solucion: "tablero-operativo",
        usuarioId: "usr-001",
        queHacer:
          "Lee cuántas tareas urgentes hay, filtra por un módulo y abre la más vencida para llegar a su pantalla.",
        frase:
          "Empieza el día sabiendo qué se venció y en qué área, sin recorrer módulo por módulo.",
        porValidar: true,
      },
      {
        id: "sucursales",
        ruta: "/tablero/sucursales",
        solucion: "tablero-por-sucursal",
        usuarioId: "usr-001",
        queHacer:
          "Revisa el comparativo del mes anterior, abre una sucursal para ver el desglose del costo y, en la pestaña «Reglas», sube la venta mínima funcional para ver cómo cambian las plazas.",
        frase:
          "Ve qué sucursal deja menos y qué plazas no se pagan solas, con reglas que él mismo ajusta.",
        porValidar: true,
      },
      {
        id: "programados",
        ruta: "/tablero/programados",
        solucion: "reportes-programados",
        usuarioId: "usr-001",
        queHacer:
          "Lee el reporte diario de dirección, pulsa «Enviar ahora» en uno de los reportes y revisa las notificaciones que el sistema ya envía.",
        frase:
          "Los reportes le llegan al correo sin pedirlos, y sabe qué avisos salen solos a sus clientes.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
