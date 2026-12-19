import type { Curso, Empleado, Participacion } from "./tipos";

/** Constructores de datos mínimos para las pruebas de personal. */

const MOMENTO = "2026-12-07T09:00:00-06:00";

const BASE = { creadoEn: MOMENTO, actualizadoEn: MOMENTO };

/** Empleado activo de la Matriz, sin usuario ligado. */
export function unEmpleado(parcial: Partial<Empleado> = {}): Empleado {
  return {
    ...BASE,
    id: "emp-1",
    sucursalId: "suc-001",
    numero: "0001",
    nombre: "Rosa Treviño Garza",
    puesto: "Técnica de mantenimiento",
    departamento: "Mantenimiento",
    zona: "Monterrey Centro",
    sueldoMensual: 20_000,
    ingreso: "2022-03-15",
    activo: true,
    ...parcial,
  };
}

/** Curso obligatorio activo con vigencia de 12 meses. */
export function unCurso(parcial: Partial<Curso> = {}): Curso {
  return {
    ...BASE,
    id: "cur-1",
    clave: "SH-01",
    nombre: "Seguridad e higiene",
    obligatorio: true,
    vigenciaMeses: 12,
    activo: true,
    ...parcial,
  };
}

/** Participación sin resultado del empleado y el curso por omisión. */
export function unaParticipacion(parcial: Partial<Participacion> = {}): Participacion {
  return {
    ...BASE,
    id: "par-1",
    sucursalId: "suc-001",
    empleadoId: "emp-1",
    cursoId: "cur-1",
    programadaPara: "2026-11-20",
    ...parcial,
  };
}
