import { describe, expect, it } from "vitest";

import { semillaProyectos } from "@/modulos/proyectos";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import { tienePorEstimar } from "../dominio/estimaciones";
import { comparativoPorConcepto, estadoEnPortal } from "../dominio/licitacion";
import { avanceFisicoContrato, indicadoresObra, semaforoDeObra } from "../dominio/obra";
import { PROVEEDOR_PORTAL, PROYECTO_RECORRIDO, semillaObra } from "./semillas";

const HOY = "2026-12-07";
const [MATRIZ] = IDS_SUCURSALES_DEMO;

/** La semilla debe servir cualquier día en que se abra la demo: una semana completa y otros meses. */
const FECHAS: readonly FechaISO[] = [
  ...Array.from({ length: 7 }, (_, i) => sumarDias(HOY, i)),
  "2027-03-18",
  "2027-07-01",
];

describe("semillaObra", () => {
  it("es determinista", () => {
    expect(JSON.parse(JSON.stringify(semillaObra(HOY)))).toEqual(
      JSON.parse(JSON.stringify(semillaObra(sumarDias(HOY, 0)))),
    );
    const otra = semillaObra("2027-01-04");
    expect(JSON.stringify(semillaObra(HOY))).not.toBe(JSON.stringify(otra));
    expect(JSON.stringify(semillaObra(HOY))).toBe(JSON.stringify(semillaObra(HOY)));
  });

  it.each(FECHAS)("no pasa de 300 cortes ni de 300 filas por colección (%s)", (hoy) => {
    const semilla = semillaObra(hoy);
    expect(semilla.cortes.length).toBeLessThanOrEqual(300);
    for (const filas of Object.values(semilla)) {
      expect(filas.length).toBeLessThanOrEqual(300);
    }
  });

  it.each(FECHAS)(
    "los proyectos de la matriz con contratos dan los tres colores del semáforo (%s)",
    (hoy) => {
      const semilla = semillaObra(hoy);
      const proyectos = semillaProyectos(hoy).filter((p) => p.sucursalId === MATRIZ);
      const colores = new Set(
        proyectos
          .map((p) => semilla.contratos.filter((c) => c.proyectoId === p.id))
          .filter((contratos) => contratos.length > 0)
          .map((contratos) =>
            semaforoDeObra(
              indicadoresObra(contratos, semilla.cortes, semilla.estimaciones, hoy),
            ),
          ),
      );
      expect(colores).toEqual(new Set(["VERDE", "AMARILLO", "ROJO"]));
    },
  );

  it("cada obra con contratos tiene de 2 a 4 y todas tienen cronograma", () => {
    const semilla = semillaObra(HOY);
    const conObra = new Set(semilla.contratos.map((c) => c.proyectoId));
    expect(conObra.size).toBe(6);
    for (const proyectoId of conObra) {
      const contratos = semilla.contratos.filter((c) => c.proyectoId === proyectoId);
      expect(contratos.length).toBeGreaterThanOrEqual(2);
      expect(contratos.length).toBeLessThanOrEqual(4);
      expect(semilla.cronograma.some((a) => a.proyectoId === proyectoId)).toBe(true);
    }
  });

  it.each(FECHAS)(
    "la entrega de una obra en curso no termina antes que su proyecto y dura 14 días (%s)",
    (hoy) => {
      const semilla = semillaObra(hoy);
      const proyectos = new Map(semillaProyectos(hoy).map((p) => [p.id, p]));
      const entregas = semilla.cronograma.filter(
        (a) =>
          a.fase === "ENTREGA" && proyectos.get(a.proyectoId)?.estado !== "TERMINADO",
      );
      expect(entregas.length).toBeGreaterThan(0);
      for (const entrega of entregas) {
        const fin = proyectos.get(entrega.proyectoId)?.fechaFinEstimada;
        expect(fin).toBeDefined();
        expect(entrega.finPlan >= (fin ?? "")).toBe(true);
        expect(sumarDias(entrega.inicioPlan, 14)).toBe(entrega.finPlan);
      }
    },
  );

  it("la entrega de una obra terminada sigue a 17 días del último contrato", () => {
    const semilla = semillaObra(HOY);
    const terminados = semillaProyectos(HOY).filter((p) => p.estado === "TERMINADO");
    const conEntrega = terminados.filter((p) =>
      semilla.cronograma.some((a) => a.fase === "ENTREGA" && a.proyectoId === p.id),
    );
    expect(conEntrega.length).toBeGreaterThan(0);
    for (const proyecto of conEntrega) {
      const ultimoFin = semilla.contratos
        .filter((c) => c.proyectoId === proyecto.id)
        .map((c) => c.finPlan)
        .reduce((a, b) => (a > b ? a : b));
      const entrega = semilla.cronograma.find(
        (a) => a.fase === "ENTREGA" && a.proyectoId === proyecto.id,
      );
      expect(entrega?.finPlan).toBe(sumarDias(ultimoFin, 17));
    }
  });

  it("los folios de contratos y licitaciones son únicos y llevan la clave del proyecto", () => {
    const semilla = semillaObra(HOY);
    const claves = new Map(semillaProyectos(HOY).map((p) => [p.id, p.clave]));
    const folios = semilla.contratos.map((c) => c.folio);
    expect(new Set(folios).size).toBe(folios.length);
    for (const c of semilla.contratos) {
      expect(c.folio).toMatch(new RegExp(`^CO-${claves.get(c.proyectoId)}-\\d{2}$`));
    }
    for (const l of semilla.licitaciones) {
      expect(l.folio).toMatch(new RegExp(`^LIC-${claves.get(l.proyectoId)}-\\d{2}$`));
    }
  });

  it("hay 6 licitaciones: 3 adjudicadas con su contrato y 3 en curso", () => {
    const { licitaciones, contratos } = semillaObra(HOY);
    expect(licitaciones).toHaveLength(6);
    const adjudicadas = licitaciones.filter((l) => l.estado === "ADJUDICADA");
    expect(adjudicadas).toHaveLength(3);
    for (const l of adjudicadas) {
      const contrato = contratos.find((c) => c.id === l.contratoObraId);
      expect(contrato?.proveedorId).toBe(l.ganadorId);
      expect(contrato?.licitacionId).toBe(l.id);
    }
    expect(licitaciones.filter((l) => l.estado === "EN_CURSO")).toHaveLength(3);
  });

  it.each(FECHAS)(
    "la licitación del portal está por responder en el proyecto del recorrido, que tiene semana capturable y volumen por estimar (%s)",
    (hoy) => {
      const semilla = semillaObra(hoy);
      const licitacion = semilla.licitaciones.find(
        (l) =>
          l.estado === "EN_CURSO" &&
          estadoEnPortal(l, PROVEEDOR_PORTAL) === "POR_RESPONDER",
      );
      expect(licitacion).toBeDefined();
      if (!licitacion) return;
      expect(licitacion.invitados).toContain(PROVEEDOR_PORTAL);
      expect(licitacion.rondas.map((r) => [r.numero, r.estado])).toEqual([
        [1, "CERRADA"],
        [2, "ABIERTA"],
      ]);
      expect(
        licitacion.invitaciones.some(
          (i) => i.proveedorId === PROVEEDOR_PORTAL && i.ronda === 2,
        ),
      ).toBe(true);
      const comparativo = comparativoPorConcepto(licitacion, 1);
      expect(comparativo?.proveedorIds.length).toBeGreaterThanOrEqual(2);
      expect(comparativoPorConcepto(licitacion)).toBeDefined();

      const proyecto = semillaProyectos(hoy).find((p) => p.id === licitacion.proyectoId);
      expect(proyecto).toMatchObject({
        id: PROYECTO_RECORRIDO,
        sucursalId: MATRIZ,
        estado: "EN_CURSO",
      });

      const semana = lunesDeSemana(hoy);
      const capturable = semilla.contratos.filter(
        (c) =>
          c.proyectoId === PROYECTO_RECORRIDO &&
          c.inicioPlan <= hoy &&
          lunesDeSemana(c.finPlan) >= semana &&
          avanceFisicoContrato(c, semilla.cortes, hoy) < 0.999 &&
          !semilla.cortes.some(
            (k) =>
              k.contratoObraId === c.id &&
              k.semana === semana &&
              k.estado !== "RECHAZADO",
          ),
      );
      expect(capturable.length).toBeGreaterThan(0);
      expect(
        capturable.some((c) =>
          tienePorEstimar(c, semilla.cortes, semilla.estimaciones, hoy),
        ),
      ).toBe(true);
    },
  );

  it("cada obra en curso tiene estimaciones autorizadas y una por autorizar; la terminada, todas autorizadas", () => {
    const semilla = semillaObra(HOY);
    const proyectos = semillaProyectos(HOY);
    for (const proyectoId of new Set(semilla.contratos.map((c) => c.proyectoId))) {
      const ids = new Set(
        semilla.contratos.filter((c) => c.proyectoId === proyectoId).map((c) => c.id),
      );
      const estimaciones = semilla.estimaciones.filter((e) => ids.has(e.contratoObraId));
      const porAutorizar = estimaciones.filter((e) => e.estado === "VALIDADA_SUPERVISOR");
      const terminado =
        proyectos.find((p) => p.id === proyectoId)?.estado === "TERMINADO";
      expect(porAutorizar).toHaveLength(terminado ? 0 : 1);
      expect(estimaciones.some((e) => e.estado === "AUTORIZADA_PMO")).toBe(true);
      expect(estimaciones.every((e) => e.cuentaPorPagarId === undefined)).toBe(true);
    }
  });

  it("hay cortes validados, por validar y rechazados", () => {
    const estados = new Set(semillaObra(HOY).cortes.map((c) => c.estado));
    expect(estados).toEqual(new Set(["VALIDADO_PMO", "FIRMADO_SUPERVISOR", "RECHAZADO"]));
  });

  it("los contratos duran a lo más 16 semanas y ningún corte es de una semana futura", () => {
    const semilla = semillaObra(HOY);
    for (const c of semilla.contratos) {
      expect(c.finPlan > c.inicioPlan).toBe(true);
      expect(sumarDias(c.inicioPlan, 16 * 7) >= c.finPlan).toBe(true);
    }
    const semana = lunesDeSemana(HOY);
    expect(semilla.cortes.every((k) => k.semana < semana)).toBe(true);
  });
});
