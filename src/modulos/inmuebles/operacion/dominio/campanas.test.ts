import { describe, expect, it } from "vitest";

import { crearCotizacion } from "../../comercializacion/dominio/fixtures";
import type { CotizacionRenta } from "../../comercializacion/dominio/tipos";
import { crearContrato } from "../../dominio/fixtures";
import { campanaVigente, indicadoresDeCampanas } from "./campanas";
import type { Campana } from "./tipos";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: "2026-10-01T09:00:00-06:00",
  actualizadoEn: "2026-10-01T09:00:00-06:00",
};

function campana(cambios: Partial<Campana> = {}): Campana {
  return {
    ...BASE,
    id: "cmp-0001",
    nombre: "Volanteo",
    canal: "EVENTO",
    inicio: "2026-10-01",
    inversion: 12_000,
    ...cambios,
  };
}

function aProspecto(
  id: string,
  campanaId?: string,
  cambios: Partial<CotizacionRenta> = {},
) {
  return crearCotizacion({
    id,
    destinatario: {
      tipo: "PROSPECTO",
      prospecto: {
        nombre: "Prospecto",
        tipoPersona: "FISICA",
        origen: "EVENTO",
        campanaId,
      },
    },
    ...cambios,
  });
}

describe("indicadoresDeCampanas", () => {
  it("cuenta prospectos, ganados, contratos, conversión, renta y costos", () => {
    const cotizaciones = [
      aProspecto("cre-1", "cmp-0001", { estado: "CONTRATO_GENERADO" }),
      aProspecto("cre-2", "cmp-0001", { estado: "CONTRATO_GENERADO" }),
      aProspecto("cre-3", "cmp-0001"),
      aProspecto("cre-4", "cmp-0001"),
      aProspecto("cre-5", "cmp-0002"),
      crearCotizacion({ id: "cre-6", estado: "CONTRATO_GENERADO" }),
    ];
    const contratos = [
      crearContrato({
        id: "ctr-1",
        cotizacionId: "cre-1",
        estado: "VIGENTE",
        rentaMensual: 10_000,
      }),
      crearContrato({
        id: "ctr-2",
        cotizacionId: "cre-2",
        estado: "EN_FIRMA",
        rentaMensual: 8_000,
      }),
      crearContrato({
        id: "ctr-3",
        cotizacionId: "cre-2",
        estado: "CANCELADO",
        rentaMensual: 9_000,
      }),
      crearContrato({ id: "ctr-6", cotizacionId: "cre-6", estado: "VIGENTE" }),
    ];
    const [primera, segunda] = indicadoresDeCampanas(
      [campana(), campana({ id: "cmp-0002", inversion: 5_000 })],
      cotizaciones,
      contratos,
    );
    expect(primera).toEqual({
      campanaId: "cmp-0001",
      prospectos: 4,
      ganados: 2,
      contratos: 2,
      conversion: 0.5,
      rentaCerrada: 18_000,
      inversion: 12_000,
      costoPorProspecto: 3_000,
      costoPorContrato: 6_000,
    });
    expect(segunda).toMatchObject({
      prospectos: 1,
      contratos: 0,
      costoPorContrato: null,
    });
  });

  it("una campaña sin prospectos da cocientes nulos", () => {
    const [sola] = indicadoresDeCampanas([campana()], [], []);
    expect(sola).toMatchObject({
      prospectos: 0,
      conversion: null,
      costoPorProspecto: null,
      costoPorContrato: null,
      rentaCerrada: 0,
    });
  });
});

describe("campanaVigente", () => {
  it("corre desde su inicio hasta su fin, ambos incluidos", () => {
    const conFin = campana({ inicio: "2026-11-01", fin: "2026-11-30" });
    expect(campanaVigente(conFin, "2026-10-31")).toBe(false);
    expect(campanaVigente(conFin, "2026-11-01")).toBe(true);
    expect(campanaVigente(conFin, "2026-11-30")).toBe(true);
    expect(campanaVigente(conFin, "2026-12-01")).toBe(false);
    expect(campanaVigente(campana(), "2030-01-01")).toBe(true);
  });
});
