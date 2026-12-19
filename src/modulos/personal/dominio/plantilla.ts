import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { anioDe } from "@/nucleo/fechas";
import { normalizarBusqueda } from "@/nucleo/formato";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import type { Empleado } from "./tipos";

/*
 * Reglas de la plantilla (decisiones 2, 6, 9, 10 y 12 del sub-plan 16b):
 * costo con cargas sociales, antigüedad, consecutivo y agrupación por nombre.
 */

/** Cargas sociales por omisión (32 %, captura del tablero por sucursal); solo la usa la semilla. */
export const CARGAS_SOCIALES_POR_OMISION = 0.32;

/** Dígitos del número de empleado: "0001". */
const DIGITOS_NUMERO_EMPLEADO = 4;

/** Sueldo mensual con cargas sociales, a centavos. */
export function costoMensualConCargas(sueldo: number, cargasSociales: number): number {
  return redondearCentavos(sueldo * (1 + cargasSociales));
}

/** Los empleados activos: los que cuentan en costo, cobertura y alertas. */
export function empleadosActivos(empleados: readonly Empleado[]): Empleado[] {
  return empleados.filter((empleado) => empleado.activo);
}

/** Costo mensual con cargas de los empleados activos, por id de sucursal; sin activos no hay llave. */
export function costoPorSucursal(
  empleados: readonly Empleado[],
  cargasSociales: number,
): Record<string, number> {
  const sueldos = new Map<string, number[]>();
  for (const empleado of empleadosActivos(empleados)) {
    const lista = sueldos.get(empleado.sucursalId) ?? [];
    lista.push(empleado.sueldoMensual);
    sueldos.set(empleado.sucursalId, lista);
  }
  return Object.fromEntries(
    [...sueldos].map(([sucursalId, lista]) => [
      sucursalId,
      costoMensualConCargas(sumar(lista), cargasSociales),
    ]),
  );
}

/** Años cumplidos por calendario: un día antes del aniversario cuenta uno menos. */
export function antiguedadEnAnios(ingreso: FechaISO, hoy: FechaISO): number {
  const antesDelAniversario = hoy.slice(5) < ingreso.slice(5) ? 1 : 0;
  return anioDe(hoy) - anioDe(ingreso) - antesDelAniversario;
}

/** El mayor número numérico más uno, a cuatro dígitos; ignora lo que no es número. */
export function siguienteNumeroDeEmpleado(numeros: readonly string[]): string {
  const mayor = numeros
    .filter((numero) => /^\d+$/.test(numero))
    .reduce((maximo, numero) => Math.max(maximo, Number(numero)), 0);
  return String(mayor + 1).padStart(DIGITOS_NUMERO_EMPLEADO, "0");
}

export type EstadoDeEmpleado = "ACTIVO" | "BAJA";

export const ETIQUETA_ESTADO_EMPLEADO: Record<EstadoDeEmpleado, string> = {
  ACTIVO: "Activo",
  BAJA: "Baja",
};

export const TONO_ESTADO_EMPLEADO: Record<EstadoDeEmpleado, TonoChip> = {
  ACTIVO: "verde",
  BAJA: "neutro",
};

export function estadoDeEmpleado(empleado: Pick<Empleado, "activo">): EstadoDeEmpleado {
  return empleado.activo ? "ACTIVO" : "BAJA";
}

/** Personal de la empresa: un usuario no ligado a un proveedor, un cliente, un inversionista ni un paciente. */
export function esUsuarioInterno(
  usuario: Pick<Usuario, "proveedorId" | "clienteId" | "inversionistaId" | "pacienteId">,
): boolean {
  return (
    usuario.proveedorId === undefined &&
    usuario.clienteId === undefined &&
    usuario.inversionistaId === undefined &&
    usuario.pacienteId === undefined
  );
}

/** El empleado al que ya está ligado un usuario, sin contar a `empleadoId` (el que se edita). */
export function ligadoA(
  empleados: readonly Empleado[],
  usuarioId: string,
  empleadoId?: string,
): Empleado | undefined {
  return empleados.find((e) => e.usuarioId === usuarioId && e.id !== empleadoId);
}

export interface ResumenDePlantilla {
  activos: number;
  /** Suma de sueldos activos con cargas sociales. */
  costoMensual: number;
  sueldoPromedio: number;
  /** En años, con un decimal. */
  antiguedadPromedio: number;
}

/** Indicadores de la plantilla activa; en cero sin empleados. */
export function resumenDePlantilla(
  empleados: readonly Empleado[],
  cargasSociales: number,
  hoy: FechaISO,
): ResumenDePlantilla {
  const lista = empleadosActivos(empleados);
  if (lista.length === 0) {
    return { activos: 0, costoMensual: 0, sueldoPromedio: 0, antiguedadPromedio: 0 };
  }
  const sueldos = sumar(lista.map((empleado) => empleado.sueldoMensual));
  const anios = lista.reduce(
    (total, empleado) => total + antiguedadEnAnios(empleado.ingreso, hoy),
    0,
  );
  return {
    activos: lista.length,
    costoMensual: costoMensualConCargas(sueldos, cargasSociales),
    sueldoPromedio: redondearCentavos(sueldos / lista.length),
    antiguedadPromedio: Math.round((anios / lista.length) * 10) / 10,
  };
}

export interface GrupoPorNombre<T> {
  /** El nombre normalizado (sin acentos ni mayúsculas). */
  clave: string;
  /** El nombre de su primera aparición. */
  nombre: string;
  filas: T[];
}

/**
 * Agrupa por el nombre normalizado, en orden de primera aparición:
 * «Administración» y «ADMINISTRACION» son un solo grupo (decisión 6).
 */
export function agruparPorNombre<T>(
  filas: readonly T[],
  nombreDe: (fila: T) => string,
): GrupoPorNombre<T>[] {
  const grupos = new Map<string, GrupoPorNombre<T>>();
  for (const fila of filas) {
    const nombre = nombreDe(fila);
    const clave = normalizarBusqueda(nombre);
    const grupo = grupos.get(clave);
    if (grupo) {
      grupo.filas.push(fila);
    } else {
      grupos.set(clave, { clave, nombre: nombre.trim(), filas: [fila] });
    }
  }
  return [...grupos.values()];
}

/** Los grupos por el nombre del campo, en orden alfabético. */
function gruposEnOrden(
  empleados: readonly Empleado[],
  nombreDe: (empleado: Empleado) => string,
): GrupoPorNombre<Empleado>[] {
  return agruparPorNombre(empleados, nombreDe).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );
}

/** Los empleados por departamento, en orden alfabético (para el filtro). */
export function gruposPorDepartamento(
  empleados: readonly Empleado[],
): GrupoPorNombre<Empleado>[] {
  return gruposEnOrden(empleados, (empleado) => empleado.departamento);
}

/** Los departamentos distintos, en orden alfabético (para los selectores). */
export function departamentosDe(empleados: readonly Empleado[]): string[] {
  return gruposPorDepartamento(empleados).map((grupo) => grupo.nombre);
}

/** Las zonas distintas, en orden alfabético (para los selectores). */
export function zonasDe(empleados: readonly Empleado[]): string[] {
  return gruposEnOrden(empleados, (empleado) => empleado.zona).map(
    (grupo) => grupo.nombre,
  );
}
