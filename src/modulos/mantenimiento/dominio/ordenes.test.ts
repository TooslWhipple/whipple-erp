import { describe, expect, it } from "vitest";

import { fotosDeCatalogo } from "@/nucleo/archivos";

import { crearFactura, crearOrden } from "./fixtures";
import {
  aplicarTransicion,
  equiposEnTaller,
  errorDeLiga,
  errorDeTransicion,
  estadoVisible,
  facturasLigables,
  ordenesVencidas,
  preventivosDeLaSemana,
  servicioPorHoras,
} from "./ordenes";

const HOY = "2026-12-09";
const FOTO = fotosDeCatalogo("mantenimiento-clima", "prueba", 1);

describe("transiciones de una orden", () => {
  it("programada pasa a en proceso o cancelada; en proceso a finalizada o cancelada", () => {
    const programada = crearOrden();
    expect(errorDeTransicion(programada, "EN_PROCESO")).toBeNull();
    expect(errorDeTransicion(programada, "CANCELADA")).toBeNull();
    expect(errorDeTransicion(programada, "FINALIZADA")).toMatch(/no puede pasar/);
    const finalizada = crearOrden({ estatus: "FINALIZADA" });
    expect(errorDeTransicion(finalizada, "CANCELADA")).toMatch(/no puede pasar/);
    expect(errorDeTransicion(crearOrden({ estatus: "CANCELADA" }), "EN_PROCESO")).toMatch(
      /no puede pasar/,
    );
  });

  it("finalizar exige una foto de después y el costo real", () => {
    const enProceso = crearOrden({ estatus: "EN_PROCESO", fechaInicio: "2026-12-01" });
    expect(errorDeTransicion(enProceso, "FINALIZADA", 900)).toMatch(/foto de después/);
    const conFoto = { ...enProceso, evidenciaDespues: FOTO };
    expect(errorDeTransicion(conFoto, "FINALIZADA")).toMatch(/costo real/);
    expect(errorDeTransicion(conFoto, "FINALIZADA", -1)).toMatch(/costo real/);
    expect(errorDeTransicion(conFoto, "FINALIZADA", 900)).toBeNull();
  });

  it("iniciar fija la fecha de inicio y finalizar la de fin con el costo real", () => {
    expect(aplicarTransicion(crearOrden(), "EN_PROCESO", { hoy: HOY })).toEqual({
      estatus: "EN_PROCESO",
      fechaInicio: HOY,
    });
    expect(
      aplicarTransicion({ fechaInicio: "2026-12-01" }, "FINALIZADA", {
        hoy: HOY,
        costoReal: 900,
      }),
    ).toEqual({
      estatus: "FINALIZADA",
      fechaInicio: "2026-12-01",
      fechaFin: HOY,
      costoReal: 900,
    });
    expect(aplicarTransicion({}, "CANCELADA", { hoy: HOY })).toEqual({
      estatus: "CANCELADA",
    });
  });
});

describe("estado visible", () => {
  it("una programada con fecha anterior a hoy es VENCIDA; las demás, su estatus", () => {
    expect(estadoVisible(crearOrden({ fechaProgramada: "2026-12-08" }), HOY)).toBe(
      "VENCIDA",
    );
    expect(estadoVisible(crearOrden({ fechaProgramada: HOY }), HOY)).toBe("PROGRAMADA");
    expect(
      estadoVisible(
        crearOrden({ estatus: "EN_PROCESO", fechaProgramada: "2026-11-01" }),
        HOY,
      ),
    ).toBe("EN_PROCESO");
  });
});

