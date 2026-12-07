import type { IdModulo, ItemNavegacion, ManifiestoModulo } from "./tipos";

/** Código de permiso: `<modulo>.<recurso>.<accion>`. */
export function codigoDePermiso(
  modulo: IdModulo,
  recurso: string,
  accion: string,
): string {
  return `${modulo}.${recurso}.${accion}`;
}

/** Todos los códigos de permiso del registro, en el orden de los manifiestos. */
export function todosLosPermisos(modulos: readonly ManifiestoModulo[]): string[] {
  return modulos.flatMap((modulo) =>
    modulo.recursos.flatMap((recurso) =>
      recurso.acciones.map((accion) => codigoDePermiso(modulo.id, recurso.id, accion)),
    ),
  );
}

export interface RutaResuelta {
  modulo: ManifiestoModulo;
  item: ItemNavegacion;
}

function rutaCubre(base: string, ruta: string): boolean {
  return ruta === base || ruta.startsWith(`${base}/`);
}

/**
 * La pantalla dueña de una ruta, por el prefijo más largo: `/ventas/cotizaciones/abc`
 * pertenece a Cotizaciones. `undefined` si ningún manifiesto la posee.
 */
export function resolverRuta(
  ruta: string,
  modulos: readonly ManifiestoModulo[],
): RutaResuelta | undefined {
  const limpia = ruta.length > 1 ? ruta.replace(/\/+$/, "") : ruta;
  let mejor: RutaResuelta | undefined;
  for (const modulo of modulos) {
    for (const item of modulo.navegacion) {
      if (
        rutaCubre(item.ruta, limpia) &&
        (!mejor || item.ruta.length > mejor.item.ruta.length)
      ) {
        mejor = { modulo, item };
      }
    }
  }
  return mejor;
}

function coincide(patron: readonly string[], codigo: readonly string[]): boolean {
  if (patron.length === 2 && patron[1] === "*") {
    return patron[0] === "*" || patron[0] === codigo[0];
  }
  return (
    patron.length === codigo.length &&
    patron.every((segmento, i) => segmento === "*" || segmento === codigo[i])
  );
}

/**
 * Expande patrones de permisos contra el registro: `*` vale un segmento y
 * `modulo.*` cubre todos los recursos y acciones del módulo. Devuelve códigos
 * existentes, sin repetir, en el orden del registro.
 */
export function expandirPatrones(
  patrones: readonly string[],
  modulos: readonly ManifiestoModulo[],
): string[] {
  const divididos = patrones.map((patron) => patron.split("."));
  return todosLosPermisos(modulos).filter((codigo) => {
    const segmentos = codigo.split(".");
    return divididos.some((patron) => coincide(patron, segmentos));
  });
}
