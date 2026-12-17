import { Gauge, HandCoins, Headset, Megaphone, ReceiptText } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Operación de plazas (sub-plan 12 del catálogo 88): cobranza de rentas por
 * aniversario y el cierre de `erp-de-plazas` (servicio a clientes, comisiones,
 * campañas y tablero de plaza), sumados al módulo `inmuebles` sin editar su
 * manifiesto (C1.3). Solo importa tipos e iconos; la tarea de emisión de
 * rentas se carga con `import()` (C1.10). Sin alertas ni autorizaciones.
 */
export const aporteOperacionDePlazas: AporteDeModulo = {
  modulo: "inmuebles",
  soluciones: ["cobranza-de-rentas"],
  navegacion: [
    {
      ruta: "/inmuebles/cobranza-de-rentas",
      etiqueta: "Cobranza de rentas",
      icono: ReceiptText,
      permiso: "inmuebles.rentas.ver",
      solucion: "cobranza-de-rentas",
    },
    {
      ruta: "/inmuebles/tablero-de-plaza",
      etiqueta: "Tablero de plaza",
      icono: Gauge,
      permiso: "inmuebles.tablero-de-plaza.ver",
      solucion: "erp-de-plazas",
    },
    {
      ruta: "/inmuebles/servicio-a-clientes",
      etiqueta: "Servicio a clientes",
      icono: Headset,
      permiso: "inmuebles.casos.ver",
      solucion: "erp-de-plazas",
    },
    {
      ruta: "/inmuebles/comisiones",
      etiqueta: "Comisiones",
      icono: HandCoins,
      permiso: "inmuebles.comisiones.ver",
      solucion: "erp-de-plazas",
    },
    {
      ruta: "/inmuebles/campanas",
      etiqueta: "Campañas",
      icono: Megaphone,
      permiso: "inmuebles.campanas.ver",
      solucion: "erp-de-plazas",
    },
  ],
  recursos: [
    { id: "rentas", etiqueta: "Cobranza de rentas", acciones: ["ver", "operar"] },
    {
      id: "casos",
      etiqueta: "Servicio a clientes",
      acciones: ["ver", "crear", "atender"],
    },
    { id: "comisiones", etiqueta: "Comisiones", acciones: ["ver", "configurar"] },
    { id: "campanas", etiqueta: "Campañas", acciones: ["ver", "editar"] },
    { id: "tablero-de-plaza", etiqueta: "Tablero de plaza", acciones: ["ver"] },
  ],
  tareas: async () => (await import("./operacion/tareas")).tareasDeOperacion(),
};
