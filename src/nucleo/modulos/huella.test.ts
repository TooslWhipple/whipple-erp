import { describe, expect, it } from "vitest";
import { Map as IconoMapa } from "lucide-react";

import { MODULOS_ORIGINALES } from "@/modulos/pruebas";

import {
  CLAVE_CONFIGURACION,
  CLAVE_HUELLA,
  CLAVE_MODO,
  CLAVE_SESION,
  PREFIJO_DATOS,
  VERSION_SEMILLAS,
} from "../claves";
import { StorageEnMemoria } from "../datos/pruebas";
import { asegurarHuella, huellaDeDatos } from "./huella";
import type { ManifiestoModulo } from "./tipos";

/**
 * Manifiesto fijo para la prueba de valores: su huella se calculó con el
 * `fnv1a` original, antes de que la huella usara `semillaDeTexto`. Si la
 * huella cambia de valor, los navegadores pierden sus datos al abrir la demo.
 */
const MANIFIESTO_DE_PRUEBA: ManifiestoModulo = {
  id: "mapas",
  nombre: "Mapas",
  descripcion: "Prueba",
  icono: IconoMapa,
  area: "Campo y logística",
  esencial: false,
  requiere: [],
  soluciones: [],
  navegacion: [],
  recursos: [
    { id: "operativo", etiqueta: "Mapa operativo", acciones: ["ver", "editar"] },
    { id: "plazas", etiqueta: "Plazas", acciones: ["ver"] },
  ],
};

describe("huella de datos", () => {
  it("conserva los valores calculados antes de usar semillaDeTexto", () => {
    expect(huellaDeDatos([], 7)).toBe("7-811c9dc5");
    expect(huellaDeDatos([MANIFIESTO_DE_PRUEBA], 7)).toBe("7-036032b7");
  });

  it("es estable ante el orden de los módulos", () => {
    expect(huellaDeDatos([...MODULOS_ORIGINALES].reverse())).toBe(
      huellaDeDatos(MODULOS_ORIGINALES),
    );
    expect(huellaDeDatos(MODULOS_ORIGINALES)).toBe(
      huellaDeDatos(MODULOS_ORIGINALES, VERSION_SEMILLAS),
    );
  });

  it("cambia con un permiso nuevo", () => {
    const [primero, ...resto] = MODULOS_ORIGINALES;
    const conPermiso = {
      ...primero,
      recursos: [
        ...primero.recursos,
        { id: "nuevo", etiqueta: "Nuevo", acciones: ["ver"] },
      ],
    };
    expect(huellaDeDatos([conPermiso, ...resto])).not.toBe(
      huellaDeDatos(MODULOS_ORIGINALES),
    );
  });

  it("cambia con otra versión de semillas", () => {
    expect(huellaDeDatos(MODULOS_ORIGINALES, VERSION_SEMILLAS + 1)).not.toBe(
      huellaDeDatos(MODULOS_ORIGINALES),
    );
  });
});

describe("asegurarHuella", () => {
  function storageConDatos(): StorageEnMemoria {
    const storage = new StorageEnMemoria();
    storage.setItem(`${PREFIJO_DATOS}finanzas.pagos`, "[]");
    storage.setItem(CLAVE_CONFIGURACION, "{}");
    storage.setItem(CLAVE_SESION, "{}");
    storage.setItem(CLAVE_MODO, "vacio");
    return storage;
  }

  it("con huella distinta borra los datos y conserva configuración, sesión y modo", () => {
    const storage = storageConDatos();
    storage.setItem(CLAVE_HUELLA, "vieja");
    asegurarHuella(storage, "nueva");
    expect(storage.getItem(`${PREFIJO_DATOS}finanzas.pagos`)).toBeNull();
    expect(storage.getItem(CLAVE_CONFIGURACION)).toBe("{}");
    expect(storage.getItem(CLAVE_SESION)).toBe("{}");
    expect(storage.getItem(CLAVE_MODO)).toBe("vacio");
    expect(storage.getItem(CLAVE_HUELLA)).toBe("nueva");
  });

  it("con la misma huella no toca los datos", () => {
    const storage = storageConDatos();
    storage.setItem(CLAVE_HUELLA, "igual");
    asegurarHuella(storage, "igual");
    expect(storage.getItem(`${PREFIJO_DATOS}finanzas.pagos`)).toBe("[]");
  });

  it("sin huella y sin datos solo la guarda", () => {
    const storage = new StorageEnMemoria();
    storage.setItem(CLAVE_CONFIGURACION, "{}");
    asegurarHuella(storage, "nueva");
    expect(storage.getItem(CLAVE_HUELLA)).toBe("nueva");
    expect(storage.getItem(CLAVE_CONFIGURACION)).toBe("{}");
  });

  it("sin huella y con datos los borra", () => {
    const storage = storageConDatos();
    asegurarHuella(storage, "nueva");
    expect(storage.getItem(`${PREFIJO_DATOS}finanzas.pagos`)).toBeNull();
    expect(storage.getItem(CLAVE_HUELLA)).toBe("nueva");
    expect(storage.getItem(CLAVE_CONFIGURACION)).toBe("{}");
  });
});
