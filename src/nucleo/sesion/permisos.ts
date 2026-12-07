import type { Rol, Usuario } from "./tipos";

/** `true` si el rol tiene el código de permiso. Sin rol, nada. */
export function puede(rol: Pick<Rol, "permisos"> | undefined, codigo: string): boolean {
  return rol?.permisos.includes(codigo) ?? false;
}

/** Agrega a cada acción el `ver` de su recurso; sin repetir y conservando el orden. */
export function normalizarPermisos(codigos: readonly string[]): string[] {
  const resultado: string[] = [];
  const vistos = new Set<string>();
  const agregar = (codigo: string) => {
    if (!vistos.has(codigo)) {
      vistos.add(codigo);
      resultado.push(codigo);
    }
  };
  for (const codigo of codigos) {
    const segmentos = codigo.split(".");
    if (segmentos.length === 3) {
      agregar(`${segmentos[0]}.${segmentos[1]}.ver`);
    }
    agregar(codigo);
  }
  return resultado;
}

/**
 * Sucursal activa de la sesión. Un rol de alcance `SUCURSAL` opera siempre en
 * la de su usuario; un rol `GLOBAL` en la elegida (`null` es "Todas").
 */
export function sucursalActivaDe(
  rol: Pick<Rol, "alcance"> | undefined,
  usuario: Pick<Usuario, "sucursalId"> | undefined,
  elegida: string | null,
): string | null {
  if (!rol || !usuario) {
    return null;
  }
  return rol.alcance === "SUCURSAL" ? usuario.sucursalId : elegida;
}

/** La sucursal elegida tras pedir un cambio: solo un rol `GLOBAL` puede cambiarla. */
export function sucursalAlCambiar(
  rol: Pick<Rol, "alcance"> | undefined,
  actual: string | null,
  nueva: string | null,
): string | null {
  return rol?.alcance === "GLOBAL" ? nueva : actual;
}
