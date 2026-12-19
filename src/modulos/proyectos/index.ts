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

export type {
  EstadoDeEtapa,
  EtapaDeServicio,
  IdEtapaDeServicio,
  LineaDeServicio,
  PartidaDeServicio,
  ServicioContratado,
  TipoDeServicio,
} from "./servicios/dominio/tipos";

export {
  ETAPAS_DE_SERVICIO,
  ETIQUETA_ETAPA_DE_SERVICIO,
  ETIQUETA_LINEA_DE_SERVICIO,
  ETIQUETA_TIPO_DE_SERVICIO,
  LINEAS_DE_SERVICIO,
  estaCerrado,
  zonasDe,
} from "./servicios/dominio/servicios";

export { repoServicios } from "./servicios/datos/repositorio";

export { semillaServicios } from "./servicios/datos/semillas";
