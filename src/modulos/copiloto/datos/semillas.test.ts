import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import {
  detractoresSinSeguimiento,
  encuestasDelPeriodo,
  insights,
  nps,
  temaQueMasCae,
  tipoDeRespuesta,
} from "../dominio/encuestas";
import { semillaEncuestas } from "./semillas";

const FECHAS = ["2026-12-07", "2026-12-01", "2027-01-05"] as const;
const identidad = (id: string) => id;

describe.each(FECHAS)("semilla de encuestas sembrada el %s", (hoy) => {
  const encuestas = semillaEncuestas(hoy);
  const deSucursal = (id: string) => encuestas.filter((e) => e.sucursalId === id);
  const claves = (filas: typeof encuestas) =>
    insights(filas, hoy, identidad).map((i) => i.clave);

  it("trae 240 filas o menos, con ids únicos, todas dentro del periodo", () => {
    expect(encuestas.length).toBeGreaterThan(0);
    expect(encuestas.length).toBeLessThanOrEqual(240);
    expect(new Set(encuestas.map((e) => e.id)).size).toBe(encuestas.length);
    expect(encuestasDelPeriodo(encuestas, hoy)).toHaveLength(encuestas.length);
    expect(new Set(encuestas.map((e) => e.sucursalId))).toEqual(
      new Set(IDS_SUCURSALES_DEMO),
    );
  });

  it("es determinista", () => {
    expect(semillaEncuestas(hoy)).toEqual(encuestas);
  });

  it("cada encuesta es de un cliente que ya existía ese día", () => {
    const altas = new Map(
      semillaClientes(hoy).map((c) => [c.id, c.creadoEn.slice(0, 10)]),
    );
    expect(
      encuestas.filter((e) => {
        const alta = altas.get(e.clienteId);
        return alta === undefined || alta > e.fecha;
      }),
    ).toEqual([]);
  });

  it("el NPS del periodo está entre 20 y 45", () => {
    const valor = nps(encuestasDelPeriodo(encuestas, hoy));
    expect(valor).toBeGreaterThanOrEqual(20);
    expect(valor).toBeLessThanOrEqual(45);
  });

  it("con todas, lo que más cae es la entrega y hay sucursal con menor NPS", () => {
    expect(temaQueMasCae(encuestas, hoy)?.tema).toBe("ENTREGA");
    expect(claves(encuestas)).toEqual([
      "TEMA_QUE_MAS_CAE",
      "SIN_SEGUIMIENTO",
      "SUCURSAL_CON_MENOR_NPS",
      "MEJOR_TEMA",
    ]);
  });

  it("solo con las de la matriz también cae la entrega y quedan tres insights", () => {
    const matriz = deSucursal("suc-001");
    expect(temaQueMasCae(matriz, hoy)?.tema).toBe("ENTREGA");
    expect(claves(matriz)).toEqual(["TEMA_QUE_MAS_CAE", "SIN_SEGUIMIENTO", "MEJOR_TEMA"]);
  });

  it("cada sucursal tiene detractores desatendidos: tres o más la matriz, uno o más la otra", () => {
    const desatendidos = (id: string) =>
      detractoresSinSeguimiento(deSucursal(id), hoy).length;
    expect(desatendidos("suc-001")).toBeGreaterThanOrEqual(3);
    expect(desatendidos("suc-002")).toBeGreaterThanOrEqual(1);
  });

  it("los seguimientos son del gerente comercial, a detractores y ya pasados", () => {
    const atendidas = encuestas.filter((e) => e.seguimiento !== undefined);
    expect(atendidas.length).toBeGreaterThan(0);
    for (const { calificacion, fecha, seguimiento } of atendidas) {
      expect(tipoDeRespuesta(calificacion)).toBe("DETRACTOR");
      expect(seguimiento?.usuarioId).toBe("usr-009");
      expect(seguimiento?.momento).toMatch(/-06:00$/);
      const dia = seguimiento?.momento.slice(0, 10) ?? "";
      expect(dia > fecha && dia <= hoy).toBe(true);
    }
  });

  it("ningún comentario ni nota nombra un sistema de origen", () => {
    expect(
      sistemasEn(
        encuestas
          .flatMap((e) => [e.comentario ?? "", e.seguimiento?.nota ?? ""])
          .join("\n"),
      ),
    ).toEqual([]);
  });
});
