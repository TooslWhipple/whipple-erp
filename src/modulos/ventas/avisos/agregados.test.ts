import { describe, expect, it } from "vitest";

import { PLANTILLAS_POR_OMISION, type AvisoWhatsapp } from "../dominio/avisos";
import type { Cotizacion } from "../dominio/tipos";
import {
  avisosDePestana,
  avisosVisibles,
  buscarAvisos,
  conteoPorEstado,
  cotizacionesParaAvisar,
  vistaPreviaDePlantilla,
} from "./agregados";

const HOY = "2026-12-07";

function aviso(id: string, cambios: Partial<AvisoWhatsapp> = {}): AvisoWhatsapp {
  return {
    id,
    sucursalId: "suc-001",
    evento: "PEDIDO_CREADO",
    estado: "BORRADOR",
    origen: { tipo: "PEDIDO", id: `ped-${id}`, folio: `PED-2026-${id}` },
    destinatario: "Constructora del Norte",
    telefono: "81 1234 5678",
    cuerpo: "Hola",
    vendedorId: "usr-010",
    creadoEn: "2026-12-01T10:00:00",
    actualizadoEn: "2026-12-01T10:00:00",
    ...cambios,
  };
}

const AVISOS = [
  aviso("0001"),
  aviso("0002", { vendedorId: "usr-011", destinatario: "Hospital San José" }),
  aviso("0003", { estado: "ENVIADO", enviadoEn: "2026-12-05T11:00:00" }),
  aviso("0004", { estado: "DESCARTADO", actualizadoEn: "2026-12-06T11:00:00" }),
];

function cotizacion(id: string, cambios: Partial<Cotizacion>): Cotizacion {
  return {
    id,
    folio: `COT-${id}`,
    sucursalId: "suc-001",
    vendedorId: "usr-010",
    fecha: "2026-11-20",
    partidas: [],
    tasaIva: 0.16,
    subtotal: 100,
    descuento: 0,
    iva: 16,
    total: 116,
    vigencia: "2026-12-20",
    estado: "ENVIADA",
    creadoEn: "2026-11-20T10:00:00",
    actualizadoEn: "2026-11-20T10:00:00",
    ...cambios,
  };
}

describe("agregados de avisos", () => {
  it("cada pestaña trae los suyos y el conteo por estado coincide", () => {
    expect(
      avisosDePestana(AVISOS, "BORRADORES")
        .map((a) => a.id)
        .sort(),
    ).toEqual(["0001", "0002"]);
    expect(avisosDePestana(AVISOS, "HISTORIAL").map((a) => a.id)).toEqual([
      "0004",
      "0003",
    ]);
    expect(conteoPorEstado(AVISOS)).toEqual({ BORRADOR: 2, ENVIADO: 1, DESCARTADO: 1 });
  });

  it("la búsqueda por folio o por nombre del destinatario recorta", () => {
    expect(buscarAvisos(AVISOS, "ped-2026-0003").map((a) => a.id)).toEqual(["0003"]);
    expect(buscarAvisos(AVISOS, "hospital san jose").map((a) => a.id)).toEqual(["0002"]);
    expect(buscarAvisos(AVISOS, "  ")).toHaveLength(4);
  });

  it("un vendedor ve solo los suyos y quien ve al equipo, todos", () => {
    expect(avisosVisibles(AVISOS, "usr-011", false).map((a) => a.id)).toEqual(["0002"]);
    expect(avisosVisibles(AVISOS, "usr-011", true)).toHaveLength(4);
  });

  it("las cotizaciones elegibles son las enviadas o aceptadas que no han vencido", () => {
    const elegibles = cotizacionesParaAvisar(
      [
        cotizacion("1", { estado: "ENVIADA" }),
        cotizacion("2", { estado: "ACEPTADA", vigencia: "2026-12-10" }),
        cotizacion("3", { estado: "BORRADOR" }),
        cotizacion("4", { estado: "RECHAZADA" }),
        cotizacion("5", { estado: "ENVIADA", vigencia: "2026-12-01" }),
      ],
      HOY,
    );
    expect(elegibles.map((c) => c.id)).toEqual(["2", "1"]);
  });

  it("la vista previa de cada plantilla con datos de ejemplo no deja variables sin reemplazar", () => {
    for (const plantilla of PLANTILLAS_POR_OMISION) {
      expect(vistaPreviaDePlantilla(plantilla.evento, plantilla.cuerpo)).not.toMatch(
        /\{\{/,
      );
    }
  });
});
