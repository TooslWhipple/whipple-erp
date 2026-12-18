import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo del portal de inversionistas (sub-plan 20 del
 * catálogo 88): la inversionista entra con su propio usuario y ve lo que ha
 * aportado, lo que le han distribuido y lo que vale su participación, sin
 * pedirlo por correo. `datos.ts` lo lista en Plazas e inmobiliarias y
 * Completo. Todo es diseño propio, por validar con Allan.
 */
export const FLUJOS_INVERSIONISTAS = {
  "portal-de-inversionistas": {
    id: "portal-de-inversionistas",
    titulo: "El inversionista ve su dinero sin pedirlo por correo",
    gancho:
      "Cada inversionista entra a su portal y ve cuánto ha aportado, cuánto le han distribuido y cuánto vale hoy su participación, con su estado de cuenta listo para imprimir.",
    pasos: [
      {
        id: "mi-inversion",
        ruta: "/portales/inversionista",
        solucion: "portal-de-inversionistas",
        usuarioId: "usr-020",
        queHacer:
          "Lee los seis indicadores, en especial el múltiplo, y mira en la gráfica cómo ha crecido el valor de su participación en cada fondo.",
        frase:
          "Ve de un vistazo lo que aportó, lo que le falta por aportar y cuánto vale hoy su participación en cada fondo.",
      },
      {
        id: "movimientos",
        ruta: "/portales/inversionista/movimientos",
        solucion: "portal-de-inversionistas",
        usuarioId: "usr-020",
        queHacer:
          "Filtra las distribuciones y lee el total que ha recibido; expórtalas a CSV.",
        frase:
          "Cada aportación y cada distribución queda a la vista, sin pedir un estado de movimientos a la administración.",
      },
      {
        id: "estado-de-cuenta",
        ruta: "/portales/inversionista/reportes",
        solucion: "portal-de-inversionistas",
        usuarioId: "usr-020",
        queHacer:
          "Elige un fondo y su último trimestre, lee el estado de cuenta e imprímelo.",
        frase:
          "El estado de cuenta del trimestre sale cuadrado y listo para imprimir, sin armarlo a mano.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
