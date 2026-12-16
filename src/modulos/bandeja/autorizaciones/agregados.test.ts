import { describe, expect, it } from "vitest";

import type { Autorizacion } from "@/nucleo/autorizaciones";

import { filasDeVista } from "./agregados";
import { esquemaRechazo } from "./esquemas";

function autorizacion(parcial: Partial<Autorizacion>): Autorizacion {
  return {
    id: "aut-0001",
    folio: "AUT-2026-0001",
    creadoEn: "2026-12-07T09:00:00-06:00",
    actualizadoEn: "2026-12-07T09:00:00-06:00",
    sucursalId: "suc-001",
    tipo: "x.y",
    titulo: "T",
    detalle: "D",
    origen: { id: "o", ruta: "/o", etiqueta: "O" },
    solicitadaPor: "usr-otro",
    motivo: "M",
    pasos: [{ permiso: "x.autorizar", etiqueta: "Paso" }],
    estado: "PENDIENTE",
    ...parcial,
  };
}

const ROL = { permisos: ["x.autorizar"] };

const TODAS = [
  autorizacion({ id: "ajena" }),
  autorizacion({ id: "propia", solicitadaPor: "usr-yo" }),
  autorizacion({ id: "otro-permiso", pasos: [{ permiso: "z", etiqueta: "P" }] }),
  autorizacion({
    id: "cerrada",
    estado: "AUTORIZADA",
    creadoEn: "2026-12-08T09:00:00-06:00",
  }),
  autorizacion({ id: "mia-cerrada", solicitadaPor: "usr-yo", estado: "RECHAZADA" }),
];

describe("vistas de autorizaciones", () => {
  it("Por resolver solo trae las que mi rol puede resolver y no solicité yo", () => {
    expect(filasDeVista(TODAS, "POR_RESOLVER", "usr-yo", ROL).map((a) => a.id)).toEqual([
      "ajena",
    ]);
  });

  it("Mis solicitudes trae todas las mías, sin importar su estado", () => {
    expect(
      filasDeVista(TODAS, "MIS_SOLICITUDES", "usr-yo", ROL).map((a) => a.id),
    ).toEqual(["propia", "mia-cerrada"]);
  });

  it("Resueltas trae las que ya no están pendientes, la más reciente primero", () => {
    expect(filasDeVista(TODAS, "RESUELTAS", "usr-yo", ROL).map((a) => a.id)).toEqual([
      "cerrada",
      "mia-cerrada",
    ]);
  });
});

describe("rechazo", () => {
  it("sin comentario no se permite", () => {
    expect(esquemaRechazo.safeParse({ comentario: "   " }).success).toBe(false);
    expect(esquemaRechazo.safeParse({ comentario: "Fuera de política" }).success).toBe(
      true,
    );
  });
});
