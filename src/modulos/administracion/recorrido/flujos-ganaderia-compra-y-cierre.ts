import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de compra y cierre de ganadería (sub-plan 19b
 * del catálogo 88): el Director general simula una compra hasta ver el punto
 * de equilibrio y luego resuelve un rojo del checklist y cierra un ciclo.
 * `datos.ts` lo lista solo en Completo. Todo es diseño propio, por validar
 * con Allan.
 */
export const FLUJOS_GANADERIA_COMPRA_Y_CIERRE = {
  "ganaderia-compra-y-cierre": {
    id: "ganaderia-compra-y-cierre",
    titulo: "Comprar con números y cerrar sin pendientes",
    gancho:
      "Antes de comprar, cuánto pagar por kilo según la merma del origen y el punto de equilibrio; al cerrar, un checklist que no deja cerrar con pendientes y guarda lo proyectado contra lo real.",
    pasos: [
      {
        id: "simulador",
        ruta: "/ganaderia/simulador",
        solucion: "simulador-de-compra",
        usuarioId: "usr-001",
        queHacer:
          "Elige un proveedor de la zona Norte, captura 100 cabezas, 300 kg, un precio y 9 h, y ve la merma esperada, el costo por kilo llegado, el margen y el punto de equilibrio; sube el precio por arriba del punto y velo en rojo.",
        frase:
          "Sabe cuánto puede pagar por kilo antes de comprar, con la merma real de ese origen y no con un promedio de memoria.",
      },
      {
        id: "cierre",
        ruta: "/ganaderia/cierre",
        solucion: "cierre-de-ciclo",
        usuarioId: "usr-001",
        queHacer:
          "Elige el ciclo con el ID duplicado, resuelve sus rojos (ticket de báscula, ID duplicado y remisión) y ciérralo con su comentario; luego búscalo en «Histórico» con su margen real.",
        frase:
          "Ningún ciclo se cierra con pendientes, y cada cierre queda con su margen real contra lo proyectado.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
