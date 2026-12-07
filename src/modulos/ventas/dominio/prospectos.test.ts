import { describe, expect, it } from "vitest";

import {
  ETAPAS_TABLERO,
  diasSinContacto,
  embudoProspectos,
  siguienteEtapaProspecto,
  tasaDeCierre,
  temperaturaProspecto,
} from "./prospectos";
import type { Prospecto } from "./tipos";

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

describe("etapas", () => {
  it("el tablero llega hasta Ganado", () => {
    expect(ETAPAS_TABLERO).toEqual([
      "NUEVO",
      "CONTACTADO",
      "COTIZADO",
      "NEGOCIACION",
      "GANADO",
    ]);
  });

  it("avanza en orden y no pasa de un cerrado", () => {
    expect(siguienteEtapaProspecto("NUEVO")).toBe("CONTACTADO");
    expect(siguienteEtapaProspecto("NEGOCIACION")).toBe("GANADO");
    expect(siguienteEtapaProspecto("GANADO")).toBeNull();
    expect(siguienteEtapaProspecto("PERDIDO")).toBeNull();
  });
});

describe("temperatura", () => {
  it("cuenta desde la actividad más reciente", () => {
    const conActividad = prospecto({
      actividad: [
        { fecha: "2026-11-01", tipo: "LLAMADA", nota: "Primera llamada" },
        { fecha: "2026-11-25", tipo: "CORREO", nota: "Envié catálogo" },
      ],
    });
    expect(diasSinContacto(conActividad, HOY)).toBe(12);
    expect(temperaturaProspecto(12)).toBe("AL_DIA");
  });

  it("tibio desde 15 días y frío desde 30", () => {
    expect(temperaturaProspecto(15)).toBe("TIBIO");
    expect(temperaturaProspecto(29)).toBe("TIBIO");
    expect(temperaturaProspecto(30)).toBe("FRIO");
  });

  it("un cerrado no tiene temperatura", () => {
    expect(diasSinContacto(prospecto({ etapa: "GANADO" }), HOY)).toBeNull();
    expect(temperaturaProspecto(null)).toBeNull();
  });
});

describe("embudo y cierre", () => {
  it("cuenta y suma el valor por etapa, con ceros", () => {
    const embudo = embudoProspectos([
      prospecto({ etapa: "NUEVO", valorEstimado: 10 }),
      prospecto({ etapa: "NUEVO", valorEstimado: 5.5 }),
      prospecto({ etapa: "GANADO", valorEstimado: 7 }),
    ]);
    expect(embudo).toHaveLength(6);
    expect(embudo[0]).toEqual({ etapa: "NUEVO", cantidad: 2, valor: 15.5 });
    expect(embudo[1]).toEqual({ etapa: "CONTACTADO", cantidad: 0, valor: 0 });
  });

  it("la tasa de cierre es ganados sobre cerrados y nula sin cerrados", () => {
    expect(tasaDeCierre([prospecto()])).toBeNull();
    expect(
      tasaDeCierre([
        prospecto({ etapa: "GANADO" }),
        prospecto({ etapa: "PERDIDO" }),
        prospecto({ etapa: "PERDIDO" }),
        prospecto({ etapa: "PERDIDO" }),
      ]),
    ).toBe(0.25);
  });
});
