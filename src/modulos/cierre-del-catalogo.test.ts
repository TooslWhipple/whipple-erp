import { describe, expect, it } from "vitest";

import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import {
  PAQUETES,
  modulosActivosDe,
  solucionesDePaquete,
  type IdPaquete,
} from "@/nucleo/modulos/paquetes";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import {
  SOLUCIONES,
  solucionesDisponibles,
  type IdSolucion,
} from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import { SOLUCIONES_OLEADA_4, problemasDeDeclaracion } from "./pruebas";
import { APORTES, MODULOS } from "./registro";

/*
 * Cierre del catálogo 88 (sub-plan 21): con la oleada 4 están disponibles las
 * 88 soluciones del catálogo. Fija además que las 12 de la oleada entraron por
 * su módulo (C9.1), sus rutas (C9.3) y lo que trae cada paquete (C9.9).
 */

/** 44 de las oleadas 1 y 2, 32 de la 3 y 12 de la 4. */
const DISPONIBLES_AL_CERRAR = 88;

/** Las soluciones que la oleada 4 hace disponibles (C9.1). */
const NUEVAS_DE_LA_OLEADA = 12;

/** Las que entraron por el manifiesto de un módulo nuevo (C9.1); las demás, por un aporte. */
const POR_MANIFIESTO: readonly IdSolucion[] = [
  "copiloto-operacion",
  "copiloto-abasto",
  "copiloto-comercial",
  "proyeccion-y-reimplante",
  "alimentacion",
];

/** Cada ruta de C9.3 con la solución de su pantalla. */
const RUTAS_OLEADA_4: readonly (readonly [string, IdSolucion])[] = [
  ["/copiloto/operacion", "copiloto-operacion"],
  ["/copiloto/abasto", "copiloto-abasto"],
  ["/copiloto/comercial", "copiloto-comercial"],
  ["/copiloto/fiscal", "gestion-fiscal"],
  ["/copiloto/inteligencia", "centro-de-inteligencia"],
  ["/ganaderia/corrales", "proyeccion-y-reimplante"],
  ["/ganaderia/alimentacion", "alimentacion"],
  ["/ganaderia/simulador", "simulador-de-compra"],
  ["/ganaderia/cierre", "cierre-de-ciclo"],
  ["/portales/inversionista", "portal-de-inversionistas"],
  ["/portales/inversionista/movimientos", "portal-de-inversionistas"],
  ["/portales/inversionista/reportes", "portal-de-inversionistas"],
  ["/portales/salud", "app-de-salud"],
  ["/portales/salud/citas", "app-de-salud"],
  ["/portales/salud/tratamiento", "app-de-salud"],
  ["/administracion/integraciones", "sincronizacion-erp-externo"],
];

/** Los paquetes de Allan: todos menos Completo. */
const PAQUETES_DE_ALLAN: readonly IdPaquete[] = [
  "constructora",
  "distribuidora",
  "plazas",
  "servicios-industriales",
];

/** La columna «Soluciones de la oleada que trae» de C9.9, por paquete. */
const OLEADA_4_POR_PAQUETE: readonly (readonly [IdPaquete, readonly IdSolucion[]])[] = [
  [
    "constructora",
    [
      "copiloto-operacion",
      "copiloto-abasto",
      "copiloto-comercial",
      "gestion-fiscal",
      "centro-de-inteligencia",
      "sincronizacion-erp-externo",
    ],
  ],
  [
    "distribuidora",
    [
      "copiloto-operacion",
      "copiloto-abasto",
      "copiloto-comercial",
      "gestion-fiscal",
      "centro-de-inteligencia",
      "sincronizacion-erp-externo",
    ],
  ],
  [
    "plazas",
    [
      "gestion-fiscal",
      "portal-de-inversionistas",
      "app-de-salud",
      "sincronizacion-erp-externo",
    ],
  ],
  [
    "servicios-industriales",
    [
      "copiloto-operacion",
      "copiloto-abasto",
      "copiloto-comercial",
      "centro-de-inteligencia",
      "sincronizacion-erp-externo",
    ],
  ],
  ["completo", SOLUCIONES_OLEADA_4],
];

