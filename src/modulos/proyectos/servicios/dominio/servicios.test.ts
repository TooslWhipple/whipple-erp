import { describe, expect, it } from "vitest";

import type { ArchivoAdjunto } from "@/nucleo/archivos";

import {
  ETAPAS_DE_SERVICIO,
  errorAlAvanzar,
  estaCerrado,
  estadoVisibleDeEtapa,
  etapaActual,
  etapasIniciales,
  zonasDe,
} from "./servicios";
import type { EstadoDeEtapa, EtapaDeServicio } from "./tipos";

const HOY = "2026-12-17";

const FOTO: ArchivoAdjunto = {
  id: "arc-1",
  nombre: "foto.jpg",
  tipo: "image/jpeg",
  tamano: 1_000,
  origen: "SUBIDO",
  creadoEn: "2026-12-17T10:00:00-06:00",
};

/** Un servicio con las etapas en los estados dados, en orden. */
function servicioCon(estados: readonly EstadoDeEtapa[]) {
  return {
    folio: "SRV-2026-0001",
    etapas: ETAPAS_DE_SERVICIO.map((etapa, i): EtapaDeServicio => ({
      etapa,
      estado: estados[i] ?? "PENDIENTE",
      fechaPlan: "2026-12-20",
      evidencia: [],
    })),
  };
}

describe("estado visible de una etapa", () => {
  it("marca atención solo en una etapa vencida sin completar", () => {
    expect(
      estadoVisibleDeEtapa({ estado: "PENDIENTE", fechaPlan: "2026-12-16" }, HOY),
    ).toBe("ATENCION");
    expect(
      estadoVisibleDeEtapa({ estado: "EN_CURSO", fechaPlan: "2026-12-10" }, HOY),
    ).toBe("ATENCION");
    expect(
      estadoVisibleDeEtapa({ estado: "COMPLETA", fechaPlan: "2026-12-10" }, HOY),
    ).toBe("COMPLETA");
    expect(estadoVisibleDeEtapa({ estado: "PENDIENTE", fechaPlan: HOY }, HOY)).toBe(
      "PENDIENTE",
    );
    expect(
      estadoVisibleDeEtapa({ estado: "EN_CURSO", fechaPlan: "2026-12-30" }, HOY),
    ).toBe("EN_CURSO");
  });
});

describe("etapa actual y cierre", () => {
  it("devuelve la primera etapa sin completar", () => {
    const servicio = servicioCon(["COMPLETA", "COMPLETA", "EN_CURSO"]);
    expect(etapaActual(servicio, HOY)?.etapa.etapa).toBe("SITIO");
    expect(etapaActual(servicio, HOY)?.estado).toBe("EN_CURSO");
    expect(estaCerrado(servicio)).toBe(false);
  });

  it("es undefined en un servicio con las seis completas", () => {
    const servicio = servicioCon(ETAPAS_DE_SERVICIO.map(() => "COMPLETA"));
    expect(etapaActual(servicio, HOY)).toBeUndefined();
    expect(estaCerrado(servicio)).toBe(true);
  });
});

describe("etapas iniciales", () => {
  it("da seis etapas pendientes, ordenadas y con fechas no decrecientes dentro del periodo", () => {
    const etapas = etapasIniciales("2026-12-01", "2027-02-15");
    expect(etapas.map((e) => e.etapa)).toEqual(ETAPAS_DE_SERVICIO);
    expect(
      etapas.every((e) => e.estado === "PENDIENTE" && e.evidencia.length === 0),
    ).toBe(true);
    expect(etapas[0].fechaPlan).toBe("2026-12-01");
    expect(etapas[5].fechaPlan).toBe("2027-02-15");
    for (let i = 1; i < etapas.length; i++) {
      expect(etapas[i].fechaPlan >= etapas[i - 1].fechaPlan).toBe(true);
    }
  });

  it("con inicio y fin el mismo día, todas caen en ese día", () => {
    const etapas = etapasIniciales(HOY, HOY);
    expect(etapas.every((e) => e.fechaPlan === HOY)).toBe(true);
  });
});

describe("avanzar una etapa", () => {
  it("permite iniciar la primera y avanzar la que sigue a una completa", () => {
    expect(errorAlAvanzar(servicioCon([]), "CONTRATO")).toBeNull();
    expect(errorAlAvanzar(servicioCon(["COMPLETA", "EN_CURSO"]), "ORDEN")).toBeNull();
  });

  it("rechaza saltarse una etapa", () => {
    expect(errorAlAvanzar(servicioCon(["COMPLETA"]), "SITIO")).toBe(
      "Completa antes la etapa anterior.",
    );
  });

  it("rechaza repetir una etapa completa", () => {
    expect(errorAlAvanzar(servicioCon(["COMPLETA"]), "CONTRATO")).toBe(
      "La etapa ya está completa.",
    );
  });

  it("rechaza completar «Evidencias» sin archivos, y la deja completar con uno", () => {
    const enCurso = servicioCon([
      "COMPLETA",
      "COMPLETA",
      "COMPLETA",
      "COMPLETA",
      "COMPLETA",
      "EN_CURSO",
    ]);
    expect(errorAlAvanzar(enCurso, "EVIDENCIAS")).toMatch(/al menos una evidencia/);
    const conFoto = {
      ...enCurso,
      etapas: enCurso.etapas.map((e) =>
        e.etapa === "EVIDENCIAS" ? { ...e, evidencia: [FOTO] } : e,
      ),
    };
    expect(errorAlAvanzar(conFoto, "EVIDENCIAS")).toBeNull();
  });
});

describe("zonas", () => {
  it("da las zonas sin repetir y en orden alfabético", () => {
    expect(
      zonasDe([{ zona: "Saltillo" }, { zona: "Monterrey Norte" }, { zona: "Saltillo" }]),
    ).toEqual(["Monterrey Norte", "Saltillo"]);
  });
});
