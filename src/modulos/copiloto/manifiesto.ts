import { Handshake, RadioTower, Sparkles, Truck } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Copiloto (sub-plan 18 del catálogo 88, C9.2): preguntas sobre la operación,
 * el abasto y las ventas, contestadas con los datos de la demo. No requiere
 * módulos: lee sus índices y dice qué falta prender. Solo importa tipos e
 * iconos (C1.10); la gestión fiscal y el centro de inteligencia entran con un
 * aporte (C1.3).
 */
export const manifiestoCopiloto: ManifiestoModulo = {
  id: "copiloto",
  nombre: "Copiloto",
  descripcion:
    "Preguntas en lenguaje natural sobre la operación, el abasto y las ventas, con la respuesta y de dónde sale.",
  icono: Sparkles,
  area: "IA y agentes",
  esencial: false,
  requiere: [],
  soluciones: ["copiloto-operacion", "copiloto-abasto", "copiloto-comercial"],
  navegacion: [
    {
      ruta: "/copiloto/operacion",
      etiqueta: "Copiloto de operación",
      icono: RadioTower,
      permiso: "copiloto.operacion.ver",
      solucion: "copiloto-operacion",
    },
    {
      ruta: "/copiloto/abasto",
      etiqueta: "Copiloto de abasto",
      icono: Truck,
      permiso: "copiloto.abasto.ver",
      solucion: "copiloto-abasto",
    },
    {
      ruta: "/copiloto/comercial",
      etiqueta: "Copiloto de ventas",
      icono: Handshake,
      permiso: "copiloto.comercial.ver",
      solucion: "copiloto-comercial",
    },
  ],
  recursos: [
    { id: "operacion", etiqueta: "Copiloto de operación", acciones: ["ver"] },
    { id: "abasto", etiqueta: "Copiloto de abasto", acciones: ["ver"] },
    { id: "comercial", etiqueta: "Copiloto de ventas", acciones: ["ver", "supervisar"] },
  ],
};
