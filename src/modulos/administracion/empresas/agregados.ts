import { normalizarRfc } from "@/nucleo/rfc";
import type { Empresa, Sucursal, Usuario } from "@/nucleo/sesion/tipos";

/** Resultado de una regla que puede negarse por varios motivos a la vez. */
export type VeredictoEmpresas =
  { permitido: true } | { permitido: false; motivos: string[] };

const PERMITIDO: VeredictoEmpresas = { permitido: true };

function resolver(motivos: string[]): VeredictoEmpresas {
  return motivos.length === 0 ? PERMITIDO : { permitido: false, motivos };
}

/** Los motivos de un veredicto negado, en una sola frase para mostrar al usuario. */
export function mensajeDeMotivos(motivos: readonly string[]): string {
  return motivos.join(" ");
}

/**
 * Una sucursal no se desactiva si es la activa de la sesión o si tiene
 * usuarios activos; si aplican las dos reglas, se dan las dos.
 */
export function puedeDesactivarseSucursal(
  sucursal: Pick<Sucursal, "id">,
  contexto: {
    usuarios: readonly Pick<Usuario, "sucursalId" | "activo">[];
    sucursalActivaId: string | null;
  },
): VeredictoEmpresas {
  const motivos: string[] = [];
  if (sucursal.id === contexto.sucursalActivaId) {
    motivos.push("Es la sucursal en la que estás trabajando ahora.");
  }
  const activos = contexto.usuarios.filter(
    (usuario) => usuario.sucursalId === sucursal.id && usuario.activo,
  ).length;
  if (activos > 0) {
    motivos.push(
      activos === 1
        ? "Tiene 1 usuario activo: muévelo de sucursal o desactívalo primero."
        : `Tiene ${activos} usuarios activos: muévelos de sucursal o desactívalos primero.`,
    );
  }
  return resolver(motivos);
}

/** Una empresa se desactiva solo si no tiene sucursales activas. */
export function puedeDesactivarseEmpresa(
  empresa: Pick<Empresa, "id">,
  sucursales: readonly Pick<Sucursal, "empresaId" | "activa">[],
): VeredictoEmpresas {
  const activas = sucursales.filter(
    (sucursal) => sucursal.empresaId === empresa.id && sucursal.activa,
  ).length;
  if (activas === 0) {
    return PERMITIDO;
  }
  return resolver([
    activas === 1
      ? "Tiene 1 sucursal activa: desactívala primero."
      : `Tiene ${activas} sucursales activas: desactívalas primero.`,
  ]);
}

/** No se activa una sucursal cuya empresa está inactiva (o ya no existe). */
export function puedeActivarseSucursal(
  sucursal: Pick<Sucursal, "empresaId">,
  empresas: readonly Pick<Empresa, "id" | "activa">[],
): VeredictoEmpresas {
  const empresa = empresas.find((e) => e.id === sucursal.empresaId);
  return empresa?.activa
    ? PERMITIDO
    : resolver(["Su empresa está inactiva: actívala primero."]);
}

/** `true` si otra sucursal ya tiene el código (sin distinguir mayúsculas ni espacios). */
export function codigoEnUso(
  codigo: string,
  sucursales: readonly Pick<Sucursal, "id" | "codigo">[],
  idPropio?: string,
): boolean {
  const buscado = codigo.trim().toLowerCase();
  return sucursales.some(
    (sucursal) =>
      sucursal.id !== idPropio && sucursal.codigo.trim().toLowerCase() === buscado,
  );
}

/** `true` si otra empresa ya tiene el RFC (comparado con `normalizarRfc`). */
export function rfcEnUso(
  rfc: string,
  empresas: readonly Pick<Empresa, "id" | "rfc">[],
  idPropio?: string,
): boolean {
  const buscado = normalizarRfc(rfc);
  return empresas.some(
    (empresa) => empresa.id !== idPropio && normalizarRfc(empresa.rfc) === buscado,
  );
}
