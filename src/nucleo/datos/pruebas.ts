import { configurarAlmacen, crearAlmacenMemoria } from "./almacen";
import { configurarContextoDatos, type ContextoDatos } from "./contexto";

/** Contexto fijo de las pruebas: un usuario, la matriz y un día conocido. */
const CONTEXTO_DE_PRUEBA: ContextoDatos = {
  usuarioId: "usr-001",
  sucursalActivaId: "suc-001",
  hoy: "2026-12-07",
  ahora: "2026-12-07T10:00:00-06:00",
};

/** Solo para pruebas: almacén en memoria nuevo y contexto fijo (con lo que se sobrescriba). */
export function prepararDatosDePrueba(opciones?: Partial<ContextoDatos>): void {
  configurarAlmacen(crearAlmacenMemoria());
  const contexto: ContextoDatos = { ...CONTEXTO_DE_PRUEBA, ...opciones };
  configurarContextoDatos(() => contexto);
}

/** Solo para pruebas: `Storage` en memoria; con `lleno` rechaza escribir, como un `localStorage` sin espacio. */
export class StorageEnMemoria implements Storage {
  private datos = new Map<string, string>();
  lleno = false;

  get length() {
    return this.datos.size;
  }
  clear() {
    this.datos.clear();
  }
  getItem(clave: string) {
    return this.datos.get(clave) ?? null;
  }
  key(indice: number) {
    return [...this.datos.keys()][indice] ?? null;
  }
  removeItem(clave: string) {
    this.datos.delete(clave);
  }
  setItem(clave: string, valor: string) {
    if (this.lleno) {
      throw new Error("QuotaExceededError");
    }
    this.datos.set(clave, valor);
  }
}
