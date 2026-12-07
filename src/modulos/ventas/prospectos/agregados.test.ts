import { describe, expect, it } from "vitest";

import type { Prospecto } from "../dominio/tipos";
import { CUALQUIER_VENDEDOR } from "../dominio/visibilidad";
import {
  CUALQUIER_ORIGEN,
  FILTRO_INICIAL,
  columnasTablero,
  filtrarProspectos,
  kpisProspectos,
} from "./agregados";

const HOY = "2026-12-07";

function prospecto(cambios: Partial<Prospecto> = {}): Prospecto {
  return {
    id: "pros-0001",
    sucursalId: "suc-001",
    empresa: "Aceros del Norte",
    contacto: "Laura Díaz",
    origen: "REFERIDO",
    etapa: "CONTACTADO",
    valorEstimado: 100_000,
    vendedorId: "usr-010",
    actividad: [],
    creadoEn: "2026-10-01T10:00:00",
    actualizadoEn: "2026-10-01T10:00:00",
    ...cambios,
  };
}

const PROSPECTOS = [
  prospecto({ id: "p1" }),
  prospecto({ id: "p2", vendedorId: "usr-011", origen: "SITIO_WEB" }),
  prospecto({
    id: "p3",
    etapa: "GANADO",
    valorEstimado: 50_000,
    fechaCierre: "2026-12-02",
  }),
  prospecto({ id: "p4", etapa: "GANADO", fechaCierre: "2026-11-20" }),
  prospecto({ id: "p5", etapa: "PERDIDO", valorEstimado: 70_000 }),
];

describe("filtrarProspectos", () => {
  it("un vendedor sin ver-equipo solo recibe sus prospectos, aunque filtre por otro", () => {
    const filas = filtrarProspectos(
      PROSPECTOS,
      { usuarioId: "usr-010", verEquipo: false },
      { vendedorId: "usr-011", origen: CUALQUIER_ORIGEN },
    );
    expect(filas.map((p) => p.id)).toEqual(["p1", "p3", "p4", "p5"]);
  });

  it("con ver-equipo ve a todos y puede filtrar por vendedor y origen", () => {
    const alcance = { usuarioId: "usr-009", verEquipo: true };
    expect(filtrarProspectos(PROSPECTOS, alcance, FILTRO_INICIAL)).toHaveLength(5);
    expect(
      filtrarProspectos(PROSPECTOS, alcance, {
        vendedorId: "usr-011",
        origen: CUALQUIER_ORIGEN,
      }),
    ).toHaveLength(1);
    expect(
      filtrarProspectos(PROSPECTOS, alcance, {
        vendedorId: CUALQUIER_VENDEDOR,
        origen: "SITIO_WEB",
      }).map((p) => p.id),
    ).toEqual(["p2"]);
  });
});

describe("kpisProspectos", () => {
  it("el valor del embudo no cuenta ganados ni perdidos", () => {
    const kpis = kpisProspectos(PROSPECTOS, HOY);
    expect(kpis.abiertos).toBe(2);
    expect(kpis.valorEmbudo).toBe(200_000);
  });

  it("los ganados del mes se cuentan por fecha de cierre", () => {
    expect(kpisProspectos(PROSPECTOS, HOY).ganadosDelMes).toBe(1);
  });

  it("la tasa de cierre es ganados sobre ganados más perdidos y es nula sin cerrados", () => {
    expect(kpisProspectos(PROSPECTOS, HOY).tasaCierre).toBeCloseTo(2 / 3);
    expect(kpisProspectos([prospecto()], HOY).tasaCierre).toBeNull();
  });
});

describe("columnasTablero", () => {
  it("tiene cinco columnas hasta Ganado, con su valor, y deja fuera a Perdido", () => {
    const columnas = columnasTablero(PROSPECTOS);
    expect(columnas.map((c) => c.id)).toEqual([
      "NUEVO",
      "CONTACTADO",
      "COTIZADO",
      "NEGOCIACION",
      "GANADO",
    ]);
    expect(columnas[1].valor).toBe(200_000);
    expect(columnas[4].items).toHaveLength(2);
    expect(columnas.flatMap((c) => c.items).some((p) => p.etapa === "PERDIDO")).toBe(
      false,
    );
  });
});
