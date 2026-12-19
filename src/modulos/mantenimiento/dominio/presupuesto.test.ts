import { describe, expect, it } from "vitest";

import { crearAutorizacion, crearOrden } from "./fixtures";
import {
  accionAlCancelar,
  accionAlGuardar,
  accionAlIniciar,
  consumoDelCentro,
  cuentaEnPresupuesto,
  disponibleDe,
  excedenteDeOrden,
  excedenteSobregiro,
  nivelPresupuesto,
  situacionSobregiro,
} from "./presupuesto";
import type { PresupuestoDeMantenimiento } from "./tipos";

const PRESUPUESTO: PresupuestoDeMantenimiento = {
  id: "pmt-1",
  sucursalId: "suc-001",
  creadoEn: "2026-01-01T09:00:00-06:00",
  actualizadoEn: "2026-01-01T09:00:00-06:00",
  centroId: "cmt-1",
  anio: 2026,
  monto: 100,
};

describe("presupuesto de un centro", () => {
  const ordenes = [
    crearOrden({ id: "a", costoEstimado: 50 }),
    crearOrden({ id: "b", costoEstimado: 99, costoReal: 35, estatus: "FINALIZADA" }),
    crearOrden({ id: "c", costoEstimado: 40, estatus: "CANCELADA" }),
    crearOrden({ id: "d", costoEstimado: 70, fechaProgramada: "2025-12-31" }),
    crearOrden({ id: "e", costoEstimado: 70, centroId: "cmt-2" }),
  ];

  it("con presupuesto de 100 y órdenes por 85 el nivel es ALERTA", () => {
    const consumo = consumoDelCentro("cmt-1", 2026, ordenes, []);
    expect(consumo).toBe(85);
    expect(nivelPresupuesto(PRESUPUESTO.monto, consumo)).toBe("ALERTA");
    expect(disponibleDe(PRESUPUESTO.monto, consumo)).toBe(15);
    expect(nivelPresupuesto(100, 79)).toBe("NORMAL");
    expect(nivelPresupuesto(100, 100)).toBe("ALERTA");
    expect(nivelPresupuesto(100, 101)).toBe("SOBREGIRO");
  });

  it("una orden con autorización PENDIENTE, RECHAZADA o CANCELADA no suma al consumo", () => {
    const conPendiente = [...ordenes, crearOrden({ id: "omt-1", costoEstimado: 35 })];
    for (const estado of ["PENDIENTE", "RECHAZADA", "CANCELADA"] as const) {
      const autorizaciones = [crearAutorizacion({ estado })];
      expect(consumoDelCentro("cmt-1", 2026, conPendiente, autorizaciones)).toBe(85);
      expect(cuentaEnPresupuesto(conPendiente[5], autorizaciones)).toBe(false);
    }
    const autorizada = [crearAutorizacion({ estado: "AUTORIZADA" })];
    expect(consumoDelCentro("cmt-1", 2026, conPendiente, autorizada)).toBe(120);
  });

  it("cuenta la autorización más reciente de la orden", () => {
    const orden = crearOrden({ id: "omt-1" });
    const autorizaciones = [
      crearAutorizacion({ id: "aut-1", estado: "RECHAZADA" }),
      crearAutorizacion({
        id: "aut-2",
        folio: "AUT-2026-0002",
        estado: "AUTORIZADA",
        creadoEn: "2026-02-01T09:00:00-06:00",
      }),
    ];
    expect(cuentaEnPresupuesto(orden, autorizaciones)).toBe(true);
  });

  it("una orden que lleva el consumo a 120 queda bloqueada hasta tener autorización", () => {
    const nueva = crearOrden({ id: "omt-1", costoEstimado: 35 });
    const todas = [...ordenes, nueva];
    const excedente = excedenteDeOrden(nueva, todas, [PRESUPUESTO], []);
    expect(excedente).toBe(20);
    expect(accionAlIniciar(excedente, undefined)).toBe("SOLICITAR_Y_BLOQUEAR");
    const pendiente = crearAutorizacion({ importe: excedente });
    expect(accionAlIniciar(excedente, pendiente)).toBe("BLOQUEAR");
    expect(
      excedenteDeOrden(nueva, todas, [PRESUPUESTO], [pendiente]),
      "su propia autorización no cambia el excedente",
    ).toBe(20);
    expect(accionAlIniciar(excedente, { ...pendiente, estado: "RECHAZADA" })).toBe(
      "BLOQUEAR",
    );
    expect(accionAlIniciar(excedente, { ...pendiente, estado: "AUTORIZADA" })).toBe(
      "INICIAR",
    );
  });

  it("sin presupuesto capturado no hay excedente ni bloqueo", () => {
    expect(excedenteSobregiro(crearOrden({ costoEstimado: 1e9 }), undefined, 0)).toBe(0);
    expect(accionAlIniciar(0, undefined)).toBe("INICIAR");
  });
});

