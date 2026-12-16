import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

/*
 * Presupuesto de datos de la demo: todas las colecciones sembradas deben caber
 * en el `localStorage` del navegador. Recorre `src` en disco, importa cada
 * archivo que crea repositorios y siembra cada colección en memoria. No hay
 * registro global de repositorios: un sub-plan que agrega una colección entra
 * aquí sin tocar esta prueba.
 */

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
/** La fábrica de repositorios: menciona `crearRepositorio` pero no crea ninguno. */
const FABRICA = join("nucleo", "datos", "repositorio.ts");
const CREA_REPOSITORIO = /\bcrearRepositorio\s*[<(]/;

/** Tope del total serializado: `localStorage` admite unos 5 millones de caracteres. */
const MAXIMO_CARACTERES = 3_500_000;
const MAXIMO_FILAS = 300;
/** Repositorios que había al crear la prueba: si encuentra menos, el recorrido falló. */
const MINIMO_REPOSITORIOS = 39;

interface RepositorioSembrable {
  coleccion: string;
  listarTodas(): Promise<unknown[]>;
}

function esRepositorio(valor: unknown): valor is RepositorioSembrable {
  return (
    typeof valor === "object" &&
    valor !== null &&
    "coleccion" in valor &&
    typeof valor.coleccion === "string" &&
    "listarTodas" in valor &&
    typeof valor.listarTodas === "function"
  );
}

function archivosConRepositorios(): string[] {
  return readdirSync(RAIZ, { recursive: true, encoding: "utf8" })
    .filter((ruta) => ruta.endsWith(".ts") && !ruta.endsWith(".test.ts"))
    .filter((ruta) => ruta !== FABRICA)
    .filter((ruta) => CREA_REPOSITORIO.test(readFileSync(join(RAIZ, ruta), "utf8")))
    .map((ruta) => join(RAIZ, ruta));
}

describe("presupuesto de datos de la demo", () => {
  const tamanos = new Map<string, { filas: number; caracteres: number }>();

  beforeAll(async () => {
    prepararDatosDePrueba();
    const repositorios = new Map<string, RepositorioSembrable>();
    for (const archivo of archivosConRepositorios()) {
      const exportaciones: Record<string, unknown> = await import(
        /* @vite-ignore */ archivo
      );
      for (const valor of Object.values(exportaciones)) {
        if (esRepositorio(valor)) {
          repositorios.set(valor.coleccion, valor);
        }
      }
    }
    for (const [coleccion, repositorio] of repositorios) {
      const filas = await repositorio.listarTodas();
      tamanos.set(coleccion, {
        filas: filas.length,
        caracteres: JSON.stringify(filas).length,
      });
    }
  }, 60_000);

  it(`encuentra al menos ${MINIMO_REPOSITORIOS} repositorios con colección única`, () => {
    expect(tamanos.size).toBeGreaterThanOrEqual(MINIMO_REPOSITORIOS);
  });

  it(`ninguna colección pasa de ${MAXIMO_FILAS} filas`, () => {
    for (const [coleccion, { filas }] of tamanos) {
      expect(filas, coleccion).toBeLessThanOrEqual(MAXIMO_FILAS);
    }
  });

  it("el total serializado cabe en el almacenamiento del navegador", () => {
    const total = [...tamanos.values()].reduce((suma, t) => suma + t.caracteres, 0);
    expect(total).toBeLessThan(MAXIMO_CARACTERES);
  });
});
