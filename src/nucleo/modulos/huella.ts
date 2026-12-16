import { CLAVE_HUELLA, PREFIJO_DATOS, VERSION_SEMILLAS } from "../claves";
import { crearAlmacenNavegador } from "../datos/almacen";
import { semillaDeTexto } from "../prng";
import { todosLosPermisos } from "./rutas";
import type { ManifiestoModulo } from "./tipos";

/**
 * Huella de los datos de la demo: cambia cuando se agrega un permiso (un
 * módulo, una pantalla o un recurso nuevo) o cuando sube la versión de las
 * semillas. No depende del orden de los módulos.
 */
export function huellaDeDatos(
  modulos: readonly ManifiestoModulo[],
  version: number = VERSION_SEMILLAS,
): string {
  const permisos = [...todosLosPermisos(modulos)].sort();
  return `${version}-${semillaDeTexto(permisos.join(",")).toString(16).padStart(8, "0")}`;
}

function hayDatos(storage: Storage): boolean {
  for (let i = 0; i < storage.length; i++) {
    if (storage.key(i)?.startsWith(PREFIJO_DATOS)) {
      return true;
    }
  }
  return false;
}

/**
 * Compara la huella guardada con la actual. Si difiere, o si hay datos
 * guardados sin huella (anteriores a ella), borra los datos de la demo; la
 * configuración, la sesión y el modo de datos se conservan. Después guarda la
 * huella actual. Debe correr antes de que cualquier pantalla lea datos.
 */
export function asegurarHuella(storage: Storage, huella: string): void {
  const guardada = storage.getItem(CLAVE_HUELLA);
  if (guardada === huella) {
    return;
  }
  if (guardada !== null || hayDatos(storage)) {
    crearAlmacenNavegador(storage).borrarTodo();
  }
  storage.setItem(CLAVE_HUELLA, huella);
}