describe("situación del sobregiro", () => {
  it("la CANCELADA se trata como RECHAZADA", () => {
    expect(situacionSobregiro(10, crearAutorizacion({ estado: "CANCELADA" }))).toBe(
      "RECHAZADA",
    );
    expect(situacionSobregiro(10, undefined)).toBe("POR_SOLICITAR");
    expect(situacionSobregiro(0, undefined)).toBe("SIN_SOBREGIRO");
    expect(accionAlIniciar(10, crearAutorizacion({ estado: "CANCELADA" }))).toBe(
      "BLOQUEAR",
    );
  });

  it("una RECHAZADA o CANCELADA bloquea aunque la orden ya quepa", () => {
    for (const estado of ["RECHAZADA", "CANCELADA"] as const) {
      expect(accionAlIniciar(0, crearAutorizacion({ estado }))).toBe("BLOQUEAR");
    }
  });
});

describe("autorización al guardar una orden", () => {
  it("sin excedente no hace nada", () => {
    expect(accionAlGuardar(0, undefined, "usr-015")).toBe("NINGUNA");
  });

  it("solicita si no hay autorización o la vigente fue rechazada o cancelada", () => {
    expect(accionAlGuardar(20, undefined, "usr-015")).toBe("SOLICITAR");
    for (const estado of ["RECHAZADA", "CANCELADA"] as const) {
      expect(accionAlGuardar(20, crearAutorizacion({ estado }), "usr-015")).toBe(
        "SOLICITAR",
      );
    }
  });

  it("una PENDIENTE o AUTORIZADA que cubre el excedente basta", () => {
    for (const estado of ["PENDIENTE", "AUTORIZADA"] as const) {
      const vigente = crearAutorizacion({ estado, importe: 20 });
      expect(accionAlGuardar(20, vigente, "usr-001")).toBe("NINGUNA");
      expect(accionAlGuardar(15, vigente, "usr-001")).toBe("NINGUNA");
    }
    expect(
      accionAlGuardar(25, crearAutorizacion({ estado: "AUTORIZADA", importe: 20 }), "x"),
    ).toBe("SOLICITAR");
  });

  it("una PENDIENTE de menor importe la reemplaza solo su solicitante", () => {
    const vigente = crearAutorizacion({ importe: 10 });
    expect(accionAlGuardar(20, vigente, "usr-015")).toBe("REEMPLAZAR");
    expect(accionAlGuardar(20, vigente, "usr-001")).toEqual({
      error: expect.stringMatching(/solo quien lo solicitó/),
    });
  });
});

describe("autorización al cancelar una orden", () => {
  it("la cancela si quien cancela la solicitó; si no, la deja en la bandeja", () => {
    const vigente = crearAutorizacion();
    expect(accionAlCancelar(vigente, "usr-015")).toBe("CANCELAR");
    expect(accionAlCancelar(vigente, "usr-001")).toBe("DEJAR");
    expect(accionAlCancelar(crearAutorizacion({ estado: "AUTORIZADA" }), "usr-015")).toBe(
      "NINGUNA",
    );
    expect(accionAlCancelar(undefined, "usr-015")).toBe("NINGUNA");
  });
});
