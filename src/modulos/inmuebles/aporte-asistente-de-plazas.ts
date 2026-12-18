import { MessagesSquare } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Asistente de plazas (sub-plan 21d del catálogo 88), sumado al módulo
 * `inmuebles` sin editar su manifiesto (C1.3): cuelga de `erp-de-plazas` y usa
 * el permiso del Tablero de plaza que ya tienen los roles, así que aparece con
 * la operación de plazas aunque el módulo Copiloto esté apagado. La pantalla
 * vive en `copiloto/plazas` y solo la carga su ruta; este aporte la nombra como
 * texto y no importa nada de `copiloto`. No agrega recursos ni soluciones;
 * solo importa tipos e iconos (C1.10).
 */
export const aporteAsistenteDePlazas: AporteDeModulo = {
  modulo: "inmuebles",
  navegacion: [
    {
      ruta: "/copiloto/plazas",
      etiqueta: "Asistente de plazas",
      icono: MessagesSquare,
      permiso: "inmuebles.tablero-de-plaza.ver",
      solucion: "erp-de-plazas",
    },
  ],
};
