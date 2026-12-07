/*
 * API pública de `proyectos` (contrato C6). Otros módulos importan solo de aquí.
 */

export type { EstadoProyecto, Proyecto } from "./dominio/tipos";

export {
  ESTADOS_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  TONO_ESTADO_PROYECTO,
  fechasCoherentes,
  importesDeVenta,
  margenEsperado,
  presupuestoTotal,
  rentabilidadEsperada,
  repartoPresupuesto,
  siguienteClaveProyecto,
  valorContratado,
} from "./dominio/reglas";

export { repoProyectos } from "./datos/repositorios";

export { semillaProyectos } from "./datos/semillas";
