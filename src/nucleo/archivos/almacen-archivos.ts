import { ErrorDeNegocio } from "../tipos";

import { contextoDatos } from "../datos/contexto";
import { errorDeArchivo } from "./catalogo";
import type { ArchivoAdjunto } from "./tipos";

/** Dónde viven los archivos subidos: IndexedDB en el navegador, memoria en pruebas y servidor. */
interface AlmacenDeContenidos {
  poner(id: string, contenido: Blob): Promise<void>;
  leer(id: string): Promise<Blob | undefined>;
  quitar(id: string): Promise<void>;
  vaciar(): Promise<void>;
}

const BASE = "whipple-erp";
const ALMACEN = "archivos";

function crearAlmacenEnMemoria(): AlmacenDeContenidos {
  const contenidos = new Map<string, Blob>();
  return {
    async poner(id, contenido) {
      contenidos.set(id, contenido);
    },
    async leer(id) {
      return contenidos.get(id);
    },
    async quitar(id) {
      contenidos.delete(id);
    },
    async vaciar() {
      contenidos.clear();
    },
  };
}

function esperar<T>(peticion: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, rechazar) => {
    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => rechazar(peticion.error);
  });
}

function abrirBase(): Promise<IDBDatabase> {
  return new Promise((resolver, rechazar) => {
    const apertura = indexedDB.open(BASE, 1);
    apertura.onupgradeneeded = () => {
      if (!apertura.result.objectStoreNames.contains(ALMACEN)) {
        apertura.result.createObjectStore(ALMACEN);
      }
    };
    apertura.onsuccess = () => resolver(apertura.result);
    apertura.onerror = () => rechazar(apertura.error);
  });
}

function crearAlmacenIndexedDb(): AlmacenDeContenidos {
  let conexion: Promise<IDBDatabase> | undefined;
  const base = (): Promise<IDBDatabase> => {
    conexion ??= abrirBase();
    return conexion;
  };
  async function almacen(modo: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await base()).transaction(ALMACEN, modo).objectStore(ALMACEN);
  }
  return {
    async poner(id, contenido) {
      await esperar((await almacen("readwrite")).put(contenido, id));
    },
    async leer(id) {
      const valor: unknown = await esperar((await almacen("readonly")).get(id));
      return valor instanceof Blob ? valor : undefined;
    },
    async quitar(id) {
      await esperar((await almacen("readwrite")).delete(id));
    },
    async vaciar() {
      await esperar((await almacen("readwrite")).clear());
    },
  };
}

let almacenActual: AlmacenDeContenidos | undefined;

function almacenDeContenidos(): AlmacenDeContenidos {
  if (!almacenActual) {
    almacenActual =
      typeof indexedDB === "undefined"
        ? crearAlmacenEnMemoria()
        : crearAlmacenIndexedDb();
  }
  return almacenActual;
}

const MENSAJE_NO_DISPONIBLE = "El archivo ya no está disponible.";

/** Valida y guarda un archivo subido; devuelve su referencia. Lanza `ErrorDeNegocio` si no es válido. */
export async function guardarArchivo(archivo: File): Promise<ArchivoAdjunto> {
  const motivo = errorDeArchivo(archivo);
  if (motivo) {
    throw new ErrorDeNegocio(motivo);
  }
  const adjunto: ArchivoAdjunto = {
    id: crypto.randomUUID(),
    nombre: archivo.name,
    tipo: archivo.type,
    tamano: archivo.size,
    origen: "SUBIDO",
    creadoEn: contextoDatos().ahora,
  };
  await almacenDeContenidos().poner(adjunto.id, archivo);
  return adjunto;
}

/**
 * Dirección con la que mostrar el archivo: la `ruta` en los de catálogo y una dirección
 * temporal en los subidos (quien la pide debe liberarla con `URL.revokeObjectURL`).
 */
export async function urlDeArchivo(adjunto: ArchivoAdjunto): Promise<string> {
  if (adjunto.origen === "CATALOGO") {
    if (!adjunto.ruta) {
      throw new ErrorDeNegocio(MENSAJE_NO_DISPONIBLE);
    }
    return adjunto.ruta;
  }
  const contenido = await almacenDeContenidos().leer(adjunto.id);
  if (!contenido) {
    throw new ErrorDeNegocio(MENSAJE_NO_DISPONIBLE);
  }
  return URL.createObjectURL(contenido);
}

/** Quita un archivo subido; si no existe, no hace nada. */
export async function eliminarArchivo(id: string): Promise<void> {
  await almacenDeContenidos().quitar(id);
}

/** Deja el almacén sin archivos: lo esperan «Restablecer datos demo» y «Empezar en blanco» antes de recargar. */
export async function vaciarArchivos(): Promise<void> {
  await almacenDeContenidos().vaciar();
}
