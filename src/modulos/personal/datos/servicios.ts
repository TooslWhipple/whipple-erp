import { contextoDatos } from "@/nucleo/datos/contexto";
import { normalizarBusqueda } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { CAUSAS, sePuedeRegistrar } from "../dominio/cumplimiento";
import {
  esUsuarioInterno,
  ligadoA,
  siguienteNumeroDeEmpleado,
} from "../dominio/plantilla";
import type {
  CausaDeIncumplimiento,
  Curso,
  DatosDeCurso,
  DatosDeEmpleado,
  Empleado,
  Participacion,
  ResultadoDeParticipacion,
} from "../dominio/tipos";
import { repoCursos, repoEmpleados, repoParticipaciones } from "./repositorios";

/*
 * Servicios de plantilla, cursos y participaciones (sub-plan 16b). No
 * consultan permisos: los aplica la pantalla con `usePermiso`. Nada se
 * elimina: un empleado se da de baja y un curso se desactiva.
 */

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function requerido(valor: string, campo: string): string {
  const limpio = valor.trim();
  if (!limpio) throw new ErrorDeNegocio(`Escribe ${campo}.`);
  return limpio;
}

function fechaValida(fecha: FechaISO, campo: string): FechaISO {
  if (!FORMATO_FECHA.test(fecha)) throw new ErrorDeNegocio(`Elige ${campo}.`);
  return fecha;
}

async function empleadoExistente(id: string): Promise<Empleado> {
  const empleado = await repoEmpleados.obtener(id);
  if (!empleado) {
    throw new ErrorDeNegocio(
      "No se encontró el empleado. Puede que sea de otra sucursal.",
    );
  }
  return empleado;
}

/** El usuario a ligar: debe existir, ser personal de la empresa y no estar ligado a otro empleado. */
async function usuarioParaLigar(usuarioId: string, empleadoId?: string): Promise<string> {
  const usuario = (await repoUsuarios.listarTodas()).find((u) => u.id === usuarioId);
  if (!usuario) throw new ErrorDeNegocio("No se encontró el usuario que quieres ligar.");
  if (!esUsuarioInterno(usuario)) {
    throw new ErrorDeNegocio(
      `${usuario.nombre} es usuario de un proveedor o de un cliente: no es personal de la empresa.`,
    );
  }
  const ligado = ligadoA(await repoEmpleados.listarTodas(), usuarioId, empleadoId);
  if (ligado) {
    throw new ErrorDeNegocio(
      `${usuario.nombre} ya está ligado al empleado ${ligado.numero} · ${ligado.nombre}.`,
    );
  }
  return usuario.id;
}

/** Da de alta un empleado en la sucursal activa (con el número siguiente) o edita uno existente. */
export async function guardarEmpleado(
  datos: DatosDeEmpleado,
  id?: string,
): Promise<Empleado> {
  const { hoy } = contextoDatos();
  if (!(datos.sueldoMensual > 0)) {
    throw new ErrorDeNegocio("El sueldo mensual debe ser mayor a cero.");
  }
  const ingreso = fechaValida(datos.ingreso, "la fecha de ingreso");
  if (ingreso > hoy) throw new ErrorDeNegocio("La fecha de ingreso no puede ser futura.");
  const limpios = {
    nombre: requerido(datos.nombre, "el nombre"),
    puesto: requerido(datos.puesto, "el puesto"),
    departamento: requerido(datos.departamento, "el departamento"),
    zona: requerido(datos.zona, "la zona"),
    sueldoMensual: datos.sueldoMensual,
    ingreso,
    usuarioId: datos.usuarioId ? await usuarioParaLigar(datos.usuarioId, id) : undefined,
  };
  if (id !== undefined) {
    await empleadoExistente(id);
    return repoEmpleados.actualizar(id, limpios);
  }
  const numeros = (await repoEmpleados.listarTodas()).map((e) => e.numero);
  return repoEmpleados.crear({
    ...limpios,
    numero: siguienteNumeroDeEmpleado(numeros),
    activo: true,
  });
}

async function cambiarActivo(id: string, activo: boolean): Promise<Empleado> {
  const empleado = await empleadoExistente(id);
  if (empleado.activo === activo) {
    throw new ErrorDeNegocio(
      activo
        ? `${empleado.nombre} ya está activo.`
        : `${empleado.nombre} ya está dado de baja.`,
    );
  }
  return repoEmpleados.actualizar(id, { activo });
}

/** Da de baja al empleado: la fila se conserva. */
export function darDeBajaEmpleado(id: string): Promise<Empleado> {
  return cambiarActivo(id, false);
}