describe("facturas ligables", () => {
  const facturas = [
    crearFactura({ id: "sat-1" }),
    crearFactura({ id: "sat-2", tipo: "EMITIDA" }),
    crearFactura({ id: "sat-3", estado: "DESCARTADA" }),
    crearFactura({ id: "sat-4", estado: "REGISTRADA" }),
    crearFactura({ id: "sat-5" }),
  ];
  const ordenes = [
    crearOrden({ id: "omt-1", estatus: "FINALIZADA", facturaSatId: "sat-5" }),
    crearOrden({ id: "omt-2", estatus: "FINALIZADA" }),
  ];

  it("solo las recibidas, no descartadas y sin ligar a otra orden", () => {
    expect(facturasLigables(facturas, ordenes, "omt-2").map((f) => f.id)).toEqual([
      "sat-1",
      "sat-4",
    ]);
    expect(facturasLigables(facturas, ordenes, "omt-1").map((f) => f.id)).toEqual([
      "sat-1",
      "sat-4",
      "sat-5",
    ]);
  });

  it("ligar exige una orden lista y una factura ligable", () => {
    expect(errorDeLiga(ordenes[1], facturas[0], ordenes)).toBeNull();
    expect(errorDeLiga(ordenes[1], facturas[4], ordenes)).toMatch(/ya está ligada/);
    expect(errorDeLiga(ordenes[1], facturas[2], ordenes)).toMatch(/ya está ligada/);
    expect(errorDeLiga(crearOrden({ id: "omt-3" }), facturas[0], ordenes)).toMatch(
      /orden lista/,
    );
    expect(errorDeLiga(ordenes[1], undefined, ordenes)).toMatch(/No se encontró/);
  });
});

describe("horas para el siguiente servicio", () => {
  const activo = { id: "act-1", horasDeUso: 620 };

  it("sin preventivas, el siguiente es el intervalo", () => {
    expect(servicioPorHoras({ id: "act-1", horasDeUso: 180 }, 250, [])).toEqual({
      siguiente: 250,
      faltan: 70,
      vencido: false,
    });
  });

  it("la mayor horas objetivo de sus preventivas no canceladas más el intervalo", () => {
    const ordenes = [
      crearOrden({ activoId: "act-1", tipo: "PREVENTIVO", horasObjetivo: 250 }),
      crearOrden({ activoId: "act-1", tipo: "PREVENTIVO", horasObjetivo: 500 }),
      crearOrden({
        activoId: "act-1",
        tipo: "PREVENTIVO",
        horasObjetivo: 750,
        estatus: "CANCELADA",
      }),
      crearOrden({ activoId: "act-2", tipo: "PREVENTIVO", horasObjetivo: 1000 }),
    ];
    expect(servicioPorHoras(activo, 250, ordenes)).toEqual({
      siguiente: 750,
      faltan: 130,
      vencido: false,
    });
  });

  it("con cero o menos horas por cubrir está vencido", () => {
    expect(servicioPorHoras({ id: "act-1", horasDeUso: 250 }, 250, [])?.vencido).toBe(
      true,
    );
  });

  it("sin horas capturadas o sin intervalo no aplica", () => {
    expect(servicioPorHoras({ id: "act-1" }, 250, [])).toBeNull();
    expect(servicioPorHoras(activo, undefined, [])).toBeNull();
  });
});

describe("indicadores de la pantalla Órdenes", () => {
  const ordenes = [
    crearOrden({ activoId: "act-1", estatus: "EN_PROCESO" }),
    crearOrden({ activoId: "act-1", estatus: "EN_PROCESO" }),
    crearOrden({ activoId: "act-2", estatus: "EN_PROCESO" }),
    crearOrden({ estatus: "EN_PROCESO" }),
    crearOrden({ tipo: "PREVENTIVO", fechaProgramada: "2026-12-07" }),
    crearOrden({ tipo: "PREVENTIVO", fechaProgramada: "2026-12-13" }),
    crearOrden({ tipo: "PREVENTIVO", fechaProgramada: "2026-12-14" }),
    crearOrden({
      tipo: "PREVENTIVO",
      fechaProgramada: "2026-12-10",
      estatus: "CANCELADA",
    }),
    crearOrden({ tipo: "CORRECTIVO", fechaProgramada: "2026-12-10" }),
  ];

  it("equipos en taller: activos distintos con una orden en proceso", () => {
    expect(equiposEnTaller(ordenes)).toBe(2);
  });

  it("preventivos de la semana: del lunes de esta semana al domingo, sin canceladas", () => {
    expect(preventivosDeLaSemana(ordenes, HOY)).toBe(2);
  });

  it("vencidos: las programadas con fecha anterior a hoy", () => {
    expect(ordenesVencidas(ordenes, HOY)).toBe(1);
  });
});
