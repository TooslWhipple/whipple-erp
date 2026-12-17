import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";

import {
  alertasDeContratosMarco,
  alertasDeLicitaciones,
  alertasDeVenta,
} from "./alertas-venta";
import {
  DIAS_URGENTE_POR_VENCER,
  PORCENTAJE_URGENTE_POR_AGOTARSE,
  avisosDeContrato,
  type ContratoMarco,
} from "./dominio/contratos-marco";
import type { LicitacionDeVenta } from "./dominio/licitaciones-de-venta";

const HOY = "2026-12-07";
const MOMENTO = "2026-12-01T09:00:00-06:00";

function unaLicitacion(
  diasAlCierre: number,
  parcial: Partial<LicitacionDeVenta> = {},
): LicitacionDeVenta {
  return {
    id: "lv-0001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: "LV-2026-0001",
    portalId: "portal-energia",
    convocante: "Operadora costa afuera",
    titulo: "Suministro de tubería",
    origenId: "opo-01",
    detectadaEn: "2026-12-01",
    cierre: sumarDias(HOY, diasAlCierre),
    valoraciones: [{ criterio: "SERVICIOS", puntos: 100 }],
    estado: "POR_VALIDAR",
    prePropuesta: { alcance: "Tubería", partidas: [] },
    ...parcial,
  };
}

function unContrato(parcial: Partial<ContratoMarco> = {}): ContratoMarco {
  return {
    id: "cm-0001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    folio: "CM-2026-0001",
    clienteId: "cli-0001",
    titulo: "Suministro anual",
    vigenciaInicio: "2026-01-01",
    vigenciaFin: "2027-06-30",
    montoMaximo: 100_000,
    partidas: [],
    ...parcial,
  };
}

/** Lo que `alertasDeContratosMarco` recibe de `contratosConConsumo`, con el saldo dado. */
function conSaldo(contrato: ContratoMarco, saldo: number) {
  const consumo = {
    consumido: contrato.montoMaximo - saldo,
    saldo,
    fraccionConsumida: 1 - saldo / contrato.montoMaximo,
    porPartida: [],
  };
  return { contrato, consumo, avisos: avisosDeContrato(contrato, consumo, HOY) };
}

const severidadDeLicitacion = (dias: number, parcial?: Partial<LicitacionDeVenta>) =>
  alertasDeLicitaciones([unaLicitacion(dias, parcial)], HOY).map((a) => a.severidad);

describe("alertas de licitaciones por cerrar", () => {
  it("a 8 días no avisa, a 7 avisa en atención y a 2 urgente", () => {
    expect(severidadDeLicitacion(8)).toEqual([]);
    expect(severidadDeLicitacion(7)).toEqual(["ATENCION"]);
    expect(severidadDeLicitacion(3)).toEqual(["ATENCION"]);
    expect(severidadDeLicitacion(2)).toEqual(["URGENTE"]);
    expect(severidadDeLicitacion(0)).toEqual(["URGENTE"]);
  });

  it("una cerrada hace 3 días sin decidir es urgente y hace 8 no avisa", () => {
    expect(severidadDeLicitacion(-3)).toEqual(["URGENTE"]);
    expect(severidadDeLicitacion(-7)).toEqual(["URGENTE"]);
    expect(severidadDeLicitacion(-8)).toEqual([]);
  });

  it("una validada o descartada nunca avisa", () => {
    expect(severidadDeLicitacion(1, { estado: "VALIDADA" })).toEqual([]);
    expect(severidadDeLicitacion(1, { estado: "DESCARTADA" })).toEqual([]);
  });

  it("lleva id estable, folio, encaje, ruta con ?id=, permiso de ver y no trae sucursal", () => {
    const [alerta] = alertasDeLicitaciones([unaLicitacion(3)], HOY);
    expect(alerta).toMatchObject({
      id: "obra.licitacion-por-cerrar:lv-0001",
      regla: "obra.licitacion-por-cerrar",
      modulo: "obra",
      titulo: "LV-2026-0001 · Suministro de tubería",
      detalle: "Encaje 40 de 100; cierra en 3 días sin decidir.",
      ruta: "/obra/licitaciones-de-venta?id=lv-0001",
      permiso: "obra.licitaciones-de-venta.ver",
      fecha: HOY,
    });
    expect(alerta).not.toHaveProperty("sucursalId");
  });
});

describe("alertas de contratos marco", () => {
  const severidades = (contrato: ContratoMarco, saldo: number) =>
    alertasDeContratosMarco([conSaldo(contrato, saldo)], HOY).map((a) => [
      a.regla,
      a.severidad,
    ]);

  it("a 30 días del fin avisa en atención y a 7 urgente", () => {
    expect(severidades(unContrato({ vigenciaFin: sumarDias(HOY, 30) }), 90_000)).toEqual([
      ["obra.contrato-marco-por-vencer", "ATENCION"],
    ]);
    expect(
      severidades(
        unContrato({ vigenciaFin: sumarDias(HOY, DIAS_URGENTE_POR_VENCER) }),
        90_000,
      ),
    ).toEqual([["obra.contrato-marco-por-vencer", "URGENTE"]]);
  });

  it("con saldo de 20% avisa en atención y con 4% urgente", () => {
    expect(severidades(unContrato(), 20_000)).toEqual([
      ["obra.contrato-marco-por-agotarse", "ATENCION"],
    ]);
    expect(severidades(unContrato(), 4_000)).toEqual([
      ["obra.contrato-marco-por-agotarse", "URGENTE"],
    ]);
    expect(severidades(unContrato(), 100_000 * PORCENTAJE_URGENTE_POR_AGOTARSE)).toEqual([
      ["obra.contrato-marco-por-agotarse", "URGENTE"],
    ]);
  });

  it("un contrato vencido o agotado no avisa", () => {
    expect(severidades(unContrato({ vigenciaFin: sumarDias(HOY, -1) }), 1_000)).toEqual(
      [],
    );
    expect(severidades(unContrato(), 0)).toEqual([]);
  });

  it("lleva la ruta al contrato, el permiso de ver y no trae sucursal", () => {
    const [alerta] = alertasDeContratosMarco([conSaldo(unContrato(), 10_000)], HOY);
    expect(alerta).toMatchObject({
      id: "obra.contrato-marco-por-agotarse:cm-0001",
      ruta: "/obra/contratos-marco?id=cm-0001",
      permiso: "obra.contratos-marco.ver",
      detalle: "Saldo de $10,000.00, 10% del monto máximo.",
    });
    expect(alerta).not.toHaveProperty("sucursalId");
  });
});

describe("alertasDeVenta", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("con la semilla trae la licitación que cierra en 3 días y los avisos de dos contratos", async () => {
    const alertas = await alertasDeVenta();
    expect(alertas.filter((a) => a.regla === "obra.licitacion-por-cerrar")).toHaveLength(
      1,
    );
    expect(
      alertas.filter((a) => a.regla === "obra.contrato-marco-por-vencer"),
    ).toHaveLength(1);
    expect(
      alertas.filter((a) => a.regla === "obra.contrato-marco-por-agotarse"),
    ).toHaveLength(1);
  });
});
