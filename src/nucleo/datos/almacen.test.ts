import { beforeEach, describe, expect, it } from "vitest";

import { CLAVE_CONFIGURACION, CLAVE_MODO, CLAVE_SESION, PREFIJO_DATOS } from "../claves";
import { ErrorDeNegocio } from "../tipos";
import {
  configurarAlmacen,
  crearAlmacenMemoria,
  crearAlmacenNavegador,
  fechaDeSiembra,
  modoDatos,
  restablecerDatos,
} from "./almacen";

/** `Storage` en memoria; con `lleno` rechaza escribir, como un `localStorage` sin espacio. */
class StorageEnMemoria implements Storage {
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

describe("almacén del navegador", () => {
  let storage: StorageEnMemoria;

  beforeEach(() => {
    storage = new StorageEnMemoria();
    configurarAlmacen(crearAlmacenNavegador(storage));
  });

  it("guarda con prefijo y versión", () => {
    const almacen = crearAlmacenNavegador(storage);
    almacen.escribir("finanzas.pagos", [{ id: "pag-0001" }]);
    expect(storage.getItem(`${PREFIJO_DATOS}finanzas.pagos`)).toBe('[{"id":"pag-0001"}]');
    expect(crearAlmacenNavegador(storage).leer("finanzas.pagos")).toEqual([
      { id: "pag-0001" },
    ]);
  });

  it("borrarTodo deja intactas configuración, sesión y modo", () => {
    storage.setItem(CLAVE_CONFIGURACION, "{}");
    storage.setItem(CLAVE_SESION, "{}");
    storage.setItem(CLAVE_MODO, "vacio");
    storage.setItem("otra-app", "x");
    const almacen = crearAlmacenNavegador(storage);
    almacen.escribir("a", [1]);
    almacen.escribir("b", [2]);
    almacen.borrarTodo();
    expect(storage.getItem(`${PREFIJO_DATOS}a`)).toBeNull();
    expect(storage.getItem(`${PREFIJO_DATOS}b`)).toBeNull();
    expect(almacen.leer("a")).toBeUndefined();
    expect(storage.getItem(CLAVE_CONFIGURACION)).toBe("{}");
    expect(storage.getItem(CLAVE_SESION)).toBe("{}");
    expect(storage.getItem(CLAVE_MODO)).toBe("vacio");
    expect(storage.getItem("otra-app")).toBe("x");
  });

  it("un fallo de escritura se convierte en ErrorDeNegocio con mensaje claro", () => {
    storage.lleno = true;
    const almacen = crearAlmacenNavegador(storage);
    expect(() => almacen.escribir("a", [1])).toThrow(ErrorDeNegocio);
    expect(() => almacen.escribir("a", [1])).toThrow(/almacenamiento del navegador/);
  });

  it("restablecerDatos borra los datos y guarda el modo después", () => {
    storage.setItem(`${PREFIJO_DATOS}a`, "[1]");
    restablecerDatos("vacio");
    expect(storage.getItem(`${PREFIJO_DATOS}a`)).toBeNull();
    expect(storage.getItem(CLAVE_MODO)).toBe("vacio");
    expect(modoDatos()).toBe("vacio");
    restablecerDatos("demo");
    expect(modoDatos()).toBe("demo");
  });

  it("la fecha de siembra queda fija hasta restablecer", () => {
    expect(fechaDeSiembra("2026-12-01")).toBe("2026-12-01");
    expect(fechaDeSiembra("2026-12-09")).toBe("2026-12-01");
    restablecerDatos("demo");
    expect(fechaDeSiembra("2026-12-09")).toBe("2026-12-09");
  });
});

describe("almacén en memoria", () => {
  it("lee lo que escribe y arranca en modo demo", () => {
    configurarAlmacen(crearAlmacenMemoria());
    expect(modoDatos()).toBe("demo");
    const almacen = crearAlmacenMemoria();
    expect(almacen.leer("x")).toBeUndefined();
    almacen.escribir("x", [1, 2]);
    expect(almacen.leer("x")).toEqual([1, 2]);
  });

  it("sin window, el almacén del navegador cae a memoria", () => {
    const almacen = crearAlmacenNavegador();
    almacen.escribir("x", [1]);
    expect(almacen.leer("x")).toEqual([1]);
  });
});
