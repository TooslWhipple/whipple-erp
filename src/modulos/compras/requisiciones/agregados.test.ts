import { describe, expect, it } from "vitest";

import type { EstadoRequisicion, Requisicion } from "../dominio/tipos";
import { conteoPorEstado, filtrarRequisiciones, kpisRequisiciones } from "./agregados";

const HOY = "2026-12-07";

function requisicion(
  folio: string,
  estado: EstadoRequisicion,
  fecha: string,
  fechaRequerida: string,
  ordenId?: string,
): Requisicion {
  return {
    id: folio,
    folio,
    solicitanteId: "usr-008",
    fecha,
    fechaRequerida,
    partidas: [{ descripcion: "Algo", unidad: "PZA", cantidad: 1 }],
    estado,
    transiciones: [],
    ...(ordenId ? { ordenId } : {}),
    sucursalId: "suc-001",
    creadoEn: `${fecha}T09:00:00`,
    actualizadoEn: `${fecha}T09:00:00`,
  };
}

const REQUISICIONES = [
  requisicion("REQ-2026-0001", "SOLICITADA", "2026-11-20", "2026-11-30"),
  requisicion("REQ-2026-0002", "SOLICITADA", "2026-12-05", "2026-12-20"),
  requisicion("REQ-2026-0003", "APROBADA", "2026-11-25", "2026-12-01"),
  requisicion("REQ-2026-0004", "ORDENADA", "2026-11-10", "2026-11-15", "ord-0001"),
  requisicion("REQ-2026-0005", "BORRADOR", "2026-12-06", "2026-12-10"),
];

describe("agregados de requisiciones", () => {
  it("cuenta por aprobar, aprobadas sin orden y vencidas", () => {
    expect(kpisRequisiciones(REQUISICIONES, HOY)).toEqual({
      porAprobar: 2,
      aprobadasSinOrden: 1,
      vencidas: 2,
    });
  });

  it("cuenta por estado y filtra de la más reciente a la más antigua", () => {
    expect(conteoPorEstado(REQUISICIONES)).toMatchObject({ TODAS: 5, SOLICITADA: 2 });
    expect(
      filtrarRequisiciones(
        REQUISICIONES,
        { estado: "TODAS", soloVencidas: false },
        HOY,
      ).map((r) => r.folio),
    ).toEqual([
      "REQ-2026-0005",
      "REQ-2026-0002",
      "REQ-2026-0003",
      "REQ-2026-0001",
      "REQ-2026-0004",
    ]);
    expect(
      filtrarRequisiciones(
        REQUISICIONES,
        { estado: "TODAS", soloVencidas: true },
        HOY,
      ).map((r) => r.folio),
    ).toEqual(["REQ-2026-0003", "REQ-2026-0001"]);
  });
});
