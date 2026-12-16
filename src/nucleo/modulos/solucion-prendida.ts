import type { IdSolucion } from "./soluciones";

/**
 * ¿Está prendida la solución? Para leerlo fuera de React (servicios y
 * tareas). El store de configuración se carga con `import()` dentro de la
 * función: lo importa el registro de módulos, y un import estático aquí
 * cerraría el ciclo con los servicios que la llaman (C1.10). Sin estado
 * guardado, el store trae todas las soluciones disponibles.
 */
export async function solucionPrendida(id: IdSolucion): Promise<boolean> {
  const { storeConfiguracion } = await import("./configuracion");
  return storeConfiguracion.getState().solucionesActivas.includes(id);
}
