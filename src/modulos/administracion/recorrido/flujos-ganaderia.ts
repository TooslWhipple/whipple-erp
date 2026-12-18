import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de ganadería (sub-plan 19 del catálogo 88): el
 * Director general abre el corral con margen bajo y ve su curva recalculada
 * al reimplante con las acciones sugeridas, y luego el corral con días de
 * consumo atípicos y el cambio de fórmula atrasado. `datos.ts` lo lista solo
 * en Completo. Todo es diseño propio, por validar con Allan. El sub-plan 19b
 * agrega sus pasos en su propio archivo.
 */
export const FLUJOS_GANADERIA = {
  "ganaderia-engorda": {
    id: "ganaderia-engorda",
    titulo: "Cada corral contra su proyección",
    gancho:
      "La curva de peso proyectada contra la real de cada corral, el recálculo al reimplante con su margen, y la alimentación contra lo normal con quién no cambió la fórmula a tiempo.",
    pasos: [
      {
        id: "corrales",
        ruta: "/ganaderia/corrales",
        solucion: "proyeccion-y-reimplante",
        usuarioId: "usr-001",
        queHacer:
          "Abre el ciclo con el margen en ámbar (ya viene elegido al cargar) y ve la curva recalculada al reimplante con su banda, la sensibilidad y las acciones sugeridas.",
        frase:
          "Sabe a mitad del ciclo si el corral va a llegar al peso y al margen, no hasta que lo vende.",
      },
      {
        id: "alimentacion",
        ruta: "/ganaderia/alimentacion",
        solucion: "alimentacion",
        usuarioId: "usr-001",
        queHacer:
          "Ve el corral con días atípicos en la serie «Atípico» y su aviso en rojo, y en «Cumplimiento de cambio de fórmula» el «No cambió · resp. turno».",
        frase:
          "Ve qué corral comió de más y quién no cambió la fórmula a tiempo, sin esperar al reporte de nutrición.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
