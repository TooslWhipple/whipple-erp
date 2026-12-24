import { normalizarBusqueda } from "@/nucleo/formato";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { AREAS, type AreaSolucion, type IdSolucion } from "@/nucleo/modulos/soluciones";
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

export interface GrupoDeArea {
  area: AreaSolucion;
  secciones: readonly SeccionNavegacion[];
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

/** Si la solución de la pantalla está prendida; una pantalla sin solución siempre lo está. */
function solucionPrendida(
  item: ItemNavegacion,
  soluciones: readonly IdSolucion[],
): boolean {
  return item.solucion === undefined || soluciones.includes(item.solucion);
}

/**
 * Una sección por módulo activo, solo con las pantallas cuya solución está
 * prendida y que el rol puede ver; sin secciones vacías.
 */
export function seccionesVisibles(
  modulos: readonly ManifiestoModulo[],
  activos: readonly IdModulo[],
  soluciones: readonly IdSolucion[],
  rol: Pick<Rol, "permisos"> | undefined,
): SeccionNavegacion[] {
  return modulos
    .filter((modulo) => activos.includes(modulo.id))
    .map((modulo) => ({
      modulo,
      items: modulo.navegacion.filter(
        (item) => solucionPrendida(item, soluciones) && puede(rol, item.permiso),
      ),
    }))
    .filter((seccion) => seccion.items.length > 0);
}

/** Orden de los grupos del riel: Dirección primero (Tablero arriba) y Plataforma al final. */
const ORDEN_DE_GRUPOS: readonly AreaSolucion[] = [
  "Dirección y analítica",
  ...AREAS.filter((area) => area !== "Dirección y analítica" && area !== "Plataforma"),
  "Plataforma",
];

/**
 * Agrupa las secciones por el área de su módulo para el riel, sin grupos
 * vacíos. Dentro de cada grupo se conserva el orden del registro.
 */
export function gruposPorArea(secciones: readonly SeccionNavegacion[]): GrupoDeArea[] {
  return ORDEN_DE_GRUPOS.map((area) => ({
    area,
    secciones: secciones.filter((seccion) => seccion.modulo.area === area),
  })).filter((grupo) => grupo.secciones.length > 0);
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
 * la ruta comodín); un módulo apagado o una pantalla cuya solución está
 * apagada no están disponibles; sin el `ver` de la pantalla no hay permiso.
 */
export function decidirAcceso(
  ruta: string,
  sesion: SesionGuardia,
  activos: readonly IdModulo[],
  soluciones: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
): DecisionAcceso {
  if (!sesion.usuario || !sesion.usuario.activo || !sesion.rol) {
    return "ENTRAR";
  }
  const resuelta = resolverRuta(ruta, modulos);
  if (!resuelta) {
    return "PASAR";
  }
  if (
    !activos.includes(resuelta.modulo.id) ||
    !solucionPrendida(resuelta.item, soluciones)
  ) {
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
  soluciones: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
): string | undefined {
  const sesion = { usuario: { activo: true }, rol };
  if (
    decidirAcceso(rol.rutaInicial, sesion, activos, soluciones, modulos) === "PASAR" &&
    resolverRuta(rol.rutaInicial, modulos)
  ) {
    return rol.rutaInicial;
  }
  return seccionesVisibles(modulos, activos, soluciones, rol)[0]?.items[0]?.ruta;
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

/**
 * Las pantallas de una sección por grupo, en el orden del manifiesto. Con un
 * solo grupo no hay encabezado: un usuario externo ve solo las suyas.
 */
export function gruposDeNavegacion(
  items: readonly ItemNavegacion[],
): { titulo: string | undefined; items: ItemNavegacion[] }[] {
  const grupos = new Map<string | undefined, ItemNavegacion[]>();
  for (const item of items) {
    grupos.set(item.grupo, [...(grupos.get(item.grupo) ?? []), item]);
  }
  return [...grupos].map(([titulo, delGrupo]) => ({
    titulo: grupos.size > 1 ? titulo : undefined,
    items: delGrupo,
  }));
}
