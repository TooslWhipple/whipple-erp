import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo del punto de venta (sub-plan 14 del catálogo
 * 88): la cajera abre su caja, vende en el mostrador con báscula y en la
 * venta rápida, corta la caja, y la Gerente comercial balancea la mercancía
 * entre tiendas. `datos.ts` lo lista en Distribuidora y Completo. Lo marcado
 * `porValidar` es diseño propio, por validar con Allan (decisiones 7, 11, 15
 * y 16).
 */
export const FLUJOS_PUNTO_DE_VENTA = {
  "punto-de-venta": {
    id: "punto-de-venta",
    titulo: "Del mostrador a la caja y al balanceo",
    gancho:
      "La venta de mostrador factura, cobra, descuenta inventario y cuadra la caja en un solo paso; lo que sobra en una tienda llega a la que le falta.",
    pasos: [
      {
        id: "abrir-caja",
        ruta: "/punto-de-venta/caja",
        solucion: "cajas",
        usuarioId: "usr-019",
        queHacer:
          "En «Caja 1 Matriz» captura un fondo inicial de 1,500 y la paridad del día, y pulsa «Abrir caja».",
        frase:
          "Sin caja abierta no se vende; el fondo y la paridad quedan fijos para todo el turno.",
        porValidar: true,
      },
      {
        id: "mostrador",
        ruta: "/punto-de-venta/mostrador",
        solucion: "pos-con-bascula",
        usuarioId: "usr-019",
        queHacer:
          "Busca una varilla, convierte 100 kg a piezas, agrégala con otro producto, mira el peso real contra el teórico y cobra en efectivo.",
        frase:
          "El mostrador vende por pieza, kilo o metro, compara la báscula con el peso teórico y deja factura, cobro y salida de inventario.",
        porValidar: true,
      },
      {
        id: "venta-rapida",
        ruta: "/punto-de-venta/venta-rapida",
        solucion: "punto-de-venta-rapido",
        usuarioId: "usr-019",
        queHacer:
          "Pulsa «Buscar artículos», usa «Buscar» en uno sin existencia para ver las otras tiendas, agrega otro con la tecla E y su clave, y cobra con tarjeta.",
        frase:
          "Si no hay en esta tienda, la cajera ve en segundos dónde sí hay; el escaneo agrega con la clave.",
      },
      {
        id: "corte",
        ruta: "/punto-de-venta/caja",
        solucion: "cajas",
        usuarioId: "usr-019",
        queHacer:
          "Revisa las ventas del turno con su forma de pago y pulsa «Corte final»: cuenta el efectivo por denominación y diez dólares.",
        frase:
          "El corte compara lo contado contra lo esperado al centavo y la caja queda cerrada.",
        porValidar: true,
      },
      {
        id: "balanceo",
        ruta: "/punto-de-venta/balanceo",
        solucion: "balanceo-entre-tiendas",
        usuarioId: "usr-009",
        queHacer:
          "Elige una sugerencia de la Matriz a Guadalajara, revisa la cobertura de las dos tiendas y pulsa «Enviar traspaso».",
        frase:
          "La tienda que tiene de sobra surte a la que debe reponer, sin contar dos veces lo que ya viene en camino.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
