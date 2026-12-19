import { describe, expect, it } from "vitest";

import type { ReglaApagada } from "@/nucleo/alertas";
import type { Alerta } from "@/nucleo/alertas/tipos";

import {
  agruparPorRegla,
  filtrarAlertas,
  indicadoresPorSeveridad,
  modulosConAlertas,
  reglasApagadasDe,
} from "./agregados";

function alerta(parcial: Partial<Alerta>): Alerta {
  return {
    id: "a",
    regla: "finanzas.regla",
    etiquetaRegla: "Regla de finanzas",
    modulo: "finanzas",
    severidad: "ATENCION",
    titulo: "Aviso",
    detalle: "",
    fecha: "2026-12-01",
    ruta: "/finanzas/cuentas-por-cobrar",
    permiso: "finanzas.cuentas-por-cobrar.ver",
    ...parcial,
  };
}

const ALERTAS = [
  alerta({ id: "f1", severidad: "URGENTE" }),
  alerta({ id: "f2", severidad: "ATENCION" }),
  alerta({
    id: "o1",
    regla: "obra.alerta-de-obra",
    etiquetaRegla: "Alertas de obra",
    modulo: "obra",
    severidad: "ATENCION",
  }),
  alerta({
    id: "i1",
    regla: "bandeja.fuente-con-error",
    etiquetaRegla: "Fuente con error",
    modulo: "bandeja",
    severidad: "INFO",
  }),
];

describe("alertas por regla", () => {
  it("salen agrupadas por regla con su conteo, la más grave primero", () => {
    const grupos = agruparPorRegla(ALERTAS);
    expect(grupos.map((g) => [g.regla, g.casos.length, g.severidad])).toEqual([
      ["finanzas.regla", 2, "URGENTE"],
      ["obra.alerta-de-obra", 1, "ATENCION"],
      ["bandeja.fuente-con-error", 1, "INFO"],
    ]);
  });

  it("el filtro por módulo y por severidad las reduce", () => {
    expect(filtrarAlertas(ALERTAS, { modulo: "obra" }).map((a) => a.id)).toEqual(["o1"]);
    expect(filtrarAlertas(ALERTAS, { severidad: "ATENCION" }).map((a) => a.id)).toEqual([
      "f2",
      "o1",
    ]);
    expect(agruparPorRegla(filtrarAlertas(ALERTAS, { modulo: "finanzas" }))).toHaveLength(
      1,
    );
  });

  it("los indicadores cuentan por severidad", () => {
    expect(indicadoresPorSeveridad(ALERTAS)).toEqual({
      URGENTE: 1,
      ATENCION: 2,
      INFO: 1,
    });
    expect(modulosConAlertas(ALERTAS)).toEqual(["finanzas", "obra", "bandeja"]);
  });
});

describe("reglas apagadas", () => {
  const fila = (
    regla: string,
    etiquetaRegla: string,
    modulo: ReglaApagada["modulo"],
  ) => ({
    id: regla,
    creadoEn: "",
    actualizadoEn: "",
    regla,
    etiquetaRegla,
    modulo,
  });
  const apagadas = [
    fila("ventas.cotizacion-por-vencer", "Cotizaciones por vencer", "ventas"),
    fila("finanzas.regla", "Regla de finanzas", "finanzas"),
  ];

  it("salen de sus filas aunque no tengan casos y se ordenan por etiqueta", () => {
    expect(reglasApagadasDe(apagadas, undefined).map((r) => r.regla)).toEqual([
      "ventas.cotizacion-por-vencer",
      "finanzas.regla",
    ]);
  });

  it("con filtro de módulo solo salen las de ese módulo", () => {
    expect(reglasApagadasDe(apagadas, "finanzas").map((r) => r.regla)).toEqual([
      "finanzas.regla",
    ]);
  });
});
