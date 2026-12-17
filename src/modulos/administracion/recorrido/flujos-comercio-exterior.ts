import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de comercio exterior (sub-plan 15 del catálogo
 * 88): la Jefa de compras lleva el contenedor a la aduana y avisa al pedido,
 * integra y libera su expediente, y Finanzas compara lo que costó traerlo
 * contra lo presupuestado. `datos.ts` lo lista en Constructora,
 * Distribuidora, Servicios industriales y Completo. El paso de Embarques no
 * manda a Pedidos y backorder: Servicios industriales no trae Compras e
 * inventario y se ocultaría. Expedientes y costos son diseño propio, por
 * validar con Allan.
 */
export const FLUJOS_COMERCIO_EXTERIOR = {
  "comercio-exterior": {
    id: "comercio-exterior",
    titulo: "Del contenedor a la bodega, con su aduana y su costo",
    gancho:
      "Cada contenedor se sigue del proveedor al almacén: la aduana no se libera sin su expediente y el flete se compara contra lo presupuestado.",
    pasos: [
      {
        id: "embarque-a-aduana",
        ruta: "/comercio-exterior/embarques",
        solucion: "embarques",
        usuarioId: "usr-006",
        queHacer:
          "Abre el embarque en tránsito que trae orden de compra, pulsa «Avanzar a «En aduana»» y lee el mensaje del aviso al seguimiento del pedido.",
        frase:
          "Cuando el contenedor llega a puerto, el pedido de Compras lo sabe sin que nadie lo capture dos veces.",
      },
      {
        id: "expediente-aduanal",
        ruta: "/comercio-exterior/expedientes",
        solucion: "expedientes-aduanales",
        usuarioId: "usr-006",
        queHacer:
          "Abre el expediente del embarque en aduana, marca sus documentos con el pedimento y la fracción, comprueba en Embarques que no pasa a Terrestre mientras falte alguno, libéralo, avánzalo e imprime la hoja del expediente.",
        frase:
          "La mercancía no sale de la aduana sin su checklist completo, y el expediente queda listo para imprimirse.",
        porValidar: true,
      },
      {
        id: "costos-logisticos",
        ruta: "/comercio-exterior/costos",
        solucion: "costos-logisticos",
        usuarioId: "usr-003",
        queHacer:
          "Abre el embarque cerrado con costos en dólares y compara su costo real contra el presupuesto, concepto por concepto y en pesos.",
        frase:
          "Finanzas ve cuánto costó de verdad traer cada contenedor y dónde se pasó del presupuesto.",
        porValidar: true,
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
