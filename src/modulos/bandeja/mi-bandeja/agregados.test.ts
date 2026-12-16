import { describe, expect, it } from "vitest";

import type { Alerta } from "@/nucleo/alertas/tipos";
import type { Autorizacion } from "@/nucleo/autorizaciones";

import { bloquesDeBandeja, rutaDeAutorizacion } from "./agregados";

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

function alerta(parcial: Partial<Alerta>): Alerta {
  return {
    id: "a",
    regla: "finanzas.regla",
    etiquetaRegla: "Regla",
    modulo: "finanzas",
    severidad: "URGENTE",
    titulo: "Aviso",
    detalle: "",
    fecha: "2026-12-01",
    ruta: "/finanzas/cuentas-por-cobrar",
    permiso: "finanzas.cuentas-por-cobrar.ver",
    ...parcial,
  };
}

const ROL = { permisos: ["x.autorizar"] };
const TODAS = () => true;

describe("bloques de Mi bandeja", () => {
  const autorizaciones = [
    autorizacion({ id: "por-resolver" }),
    autorizacion({
      id: "mia",
      solicitadaPor: "usr-yo",
      pasos: [{ permiso: "otro", etiqueta: "P" }],
    }),
    autorizacion({ id: "cerrada", estado: "AUTORIZADA" }),
  ];

  it("salen los tres bloques con sus filas", () => {
    const bloques = bloquesDeBandeja({
      autorizaciones,
      alertas: [
        alerta({ id: "u", severidad: "URGENTE" }),
        alerta({ id: "at", severidad: "ATENCION" }),
        alerta({ id: "i", severidad: "INFO" }),
      ],
      usuarioId: "usr-yo",
      rol: ROL,
      esAccesible: TODAS,
    });
    expect(bloques.porResolver.map((a) => a.id)).toEqual(["por-resolver"]);
    expect(bloques.misSolicitudes.map((a) => a.id)).toEqual(["mia"]);
    expect(bloques.alertas.map((a) => a.id)).toEqual(["u", "at"]);
  });

  it("una alerta cuya ruta no es accesible no aparece", () => {
    const bloques = bloquesDeBandeja({
      autorizaciones: [],
      alertas: [alerta({ id: "x", ruta: "/cerrada" }), alerta({ id: "y" })],
      usuarioId: "usr-yo",
      rol: ROL,
      esAccesible: (ruta) => ruta !== "/cerrada",
    });
    expect(bloques.alertas.map((a) => a.id)).toEqual(["y"]);
  });

  it("sin la solución de autorizaciones (lista vacía) solo quedan las alertas", () => {
    const bloques = bloquesDeBandeja({
      autorizaciones: [],
      alertas: [alerta({ id: "u" })],
      usuarioId: "usr-yo",
      rol: ROL,
      esAccesible: TODAS,
    });
    expect(bloques.porResolver).toEqual([]);
    expect(bloques.misSolicitudes).toEqual([]);
    expect(bloques.alertas).toHaveLength(1);
  });

  it("la ruta de una autorización abre su detalle", () => {
    expect(rutaDeAutorizacion({ id: "aut-0003" })).toBe(
      "/bandeja/autorizaciones?id=aut-0003",
    );
  });
});
