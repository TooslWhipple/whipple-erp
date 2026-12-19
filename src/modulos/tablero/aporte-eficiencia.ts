import { CalendarRange } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Eficiencia semanal por línea de servicio (sub-plan 16 del catálogo 88),
 * sumada al tablero sin editar su manifiesto (C1.3). Solo importa tipos e
 * iconos (C1.10).
 */
export const aporteEficiencia: AporteDeModulo = {
  modulo: "tablero",
  soluciones: ["eficiencia-semanal"],
  navegacion: [
    {
      ruta: "/tablero/eficiencia",
      etiqueta: "Eficiencia semanal",
      icono: CalendarRange,
      permiso: "tablero.eficiencia.ver",
      solucion: "eficiencia-semanal",
    },
  ],
  recursos: [
    { id: "eficiencia", etiqueta: "Eficiencia semanal", acciones: ["ver", "exportar"] },
  ],
};
