import { describe, expect, it } from "vitest";

import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import {
  SOLUCIONES,
  solucionDe,
  solucionesDisponibles,
  type IdSolucion,
} from "@/nucleo/modulos/soluciones";

import { APORTES, MODULOS } from "./registro";

/*
 * Cierre de la oleada 2 del catálogo 88 (sub-plan 10d): fija cuántas
 * soluciones están construidas y que las 22 de la oleada entraron por el
 * registro. Si el número cambia sin un plan, algo se perdió o se coló.
 */

/** Soluciones disponibles al cerrar la oleada 2: 10 originales, 12 de la oleada 1 y 22 de la 2. */
const DISPONIBLES_AL_CERRAR = 44;

/** Las 22 soluciones de la oleada 2 (decisión 26 del paraguas). */
const OLEADA_2: readonly IdSolucion[] = [
  "pagos-y-conciliacion",
  "discrepancias-de-facturas",
  "cierre-diario-del-asesor",
  "cobranza-multiforma",
  "cobranza-automatica",
  "solicitudes-de-credito",
  "credito-y-estado-de-cuenta",
  "hojas-de-recuperacion",
  "contabilidad-automatica",
  "cliente-360",
  "identidad-unica-de-cliente",
  "agenda-priorizada",
  "avisos-por-whatsapp",
  "mercancia-danada",
  "inventario-visual",
  "control-de-cascos",
  "pedidos-y-backorder",
  "recepcion-de-mercancia",
  "recepcion-con-documentos",
  "planeacion-mrp",
  "scorecard-de-proveedores",
  "portal-de-proveedores",
];

describe("cierre de la oleada 2", () => {
  it(`hay ${DISPONIBLES_AL_CERRAR} soluciones disponibles`, () => {
    expect(solucionesDisponibles(MODULOS)).toHaveLength(DISPONIBLES_AL_CERRAR);
  });

  it("las 22 de la oleada 2 son distintas y están todas disponibles", () => {
    expect(new Set(OLEADA_2).size).toBe(22);
    const disponibles = solucionesDisponibles(MODULOS);
    expect(OLEADA_2.filter((id) => !disponibles.includes(id))).toEqual([]);
  });

  it("cada una la declara su módulo, por un aporte propio o, en portales, por su manifiesto", () => {
    for (const id of OLEADA_2) {
      const { modulo } = solucionDe(id);
      expect(
        MODULOS.find((m) => m.id === modulo)?.soluciones,
        `${id} en ${modulo}`,
      ).toContain(id);
      const aportes = APORTES.filter((a) => a.soluciones?.includes(id));
      expect(
        aportes.every((a) => a.modulo === modulo),
        `${id}: un aporte la declara en otro módulo`,
      ).toBe(true);
      expect(
        aportes.length > 0 || modulo === "portales",
        `${id}: ningún aporte la declara`,
      ).toBe(true);
    }
  });

  it("ninguna solución nombra un sistema de origen en su nombre ni en su descripción", () => {
    const nombradas = SOLUCIONES.flatMap((s) =>
      [...sistemasEn(s.nombre), ...sistemasEn(s.descripcion)].map(
        (sistema) => `${s.id}: ${sistema}`,
      ),
    );
    expect(nombradas).toEqual([]);
  });

  it("la búsqueda de sistemas de origen va por palabra completa y sin mayúsculas", () => {
    expect(sistemasEn("ERP ambiental y app de rutas (SIR)")).toEqual(["SIR"]);
    expect(sistemasEn("Servir y SIRVE")).toEqual([]);
    expect(sistemasEn("el copiloto comercial de unitam")).toEqual([
      "UNITAM",
      "Copiloto Comercial",
    ]);
  });
});
