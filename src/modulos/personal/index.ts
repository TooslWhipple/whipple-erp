/*
 * API pública de `personal` (Contrato del sub-plan 16b). Otros módulos
 * importan solo de aquí; el tablero por sucursal (sub-plan 17) lee la
 * cobertura de capacitación, el costo de personal y las cargas sociales.
 */

export type {
  CausaDeIncumplimiento,
  Curso,
  Empleado,
  ParametrosDePersonal,
  Participacion,
  ResultadoDeParticipacion,
} from "./dominio/tipos";

export { coberturaDeCapacitacion, costoDePersonalPorSucursal } from "./datos/lectura";

export { CARGAS_SOCIALES_POR_OMISION } from "./dominio/plantilla";

export { guardarParametrosDePersonal, parametrosDePersonal } from "./datos/parametros";

export {
  repoCursos,
  repoEmpleados,
  repoParametrosDePersonal,
  repoParticipaciones,
} from "./datos/repositorios";
