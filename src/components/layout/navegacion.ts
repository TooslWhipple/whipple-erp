import { normalizarBusqueda } from "@/nucleo/formato";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import type { IdModulo, ItemNavegacion, ManifiestoModulo } from "@/nucleo/modulos/tipos";
import { puede } from "@/nucleo/sesion/permisos";
import type { Rol, Usuario } from "@/nucleo/sesion/tipos";

/*
 * Lógica pura del cascarón: qué ve cada rol, a qué módulo pertenece una ruta,
 * sus migas, la búsqueda de pantallas y la decisión de la guardia.
 */

export interface SeccionNavegacion {
  modulo: ManifiestoModulo;
  items: readonly ItemNavegacion[];
}

export interface Miga {
  etiqueta: string;
  ruta?: string;
}

export interface PantallaEncontrada {
  modulo: ManifiestoModulo;
  item: ItemNavegacion;
}

export type DecisionAcceso = "ENTRAR" | "PASAR" | "NO_DISPONIBLE" | "SIN_PERMISO";

export interface SesionGuardia {
  usuario: Pick<Usuario, "activo"> | undefined;
  rol: Pick<Rol, "permisos"> | undefined;
}

/** Una sección por módulo activo, solo con las pantallas que el rol puede ver; sin secciones vacías. */
export function seccionesVisibles(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
  rol: Pick<Rol, "permisos"> | undefined,
): SeccionNavegacion[] {
  return modulos
    .filter((modulo) => activos.includes(modulo.id))
    .map((modulo) => ({
      modulo,
      items: modulo.navegacion.filter((item) => puede(rol, item.permiso)),
    }))
    .filter((seccion) => seccion.items.length > 0);
}

/** El módulo dueño de la ruta, o `undefined`. */
export function moduloDeRuta(
  ruta: string,
  modulos: readonly ManifiestoModulo[],
): ManifiestoModulo | undefined {
  return resolverRuta(ruta, modulos)?.modulo;
}

/** Migas: módulo / pantalla / detalle. Si el módulo y la pantalla se llaman igual, va una sola. */
export function migasDe(ruta: string, modulos: readonly ManifiestoModulo[]): Miga[] {
  const resuelta = resolverRuta(ruta, modulos);
  if (!resuelta) {
    return [];
  }
  const { modulo, item } = resuelta;
  const esDetalle = ruta.replace(/\/+$/, "") !== item.ruta;
  const migas: Miga[] = [];
  if (modulo.nombre !== item.etiqueta) {
    migas.push({ etiqueta: modulo.nombre });
  }
  migas.push(
    esDetalle
      ? { etiqueta: item.etiqueta, ruta: item.ruta }
      : { etiqueta: item.etiqueta },
  );
  if (esDetalle) {
    migas.push({ etiqueta: "Detalle" });
  }
  return migas;
}

/** Pantallas cuyo nombre o módulo contienen la consulta, sin distinguir acentos ni mayúsculas. */
export function buscarPantallas(
  consulta: string,
  secciones: readonly SeccionNavegacion[],
): PantallaEncontrada[] {
  const buscada = normalizarBusqueda(consulta);
  return secciones.flatMap((seccion) =>
    seccion.items
      .filter(
        (item) =>
          buscada === "" ||
          normalizarBusqueda(item.etiqueta).includes(buscada) ||
          normalizarBusqueda(seccion.modulo.nombre).includes(buscada),
      )
      .map((item) => ({ modulo: seccion.modulo, item })),
  );
}

/**
 * Decisión de la guardia para una ruta del ERP. Sin usuario, o con uno
 * inactivo, hay que entrar; una ruta que ningún manifiesto posee pasa (la pinta
 * la ruta comodín); un módulo apagado no está disponible; sin el `ver` de la
 * pantalla no hay permiso.
 */
export function decidirAcceso(
  ruta: string,
  sesion: SesionGuardia,
  activos: readonly IdModulo[],
  modulos: readonly ManifiestoModulo[],
): DecisionAcceso {
  if (!sesion.usuario || !sesion.usuario.activo || !sesion.rol) {
    return "ENTRAR";
  }
  const resuelta = resolverRuta(ruta, modulos);
  if (!resuelta) {
    return "PASAR";
  }
  if (!activos.includes(resuelta.modulo.id)) {
    return "NO_DISPONIBLE";
  }
  return puede(sesion.rol, resuelta.item.permiso) ? "PASAR" : "SIN_PERMISO";
}

/**
 * A dónde entra un rol: su `rutaInicial` si está disponible para él; si no, la
 * primera pantalla que puede ver. `undefined` si no tiene ninguna.
 */
export function rutaDeEntrada(
  rol: Pick<Rol, "permisos" | "rutaInicial">,
  activos: readonly IdModulo[],
  modulos: readonly ManifiestoModulo[],
): string | undefined {
  const sesion = { usuario: { activo: true }, rol };
  if (
    decidirAcceso(rol.rutaInicial, sesion, activos, modulos) === "PASAR" &&
    resolverRuta(rol.rutaInicial, modulos)
  ) {
    return rol.rutaInicial;
  }
  return seccionesVisibles(modulos, activos, rol)[0]?.items[0]?.ruta;
}

/** Iniciales para el avatar: "Alejandro Garza Treviño" -> "AG". */
export function iniciales(nombre: string): string {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? "")
    .join("");
}