/** Vuelve a dar de alta a un empleado dado de baja. */
export function reactivarEmpleado(id: string): Promise<Empleado> {
  return cambiarActivo(id, true);
}

/** Da de alta o edita un curso; la clave no se repite y la vigencia, si la hay, es en meses enteros. */
export async function guardarCurso(datos: DatosDeCurso, id?: string): Promise<Curso> {
  const clave = requerido(datos.clave, "la clave");
  const nombre = requerido(datos.nombre, "el nombre del curso");
  const { vigenciaMeses } = datos;
  if (
    vigenciaMeses !== undefined &&
    !(Number.isInteger(vigenciaMeses) && vigenciaMeses > 0)
  ) {
    throw new ErrorDeNegocio(
      "La vigencia debe ser un número entero de meses mayor a cero.",
    );
  }
  const cursos = await repoCursos.listarTodas();
  const repetido = cursos.find(
    (c) => c.id !== id && normalizarBusqueda(c.clave) === normalizarBusqueda(clave),
  );
  if (repetido) {
    throw new ErrorDeNegocio(`La clave ${clave} ya es del curso «${repetido.nombre}».`);
  }
  const limpios = {
    clave,
    nombre,
    obligatorio: datos.obligatorio,
    vigenciaMeses,
    activo: datos.activo,
  };
  if (id !== undefined) {
    if (!cursos.some((c) => c.id === id)) {
      throw new ErrorDeNegocio("No se encontró el curso.");
    }
    return repoCursos.actualizar(id, limpios);
  }
  return repoCursos.crear(limpios);
}

/** Programa a un empleado activo en un curso activo, de hoy en adelante, sin duplicar la cita. */
export async function programarParticipacion(entrada: {
  empleadoId: string;
  cursoId: string;
  programadaPara: FechaISO;
}): Promise<Participacion> {
  const { hoy } = contextoDatos();
  const empleado = await empleadoExistente(entrada.empleadoId);
  if (!empleado.activo) {
    throw new ErrorDeNegocio(
      `${empleado.nombre} está dado de baja: no se le programan cursos.`,
    );
  }
  const curso = (await repoCursos.listarTodas()).find((c) => c.id === entrada.cursoId);
  if (!curso || !curso.activo) {
    throw new ErrorDeNegocio("Elige un curso activo.");
  }
  const programadaPara = fechaValida(entrada.programadaPara, "la fecha del curso");
  if (programadaPara < hoy) {
    throw new ErrorDeNegocio("La fecha del curso no puede ser anterior a hoy.");
  }
  const duplicada = (await repoParticipaciones.listarTodas()).some(
    (p) =>
      p.empleadoId === empleado.id &&
      p.cursoId === curso.id &&
      p.programadaPara === programadaPara &&
      p.resultado === undefined,
  );
  if (duplicada) {
    throw new ErrorDeNegocio(
      `${empleado.nombre} ya tiene programado «${curso.nombre}» para esa fecha.`,
    );
  }
  return repoParticipaciones.crear({
    sucursalId: empleado.sucursalId,
    empleadoId: empleado.id,
    cursoId: curso.id,
    programadaPara,
  });
}

/** Resuelve una participación sin resultado cuya fecha ya llegó; la no cumplida exige su causa. */
export async function registrarResultado(entrada: {
  id: string;
  resultado: ResultadoDeParticipacion;
  causa?: CausaDeIncumplimiento;
}): Promise<Participacion> {
  const { hoy, ahora } = contextoDatos();
  const participacion = await repoParticipaciones.obtener(entrada.id);
  if (!participacion) {
    throw new ErrorDeNegocio(
      "No se encontró la participación. Puede que sea de otra sucursal.",
    );
  }
  if (!sePuedeRegistrar(participacion, hoy)) {
    throw new ErrorDeNegocio(
      participacion.resultado === undefined
        ? "El curso aún no llega: su resultado se registra a partir de su fecha."
        : "Esta participación ya tiene su resultado registrado.",
    );
  }
  if (
    entrada.resultado === "NO_CUMPLIDA" &&
    !(entrada.causa && CAUSAS.includes(entrada.causa))
  ) {
    throw new ErrorDeNegocio("Elige la causa de que no se cumpliera.");
  }
  if (entrada.resultado === "CUMPLIDA" && entrada.causa !== undefined) {
    throw new ErrorDeNegocio("Una participación cumplida no lleva causa.");
  }
  return repoParticipaciones.actualizar(participacion.id, {
    resultado: entrada.resultado,
    causa: entrada.causa,
    registradaEn: ahora,
  });
}