function activosDe(paquete: IdPaquete): IdModulo[] {
  return modulosActivosDe(solucionesDePaquete(paquete, MODULOS), MODULOS);
}

describe("cierre del catálogo", () => {
  it(`las ${DISPONIBLES_AL_CERRAR} soluciones del catálogo están disponibles`, () => {
    const disponibles = solucionesDisponibles(MODULOS);
    expect(SOLUCIONES).toHaveLength(DISPONIBLES_AL_CERRAR);
    expect(disponibles).toHaveLength(DISPONIBLES_AL_CERRAR);
    expect(
      SOLUCIONES.map((s) => s.id).filter((id) => !disponibles.includes(id)),
      "en construcción",
    ).toEqual([]);
  });

  it(`las ${NUEVAS_DE_LA_OLEADA} de la oleada 4 son distintas y están todas disponibles`, () => {
    expect(new Set(SOLUCIONES_OLEADA_4).size).toBe(NUEVAS_DE_LA_OLEADA);
    const disponibles = solucionesDisponibles(MODULOS);
    expect(SOLUCIONES_OLEADA_4.filter((id) => !disponibles.includes(id))).toEqual([]);
  });

  it("cada una la declara su módulo, por su manifiesto o por un aporte propio (C9.1)", () => {
    expect(
      problemasDeDeclaracion(SOLUCIONES_OLEADA_4, MODULOS, APORTES, POR_MANIFIESTO),
    ).toEqual([]);
  });

  it(`ninguna etiqueta de pantalla de las ${NUEVAS_DE_LA_OLEADA} nombra un sistema de origen`, () => {
    // El nombre y la descripción de las 88 los vigila `cierre-oleada-2.test.ts`.
    const oleada = new Set(SOLUCIONES_OLEADA_4);
    const nombradas = MODULOS.flatMap((modulo) => modulo.navegacion)
      .filter((item) => item.solucion !== undefined && oleada.has(item.solucion))
      .flatMap((item) =>
        sistemasEn(item.etiqueta).map((sistema) => `${item.ruta}: ${sistema}`),
      );
    expect(nombradas).toEqual([]);
  });

  it("cada ruta de C9.3 resuelve a la pantalla de su solución", () => {
    expect(RUTAS_OLEADA_4).toHaveLength(16);
    for (const [ruta, solucion] of RUTAS_OLEADA_4) {
      const resuelta = resolverRuta(ruta, MODULOS);
      expect(resuelta?.item.ruta, ruta).toBe(ruta);
      expect(resuelta?.item.solucion, ruta).toBe(solucion);
    }
  });

  it("los paquetes de Allan traen Copiloto y ninguno trae Ganadería (C9.9)", () => {
    expect(PAQUETES_DE_ALLAN).toEqual(
      PAQUETES.map((p) => p.id).filter((id) => id !== "completo"),
    );
    for (const paquete of PAQUETES_DE_ALLAN) {
      const activos = activosDe(paquete);
      expect(activos, paquete).toContain("copiloto");
      expect(activos, paquete).not.toContain("ganaderia");
    }
  });

  it("Completo prende los módulos de todo el registro", () => {
    const activos = activosDe("completo");
    expect(activos).toHaveLength(22);
    expect(activos).toEqual(MODULOS.map((m) => m.id));
  });

  it("cada paquete trae las soluciones de la oleada 4 que dice C9.9", () => {
    expect(OLEADA_4_POR_PAQUETE.map(([paquete]) => paquete)).toEqual(
      PAQUETES.map((p) => p.id),
    );
    for (const [paquete, esperadas] of OLEADA_4_POR_PAQUETE) {
      const delPaquete = solucionesDePaquete(paquete, MODULOS);
      expect(
        SOLUCIONES_OLEADA_4.filter((id) => delPaquete.includes(id)),
        paquete,
      ).toEqual(esperadas);
    }
  });
});
