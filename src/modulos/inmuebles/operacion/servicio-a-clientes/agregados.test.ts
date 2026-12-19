import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal } from "../../dominio/fixtures";
import { indicadoresDeCasos } from "../dominio/casos";
import type { CasoDeServicio } from "../dominio/tipos";
import {
  SIN_FILTROS,
  filtrarCasos,
  hayFiltros,
  localesOcupadosConLocatario,
  locatariosDePlaza,
  ordenarPorMeta,
} from "./agregados";

const AHORA = "2026-12-16T12:00:00-06:00";
const HOY = "2026-12-16";

function horasAntes(horas: number): string {
  const momento = new Date(Date.parse(AHORA) - horas * 3_600_000);
  return momento.toISOString();
}

function caso(id: string, cambios: Partial<CasoDeServicio> = {}): CasoDeServicio {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: AHORA,
    actualizadoEn: AHORA,
    folio: `CAS-2026-${id}`,
    plazaId: "plz-1",
    clienteId: "cli-0001",
    tipo: "FUGA",
    prioridad: "MEDIA",
    canal: "TELEFONO",
    estatus: "RECIBIDO",
    descripcion: "Caso",
    abiertoEl: horasAntes(1),
    bitacora: [],
    ...cambios,
  };
}

describe("filtros combinados", () => {
  it("aplica plaza, estatus, prioridad y tipo a la vez", () => {
    const casos = [
      caso("1"),
      caso("2", { plazaId: "plz-2" }),
      caso("3", { prioridad: "ALTA" }),
      caso("4", { tipo: "CONSULTA" }),
      caso("5", { estatus: "CERRADO" }),
    ];
    expect(filtrarCasos(casos, SIN_FILTROS)).toHaveLength(5);
    expect(hayFiltros(SIN_FILTROS)).toBe(false);
    const filtros = {
      plazaId: "plz-1",
      estatus: "RECIBIDO" as const,
      prioridad: "MEDIA" as const,
      tipo: "FUGA" as const,
    };
    expect(hayFiltros(filtros)).toBe(true);
    expect(filtrarCasos(casos, filtros).map((c) => c.id)).toEqual(["1"]);
  });
});

describe("orden por meta y antigüedad", () => {
  it("fuera de tiempo, por vencer, en tiempo y al final los respondidos", () => {
    const casos = [
      caso("respondido-viejo", {
        abiertoEl: horasAntes(100),
        primeraRespuestaEl: horasAntes(99),
      }),
      caso("en-tiempo", { abiertoEl: horasAntes(2) }),
      caso("por-vencer", { abiertoEl: horasAntes(20) }),
      caso("fuera-reciente", { abiertoEl: horasAntes(30) }),
      caso("fuera-viejo", { abiertoEl: horasAntes(50) }),
      caso("en-tiempo-viejo", { abiertoEl: horasAntes(5) }),
    ];
    expect(ordenarPorMeta(casos, AHORA).map((c) => c.id)).toEqual([
      "fuera-viejo",
      "fuera-reciente",
      "por-vencer",
      "en-tiempo-viejo",
      "en-tiempo",
      "respondido-viejo",
    ]);
  });
});

describe("indicadores de los últimos 30 días", () => {
  it("cuentan solo los casos abiertos en la ventana para la calificación", () => {
    const indicadores = indicadoresDeCasos(
      [
        caso("1", {
          estatus: "CERRADO",
          calificacion: 5,
          primeraRespuestaEl: horasAntes(0.5),
        }),
        caso("2", {
          estatus: "CERRADO",
          calificacion: 1,
          abiertoEl: horasAntes(24 * 31),
          primeraRespuestaEl: horasAntes(24 * 31 - 1),
        }),
      ],
      AHORA,
    );
    expect(indicadores.calificacionPromedio).toBe(5);
    expect(indicadores.recibidos).toBe(1);
  });
});

describe("locales para el alta de un caso", () => {
  const locales = [
    crearLocal({ id: "loc-1", codigo: "A-02", estatus: "OCUPADO" }),
    crearLocal({ id: "loc-2", codigo: "A-01", estatus: "OCUPADO" }),
    crearLocal({ id: "loc-3", codigo: "A-03", estatus: "DISPONIBLE" }),
    crearLocal({ id: "loc-4", codigo: "B-01", estatus: "OCUPADO", plazaId: "plz-2" }),
  ];
  const contratos = [
    crearContrato({ id: "ctr-1", localId: "loc-1", clienteId: "cli-0001" }),
    crearContrato({ id: "ctr-2", localId: "loc-2", clienteId: "cli-0002" }),
    crearContrato({ id: "ctr-4", localId: "loc-4", clienteId: "cli-0004" }),
  ];

  it("lista solo los ocupados de la plaza con el locatario de su contrato vigente", () => {
    expect(
      localesOcupadosConLocatario(locales, contratos, "plz-1", HOY).map((o) => [
        o.local.id,
        o.clienteId,
      ]),
    ).toEqual([
      ["loc-2", "cli-0002"],
      ["loc-1", "cli-0001"],
    ]);
    expect(locatariosDePlaza(locales, contratos, "plz-1", HOY).sort()).toEqual([
      "cli-0001",
      "cli-0002",
    ]);
  });
});
