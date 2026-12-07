import { codigoDePermiso, resolverRuta, todosLosPermisos } from "@/nucleo/modulos/rutas";
import type { IdModulo, ManifiestoModulo } from "@/nucleo/modulos/tipos";
import { normalizarPermisos } from "@/nucleo/sesion/permisos";
import type { Rol, Usuario } from "@/nucleo/sesion/tipos";
import { MODULOS } from "@/modulos/registro";

import type { Veredicto } from "../usuarios/agregados";

export interface CeldaMatriz {
  accion: string;
  codigo: string;
  marcada: boolean;
}

export interface RecursoMatriz {
  id: string;
  etiqueta: string;
  /** Una celda por acción del recurso; las acciones que no tiene no aparecen. */
  celdas: CeldaMatriz[];
}

export interface ModuloMatriz {
  id: IdModulo;
  nombre: string;
  /** Acciones de las columnas: la unión de las de sus recursos, en orden de aparición. */
  acciones: string[];
  recursos: RecursoMatriz[];
  marcados: number;
  total: number;
}

/** Matriz de permisos de los módulos activos, con lo que el rol tiene marcado. */
export function construirMatriz(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
  permisos: readonly string[],
): ModuloMatriz[] {
  const marcados = new Set(permisos);
  return modulos
    .filter((modulo) => activos.includes(modulo.id))
    .map((modulo) => {
      const acciones: string[] = [];
      const recursos = modulo.recursos.map((recurso) => {
        for (const accion of recurso.acciones) {
          if (!acciones.includes(accion)) {
            acciones.push(accion);
          }
        }
        return {
          id: recurso.id,
          etiqueta: recurso.etiqueta,
          celdas: recurso.acciones.map((accion) => {
            const codigo = codigoDePermiso(modulo.id, recurso.id, accion);
            return { accion, codigo, marcada: marcados.has(codigo) };
          }),
        };
      });
      const celdas = recursos.flatMap((recurso) => recurso.celdas);
      return {
        id: modulo.id,
        nombre: modulo.nombre,
        acciones,
        recursos,
        marcados: celdas.filter((celda) => celda.marcada).length,
        total: celdas.length,
      };
    });
}

function sinCodigos(permisos: readonly string[], quitar: ReadonlySet<string>): string[] {
  return permisos.filter((codigo) => !quitar.has(codigo));
}

function codigosDeRecurso(modulo: ManifiestoModulo, recursoId: string): string[] {
  const recurso = modulo.recursos.find((r) => r.id === recursoId);
  return (recurso?.acciones ?? []).map((accion) =>
    codigoDePermiso(modulo.id, recursoId, accion),
  );
}

/**
 * Marca o desmarca un permiso. Marcar una acción marca el `ver` de su recurso;
 * desmarcar `ver` desmarca todas las acciones de ese recurso. No toca otros códigos.
 */
export function alternarPermiso(
  permisos: readonly string[],
  codigo: string,
  marcado: boolean,
): string[] {
  if (marcado) {
    return normalizarPermisos([...permisos, codigo]);
  }
  const segmentos = codigo.split(".");
  if (segmentos.length === 3 && segmentos[2] === "ver") {
    const prefijo = `${segmentos[0]}.${segmentos[1]}.`;
    return permisos.filter((existente) => !existente.startsWith(prefijo));
  }
  return permisos.filter((existente) => existente !== codigo);
}

/** Marca o desmarca todas las acciones de un recurso, sin tocar el resto de permisos. */
export function alternarRecurso(
  permisos: readonly string[],
  modulo: ManifiestoModulo,
  recursoId: string,
  marcado: boolean,
): string[] {
  const codigos = codigosDeRecurso(modulo, recursoId);
  return marcado
    ? normalizarPermisos([...permisos, ...codigos])
    : sinCodigos(permisos, new Set(codigos));
}

/** Marca o desmarca todos los permisos de un módulo, sin tocar los de otros. */
export function alternarPermisosDeModulo(
  permisos: readonly string[],
  modulo: ManifiestoModulo,
  marcado: boolean,
): string[] {
  const codigos = todosLosPermisos([modulo]);
  return marcado
    ? normalizarPermisos([...permisos, ...codigos])
    : sinCodigos(permisos, new Set(codigos));
}

export interface RutaInicial {
  ruta: string;
  etiqueta: string;
  modulo: string;
}

/** Pantallas que se pueden elegir como inicio: con `ver` y de un módulo activo. */
export function rutasIniciales(
  permisos: readonly string[],
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
): RutaInicial[] {
  const marcados = new Set(permisos);
  return modulos
    .filter((modulo) => activos.includes(modulo.id))
    .flatMap((modulo) =>
      modulo.navegacion
        .filter((item) => marcados.has(item.permiso))
        .map((item) => ({
          ruta: item.ruta,
          etiqueta: item.etiqueta,
          modulo: modulo.nombre,
        })),
    );
}

/**
 * `true` solo si la ruta inicial (no vacía) ya no tiene su permiso `ver`. Una
 * ruta de un módulo apagado no cuenta: sus permisos se conservan.
 */
export function inicioPerdido(
  rutaInicial: string,
  permisos: readonly string[],
  modulos: readonly ManifiestoModulo[] = MODULOS,
): boolean {
  if (rutaInicial === "") {
    return false;
  }
  const pantalla = resolverRuta(rutaInicial, modulos);
  return pantalla !== undefined && !permisos.includes(pantalla.item.permiso);
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().toLowerCase();
}

/** `true` si otro rol ya tiene el nombre (sin distinguir mayúsculas ni espacios). */
export function nombreEnUso(
  nombre: string,
  roles: readonly Pick<Rol, "id" | "nombre">[],
  idPropio?: string,
): boolean {
  const buscado = normalizarNombre(nombre);
  return roles.some(
    (rol) => rol.id !== idPropio && normalizarNombre(rol.nombre) === buscado,
  );
}

/** "Copia de <nombre>", con sufijo numérico si ya existe. */
export function nombreDeCopia(
  nombre: string,
  roles: readonly Pick<Rol, "id" | "nombre">[],
): string {
  const base = `Copia de ${nombre}`;
  if (!nombreEnUso(base, roles)) {
    return base;
  }
  let numero = 2;
  while (nombreEnUso(`${base} ${numero}`, roles)) {
    numero += 1;
  }
  return `${base} ${numero}`;
}

/** Un rol de sistema o con usuarios (activos o inactivos) no se elimina. */
export function puedeEliminarse(
  rol: Pick<Rol, "id" | "deSistema">,
  usuarios: readonly Pick<Usuario, "rolId">[],
): Veredicto {
  if (rol.deSistema) {
    return { permitido: false, motivo: "Un rol de sistema no se puede eliminar." };
  }
  const asignados = usuarios.filter((usuario) => usuario.rolId === rol.id).length;
  if (asignados > 0) {
    return {
      permitido: false,
      motivo:
        asignados === 1
          ? "No se puede eliminar: tiene 1 usuario asignado, activo o inactivo."
          : `No se puede eliminar: tiene ${asignados} usuarios asignados, activos o inactivos.`,
    };
  }
  return { permitido: true };
}
