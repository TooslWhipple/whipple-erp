import type { Rol, Sucursal, Usuario } from "@/nucleo/sesion/tipos";

/**
 * Roles cuyo acceso depende de una entidad ligada al usuario: un proveedor
 * (`Usuario.proveedorId`: el contratista y el proveedor), un cliente
 * (`Usuario.clienteId`: el cliente del portal, sub-plan 12b), un inversionista
 * (`Usuario.inversionistaId`, sub-plan 20) o un paciente
 * (`Usuario.pacienteId`, sub-plan 20b). El diálogo de
 * usuarios no liga entidades, así que no se ofrecen al elegir rol; quien ya
 * los tiene los conserva. Los ids son los de `ROLES` en
 * `@/nucleo/sesion/semilla`, que los declara como literales.
 */
export const IDS_ROLES_LIGADOS_A_UNA_ENTIDAD: ReadonlySet<string> = new Set([
  "rol-contratista",
  "rol-proveedor",
  "rol-cliente-portal",
  "rol-inversionista",
  "rol-paciente",
]);

export type EstadoUsuario = "activos" | "inactivos";

/** Resultado de una regla: permitida, o negada con el motivo que se muestra tal cual. */
export type Veredicto = { permitido: true } | { permitido: false; motivo: string };

const PERMITIDO: Veredicto = { permitido: true };

function negado(motivo: string): Veredicto {
  return { permitido: false, motivo };
}

export interface ContextoUsuarios {
  usuarios: readonly Usuario[];
  roles: readonly Rol[];
  /** Usuario de la sesión actual. */
  usuarioSesionId: string | undefined;
}

/** Filtra por rol y por estado; el texto lo filtra la propia tabla. */
export function filtrarUsuarios(
  usuarios: readonly Usuario[],
  filtros: { rolId?: string; estado?: EstadoUsuario },
): Usuario[] {
  return usuarios.filter(
    (usuario) =>
      (filtros.rolId === undefined || usuario.rolId === filtros.rolId) &&
      (filtros.estado === undefined || usuario.activo === (filtros.estado === "activos")),
  );
}

/**
 * Roles que se ofrecen al elegir el rol de un usuario: todos menos los que exigen
 * una entidad ligada, salvo el que el usuario ya tiene.
 */
export function rolesSeleccionables(roles: readonly Rol[], rolActualId?: string): Rol[] {
  return roles.filter(
    (rol) => !IDS_ROLES_LIGADOS_A_UNA_ENTIDAD.has(rol.id) || rol.id === rolActualId,
  );
}

function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** `true` si otro usuario ya tiene el correo (sin distinguir mayúsculas ni espacios). */
export function correoEnUso(
  correo: string,
  usuarios: readonly Pick<Usuario, "id" | "correo">[],
  idPropio?: string,
): boolean {
  const buscado = normalizarCorreo(correo);
  return usuarios.some(
    (usuario) => usuario.id !== idPropio && normalizarCorreo(usuario.correo) === buscado,
  );
}

function esDeSistema(rolId: string, roles: readonly Rol[]): boolean {
  return roles.find((rol) => rol.id === rolId)?.deSistema === true;
}

/** `true` si el usuario es el único activo con un rol de sistema. */
function esUltimoConRolDeSistema(usuario: Usuario, contexto: ContextoUsuarios): boolean {
  if (!usuario.activo || !esDeSistema(usuario.rolId, contexto.roles)) {
    return false;
  }
  return !contexto.usuarios.some(
    (otro) =>
      otro.id !== usuario.id && otro.activo && esDeSistema(otro.rolId, contexto.roles),
  );
}

/** No se desactiva al usuario de la sesión ni al último activo con un rol de sistema. */
export function puedeDesactivarse(
  usuario: Usuario,
  contexto: ContextoUsuarios,
): Veredicto {
  if (usuario.id === contexto.usuarioSesionId) {
    return negado("No puedes desactivar tu propio usuario.");
  }
  if (esUltimoConRolDeSistema(usuario, contexto)) {
    return negado(
      "Debe quedar al menos un usuario activo con un rol de sistema. Activa otro antes de desactivar este.",
    );
  }
  return PERMITIDO;
}

/** No se activa a un usuario cuya sucursal está inactiva (o ya no existe). */
export function puedeActivarse(
  usuario: Usuario,
  sucursales: readonly Sucursal[],
): Veredicto {
  const sucursal = sucursales.find((s) => s.id === usuario.sucursalId);
  if (!sucursal?.activa) {
    return negado(
      "Su sucursal está inactiva. Actívala en Empresas y sucursales o cambia al usuario de sucursal.",
    );
  }
  return PERMITIDO;
}

/**
 * No se cambia el rol del usuario de la sesión ni se quita el rol de sistema
 * al último usuario activo que lo tiene.
 */
export function puedeCambiarRol(
  usuario: Usuario,
  nuevoRolId: string,
  contexto: ContextoUsuarios,
): Veredicto {
  if (nuevoRolId === usuario.rolId) {
    return PERMITIDO;
  }
  if (usuario.id === contexto.usuarioSesionId) {
    return negado("No puedes cambiar tu propio rol.");
  }
  if (
    esUltimoConRolDeSistema(usuario, contexto) &&
    !esDeSistema(nuevoRolId, contexto.roles)
  ) {
    return negado(
      "Es el último usuario activo con un rol de sistema: no se le puede quitar.",
    );
  }
  return PERMITIDO;
}
