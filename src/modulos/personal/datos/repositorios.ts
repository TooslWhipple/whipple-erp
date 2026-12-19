import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatFecha, formatPorcentaje } from "@/nucleo/formato";

import type {
  Curso,
  Empleado,
  ParametrosDePersonal,
  Participacion,
} from "../dominio/tipos";
import {
  semillaCursos,
  semillaEmpleados,
  semillaParametros,
  semillaParticipaciones,
} from "./semillas";

/* Empleados y participaciones son de sucursal; cursos y parámetros, de empresa. */

export const repoEmpleados: Repositorio<Empleado> = crearRepositorio<Empleado>({
  coleccion: "personal.empleados",
  etiqueta: "Empleados",
  prefijoId: "emp",
  porSucursal: true,
  semilla: semillaEmpleados,
  describir: (empleado) => `${empleado.numero} · ${empleado.nombre}`,
});

export const repoCursos: Repositorio<Curso> = crearRepositorio<Curso>({
  coleccion: "personal.cursos",
  etiqueta: "Cursos",
  prefijoId: "cur",
  semilla: semillaCursos,
  describir: (curso) => `${curso.clave} · ${curso.nombre}`,
});

export const repoParticipaciones: Repositorio<Participacion> =
  crearRepositorio<Participacion>({
    coleccion: "personal.participaciones",
    etiqueta: "Participaciones en cursos",
    prefijoId: "par",
    porSucursal: true,
    semilla: semillaParticipaciones,
    describir: (p) =>
      `Empleado ${p.empleadoId} en el curso ${p.cursoId} del ${formatFecha(p.programadaPara)}`,
  });

/** Esencial: `parametrosDePersonal()` encuentra su fila también en modo «vacío». */
export const repoParametrosDePersonal: Repositorio<ParametrosDePersonal> =
  crearRepositorio<ParametrosDePersonal>({
    coleccion: "personal.parametros",
    etiqueta: "Parámetros de personal",
    prefijoId: "ppe",
    esencial: true,
    semilla: semillaParametros,
    describir: (p) => `Cargas sociales ${formatPorcentaje(p.cargasSociales)}`,
  });
