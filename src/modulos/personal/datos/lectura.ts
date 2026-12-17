import { contextoDatos } from "@/nucleo/datos/contexto";

import { costoPorSucursal } from "../dominio/plantilla";
import { coberturaObligatoria, type Cobertura } from "../dominio/vigencias";
import { parametrosDePersonal } from "./parametros";
import { repoCursos, repoEmpleados, repoParticipaciones } from "./repositorios";

/*
 * Lecturas del contrato para el tablero por sucursal (decisiones 7, 10 y 11
 * del sub-plan 16b). Leen todas las sucursales, sin importar la activa: el
 * tablero compara sucursales.
 */

/** Capacitación obligatoria completada de una sucursal, o de toda la empresa sin argumento. */
export async function coberturaDeCapacitacion(sucursalId?: string): Promise<Cobertura> {
  const [todos, cursos, participaciones] = await Promise.all([
    repoEmpleados.listarTodas(),
    repoCursos.listarTodas(),
    repoParticipaciones.listarTodas(),
  ]);
  const empleados =
    sucursalId === undefined ? todos : todos.filter((e) => e.sucursalId === sucursalId);
  const ids = new Set(empleados.map((e) => e.id));
  return coberturaObligatoria(
    empleados,
    cursos,
    participaciones.filter((p) => ids.has(p.empleadoId)),
    contextoDatos().hoy,
  );
}

/** Costo mensual de personal con cargas sociales, por id de sucursal. */
export async function costoDePersonalPorSucursal(): Promise<Record<string, number>> {
  const [empleados, parametros] = await Promise.all([
    repoEmpleados.listarTodas(),
    parametrosDePersonal(),
  ]);
  return costoPorSucursal(empleados, parametros.cargasSociales);
}
