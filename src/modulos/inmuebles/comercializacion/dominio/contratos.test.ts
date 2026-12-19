import { describe, expect, it } from "vitest";

import { aplicarRegla, inpcDe } from "@/modulos/inmuebles";

import { crearContrato } from "../../dominio/fixtures";
import {
  contratoDesdeCotizacion,
  estadoVisibleContrato,
  mesesDeContrato,
  proponerRenovacion,
  renovable,
  renovacionDesdeContrato,
} from "./contratos";
import { crearCotizacion } from "./fixtures";

const HOY = "2026-12-07";

describe("contrato desde la cotización", () => {
  it("nace en firma con los términos de la cotización y el cliente resuelto", () => {
    const cotizacion = crearCotizacion({
      plazoMeses: 24,
      depositoMeses: 2,
      mesesGracia: 1,
    });
    const contrato = contratoDesdeCotizacion(cotizacion, "cli-0009", "CTR-2026-0050");
    expect(contrato).toMatchObject({
      folio: "CTR-2026-0050",
      clienteId: "cli-0009",
      estado: "EN_FIRMA",
      cotizacionId: "cre-1",
      inicio: "2027-01-01",
      fin: "2029-01-01",
      rentaMensual: 9_500,
      depositoMeses: 2,
      mesesGracia: 1,
    });
  });
});

describe("renovación", () => {
  const anterior = crearContrato({ inicio: "2024-01-01", fin: "2026-12-31" });

  it("empieza al día siguiente del fin, nace en borrador ligada al anterior y sube la renta según la regla pactada", () => {
    const renovacion = renovacionDesdeContrato(anterior, "CTR-2026-0099");
    expect(renovacion).toMatchObject({
      estado: "BORRADOR",
      contratoAnteriorId: anterior.id,
      inicio: "2027-01-01",
      fin: "2030-01-01",
      rentaMensual: aplicarRegla(9_500, anterior.reglaPactada, inpcDe(2027)),
    });
    expect(renovacion.rentaMensual).toBeGreaterThan(anterior.rentaMensual);
  });

  it("conserva el plazo pero no pasa de 60 meses", () => {
    expect(mesesDeContrato(anterior)).toBe(36);
    const largo = crearContrato({ inicio: "2016-01-01", fin: "2026-12-31" });
    const propuesta = proponerRenovacion(largo);
    expect(propuesta.plazoMeses).toBe(60);
    expect(propuesta.fin).toBe("2032-01-01");
  });

  it("una segunda renovación no se ofrece mientras hay una abierta", () => {
    const vigente = crearContrato({ inicio: "2024-01-01", fin: "2027-01-31" });
    expect(renovable(vigente, [vigente], HOY)).toBe(true);
    const borrador = crearContrato({
      id: "ctr-2",
      estado: "BORRADOR",
      contratoAnteriorId: vigente.id,
      inicio: "2027-02-01",
    });
    expect(renovable(vigente, [vigente, borrador], HOY)).toBe(false);
  });
});

describe("estado visible", () => {
  it("un vigente con inicio futuro sale «por iniciar»", () => {
    const futuro = crearContrato({ inicio: "2027-01-01", fin: "2029-12-31" });
    expect(estadoVisibleContrato(futuro, [futuro], HOY)).toBe("POR_INICIAR");
  });

  it("el anterior con renovación vigente sale «renovado»; sin ella, «vencido»", () => {
    const anterior = crearContrato({ inicio: "2023-12-01", fin: "2026-11-30" });
    const renovacion = crearContrato({
      id: "ctr-2",
      contratoAnteriorId: anterior.id,
      inicio: "2026-12-01",
      fin: "2029-12-01",
    });
    expect(estadoVisibleContrato(anterior, [anterior, renovacion], HOY)).toBe("RENOVADO");
    expect(estadoVisibleContrato(renovacion, [anterior, renovacion], HOY)).toBe(
      "VIGENTE",
    );
    expect(estadoVisibleContrato(anterior, [anterior], HOY)).toBe("VENCIDO");
  });

  it("por vencer con la regla de 04: una renovación en firma lo saca de ahí", () => {
    const porVencer = crearContrato({ inicio: "2024-01-01", fin: "2027-01-31" });
    expect(estadoVisibleContrato(porVencer, [porVencer], HOY)).toBe("POR_VENCER");
    const enFirma = crearContrato({
      id: "ctr-2",
      estado: "EN_FIRMA",
      contratoAnteriorId: porVencer.id,
      inicio: "2027-02-01",
      fin: "2030-02-01",
    });
    expect(estadoVisibleContrato(porVencer, [porVencer, enFirma], HOY)).toBe("VIGENTE");
    expect(estadoVisibleContrato(enFirma, [porVencer, enFirma], HOY)).toBe("EN_FIRMA");
  });
});
