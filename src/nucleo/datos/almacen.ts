import { CLAVE_MODO, PREFIJO_DATOS } from "../claves";
import { ErrorDeNegocio, type FechaISO } from "../tipos";

/*
 * Almacén de colecciones de la demo. En el navegador vive en `localStorage`
 * bajo claves con prefijo y versión; en el servidor (prerender) y en las
 * pruebas, en memoria.
 */

export interface Almacen {
  leer<T>(coleccion: string): T[] | undefined;
  escribir<T>(coleccion: string, filas: readonly T[]): void;
  borrarTodo(): void;
}

export type ModoDatos = "demo" | "vacio";

/** Colección interna donde se guarda la fecha de siembra. */
const COLECCION_SIEMBRA = "nucleo.siembra";

const MENSAJE_SIN_ESPACIO =
  "No se pudieron guardar los datos: el almacenamiento del navegador está lleno o bloqueado. Restablece los datos demo para liberar espacio.";

/** Almacén que además recuerda el modo de datos. */
interface AlmacenConModo extends Almacen {
  leerModo(): ModoDatos | undefined;
  guardarModo(modo: ModoDatos): void;
}

function tieneModo(almacen: Almacen): almacen is AlmacenConModo {
  return "leerModo" in almacen && "guardarModo" in almacen;
}

export function crearAlmacenMemoria(): Almacen {
  const colecciones = new Map<string, readonly unknown[]>();
  let modo: ModoDatos | undefined;
  const almacen: AlmacenConModo = {
    leer<T>(coleccion: string) {
      return colecciones.get(coleccion) as T[] | undefined;
    },
    escribir<T>(coleccion: string, filas: readonly T[]) {
      colecciones.set(coleccion, [...filas]);
    },
    borrarTodo() {
      colecciones.clear();
    },
    leerModo: () => modo,
    guardarModo(nuevo) {
      modo = nuevo;
    },
  };
  return almacen;
}

/**
 * Almacén sobre un `Storage` del navegador. Guarda cada colección como JSON en
 * `whipple-erp:v1:<colección>` y la conserva ya leída en memoria. Sin `Storage`
 * (servidor) cae al almacén en memoria.
 */
export function crearAlmacenNavegador(storage?: Storage): Almacen {
  const destino =
    storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
  if (!destino) {
    return crearAlmacenMemoria();
  }
  const cache = new Map<string, readonly unknown[]>();
  const almacen: AlmacenConModo = {
    leer<T>(coleccion: string) {
      const guardada = cache.get(coleccion);
      if (guardada) {
        return guardada as T[];
      }
      const crudo = destino.getItem(PREFIJO_DATOS + coleccion);
      if (crudo === null) {
        return undefined;
      }
      try {
        const filas = JSON.parse(crudo) as T[];
        if (!Array.isArray(filas)) {
          return undefined;
        }
        cache.set(coleccion, filas);
        return filas;
      } catch {
        return undefined;
      }
    },
    escribir<T>(coleccion: string, filas: readonly T[]) {
      try {
        destino.setItem(PREFIJO_DATOS + coleccion, JSON.stringify(filas));
      } catch {
        throw new ErrorDeNegocio(MENSAJE_SIN_ESPACIO);
      }
      cache.set(coleccion, [...filas]);
    },
    borrarTodo() {
      const claves: string[] = [];
      for (let i = 0; i < destino.length; i++) {
        const clave = destino.key(i);
        if (clave?.startsWith(PREFIJO_DATOS)) {
          claves.push(clave);
        }
      }
      for (const clave of claves) {
        destino.removeItem(clave);
      }
      cache.clear();
    },
    leerModo() {
      const modo = destino.getItem(CLAVE_MODO);
      return modo === "demo" || modo === "vacio" ? modo : undefined;
    },
    guardarModo(modo) {
      try {
        destino.setItem(CLAVE_MODO, modo);
      } catch {
        throw new ErrorDeNegocio(MENSAJE_SIN_ESPACIO);
      }
    },
  };
  return almacen;
}

let almacenActual: Almacen | undefined;
let modoSinAlmacen: ModoDatos = "demo";

/** Sustituye el almacén activo (pruebas, o un almacén distinto). */
export function configurarAlmacen(almacen: Almacen): void {
  almacenActual = almacen;
  modoSinAlmacen = "demo";
}

/** El almacén activo; la primera vez se crea el del navegador (o memoria en servidor). */
export function almacenActivo(): Almacen {
  if (!almacenActual) {
    almacenActual = crearAlmacenNavegador();
  }
  return almacenActual;
}

/** Modo de datos: "demo" siembra todo; "vacio" solo lo esencial. */
export function modoDatos(): ModoDatos {
  const almacen = almacenActivo();
  if (tieneModo(almacen)) {
    return almacen.leerModo() ?? "demo";
  }
  return modoSinAlmacen;
}

/** Borra todos los datos y fija el modo; la siguiente lectura vuelve a sembrar. */
export function restablecerDatos(modo: ModoDatos): void {
  const almacen = almacenActivo();
  almacen.borrarTodo();
  if (tieneModo(almacen)) {
    almacen.guardarModo(modo);
  } else {
    modoSinAlmacen = modo;
  }
}

/**
 * Fecha de siembra: la primera vez que se siembra algo queda fija, y toda
 * semilla la recibe en lugar del día en curso. Se borra al restablecer.
 */
export function fechaDeSiembra(hoy: FechaISO): FechaISO {
  const almacen = almacenActivo();
  const guardada = almacen.leer<{ fecha: FechaISO }>(COLECCION_SIEMBRA);
  if (guardada && guardada.length > 0) {
    return guardada[0].fecha;
  }
  almacen.escribir(COLECCION_SIEMBRA, [{ fecha: hoy }]);
  return hoy;
}
