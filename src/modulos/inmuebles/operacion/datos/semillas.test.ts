import { describe, expect, it } from "vitest";

import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import { semillaCotizaciones } from "../../comercializacion/datos/semillas";
import { semillaContratos, semillaLocales } from "../../datos/semillas";
import { campanaDeCotizacion } from "../dominio/campanas";
import { CAMPANAS_DEMO } from "./campanas-demo";
import {
  semillaCampanas,
  semillaCasosDeServicio,
  semillaComisiones,
  semillaEsquemasDeComisiones,
} from "./semillas";

const HOY = "2026-12-16";
const OTRO_HOY = "2027-03-02";

describe("semilla de casos de servicio", () => {
  const casos = semillaCasosDeServicio(HOY);

  it("trae unos 20 casos de locatarios de locales ocupados, sin escalar", () => {
    expect(casos).toHaveLength(20);
    const locales = new Map(semillaLocales(HOY).map((local) => [local.id, local]));
    for (const caso of casos) {
      const local = caso.localId === undefined ? undefined : locales.get(caso.localId);
      expect(local?.estatus).toBe("OCUPADO");
      expect(local?.plazaId).toBe(caso.plazaId);
      expect(local?.sucursalId).toBe(caso.sucursalId);
      expect(caso.ordenId).toBeUndefined();
      expect(caso.folio).toMatch(/^CAS-\d{4}-\d{4}$/);
    }
    expect(new Set(casos.map((caso) => caso.estatus))).toEqual(
      new Set(["RECIBIDO", "EN_ATENCION", "RESUELTO", "CERRADO"]),
    );
  });

  it("los cerrados traen calificación de 1 a 5 y el resto no", () => {
    for (const caso of casos) {
      if (caso.estatus === "CERRADO") {
        expect(caso.calificacion).toBeGreaterThanOrEqual(1);
        expect(caso.calificacion).toBeLessThanOrEqual(5);
      } else {
        expect(caso.calificacion).toBeUndefined();
      }
    }
  });

  it("las fechas salen de hoy", () => {
    const desplazados = semillaCasosDeServicio(OTRO_HOY);
    const dias = diasEntre(HOY, OTRO_HOY);
    casos.forEach((caso, i) => {
      expect(desplazados[i].abiertoEl.slice(0, 10)).toBe(
        sumarDias(caso.abiertoEl.slice(0, 10), dias),
      );
    });
  });
});

describe("semilla de comisiones", () => {
  const comisiones = semillaComisiones(HOY);
  const contratos = new Map(semillaContratos(HOY).map((c) => [c.id, c]));

  it("cada comisión es de un contrato vigente con cotización y todas llevan bono", () => {
    expect(comisiones.length).toBeGreaterThan(0);
    expect(comisiones.length).toBeLessThanOrEqual(300);
    for (const comision of comisiones) {
      const contrato = contratos.get(comision.contratoId);
      expect(contrato?.estado).toBe("VIGENTE");
      expect(contrato?.cotizacionId).toBeDefined();
      expect(comision.sucursalId).toBe(contrato?.sucursalId);
    }
    const porContrato = Map.groupBy(comisiones, (comision) => comision.contratoId);
    for (const propias of porContrato.values()) {
      expect(propias.map((comision) => comision.concepto)).toContain(
        "BONO_SIN_EXCEPCION",
      );
    }
  });

  it("las generadas hace más de un mes quedan pagadas", () => {
    for (const comision of comisiones) {
      const pagada = sumarDias(comision.generadaEl, 30);
      expect(comision.pagadaEl).toBe(pagada <= HOY ? pagada : undefined);
    }
  });
});

describe("semilla de esquemas y campañas", () => {
  it("hay un esquema por sucursal con el esquema inicial", () => {
    const esquemas = semillaEsquemasDeComisiones(HOY);
    expect(esquemas.map((esquema) => esquema.sucursalId)).toEqual([
      ...IDS_SUCURSALES_DEMO,
    ]);
    for (const esquema of esquemas) {
      expect(esquema).toMatchObject({
        asesorPct: 4,
        bonoSinExcepcionPct: 1,
        mandoMedioPct: 1,
        mandosMedios: ["usr-009"],
      });
    }
  });

  it("las cinco campañas son las de campanas-demo, con fechas desde hoy", () => {
    const campanas = semillaCampanas(HOY);
    expect(campanas.map(({ id, sucursalId }) => ({ id, sucursalId }))).toEqual(
      CAMPANAS_DEMO,
    );
    for (const campana of campanas) {
      expect(campana.inicio <= HOY).toBe(true);
      expect(campana.inversion).toBeGreaterThan(0);
    }
    expect(semillaCampanas(OTRO_HOY)[0].inicio).toBe(sumarDias(campanas[0].inicio, 76));
  });

  it("cada campaña de una cotización existe y es de su sucursal, y alguna no tiene", () => {
    const campanas = new Map(semillaCampanas(HOY).map((c) => [c.id, c]));
    const aProspecto = semillaCotizaciones(HOY).filter(
      (cotizacion) => cotizacion.destinatario.tipo === "PROSPECTO",
    );
    const conCampana = aProspecto.filter(
      (cotizacion) => campanaDeCotizacion(cotizacion) !== undefined,
    );
    expect(conCampana.length).toBeGreaterThan(aProspecto.length / 2);
    expect(conCampana.length).toBeLessThan(aProspecto.length);
    for (const cotizacion of conCampana) {
      const campanaId = campanaDeCotizacion(cotizacion);
      expect(campanaId && campanas.get(campanaId)?.sucursalId).toBe(
        cotizacion.sucursalId,
      );
    }
  });

  it("ninguna cotización con contrato es a un prospecto (la demo arranca sin ganados)", () => {
    expect(
      semillaCotizaciones(HOY).filter(
        (cotizacion) =>
          cotizacion.estado === "CONTRATO_GENERADO" &&
          campanaDeCotizacion(cotizacion) !== undefined,
      ),
    ).toEqual([]);
  });
});
