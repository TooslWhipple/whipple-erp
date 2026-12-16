import { describe, expect, it } from "vitest";

import { ErrorDeNegocio } from "../tipos";

import {
  aplicarDecision,
  autorizacionVigente,
  lineaDeTiempo,
  misSolicitudes,
  nombreTipoAutorizacion,
  pasoActual,
  porResolver,
  puedeCancelar,
  puedeResolver,
} from "./reglas";
import type { Autorizacion } from "./tipos";

const DIRECCION = { permisos: ["x.excepciones.autorizar"] };
const FINANZAS = { permisos: ["x.excepciones.aplicar"] };
const AMBOS = { permisos: ["x.excepciones.autorizar", "x.excepciones.aplicar"] };

function autorizacion(parcial: Partial<Autorizacion> = {}): Autorizacion {
  return {
    id: "aut-0001",
    folio: "AUT-2026-0001",
    creadoEn: "2026-12-07T09:00:00-06:00",
    actualizadoEn: "2026-12-07T09:00:00-06:00",
    sucursalId: "suc-001",
    tipo: "x.excepcion",
    titulo: "Excepción de precio",
    detalle: "Local 12",
    origen: { id: "cot-1", ruta: "/x/cot-1", etiqueta: "Cotización 1" },
    solicitadaPor: "usr-solicita",
    motivo: "Cliente ancla",
    pasos: [
      { permiso: "x.excepciones.autorizar", etiqueta: "Dirección autoriza" },
      { permiso: "x.excepciones.aplicar", etiqueta: "Finanzas aplica" },
    ],
    estado: "PENDIENTE",
    ...parcial,
  };
}

const MOMENTO = "2026-12-07T10:00:00-06:00";

describe("autorizaciones: reglas", () => {
  it("dos pasos autorizados en orden dejan AUTORIZADA", () => {
    const base = autorizacion();
    const primero = aplicarDecision(base, {
      usuarioId: "usr-dir",
      rol: DIRECCION,
      decision: "AUTORIZAR",
      momento: MOMENTO,
    });
    expect(primero.estado).toBe("PENDIENTE");
    expect(pasoActual({ ...base, ...primero })?.etiqueta).toBe("Finanzas aplica");
    const segundo = aplicarDecision(
      { ...base, ...primero },
      { usuarioId: "usr-fin", rol: FINANZAS, decision: "AUTORIZAR", momento: MOMENTO },
    );
    expect(segundo.estado).toBe("AUTORIZADA");
    expect(segundo.pasos.every((p) => p.decision === "AUTORIZAR")).toBe(true);
  });

  it("el solicitante no puede resolver la suya aunque tenga el permiso", () => {
    const a = autorizacion();
    expect(puedeResolver(a, "usr-solicita", AMBOS)).toBe(false);
    expect(() =>
      aplicarDecision(a, {
        usuarioId: "usr-solicita",
        rol: AMBOS,
        decision: "AUTORIZAR",
        momento: MOMENTO,
      }),
    ).toThrow(ErrorDeNegocio);
  });

  it("quien autorizó el primer paso no resuelve el segundo", () => {
    const base = autorizacion();
    const primero = aplicarDecision(base, {
      usuarioId: "usr-dir",
      rol: AMBOS,
      decision: "AUTORIZAR",
      momento: MOMENTO,
    });
    const intermedia = { ...base, ...primero };
    expect(puedeResolver(intermedia, "usr-dir", AMBOS)).toBe(false);
    expect(puedeResolver(intermedia, "usr-otro", AMBOS)).toBe(true);
  });

  it("rechazar sin comentario, sin el permiso del paso o ya resuelta se rechaza", () => {
    const a = autorizacion();
    const rechazar = (comentario?: string) =>
      aplicarDecision(a, {
        usuarioId: "usr-dir",
        rol: DIRECCION,
        decision: "RECHAZAR",
        comentario,
        momento: MOMENTO,
      });
    expect(() => rechazar()).toThrow("comentario");
    expect(() => rechazar("   ")).toThrow("comentario");
    expect(rechazar("Precio fuera de política").estado).toBe("RECHAZADA");
    expect(() =>
      aplicarDecision(a, {
        usuarioId: "usr-fin",
        rol: FINANZAS,
        decision: "AUTORIZAR",
        momento: MOMENTO,
      }),
    ).toThrow("Tu rol no puede resolver");
    expect(() =>
      aplicarDecision(autorizacion({ estado: "AUTORIZADA" }), {
        usuarioId: "usr-dir",
        rol: DIRECCION,
        decision: "AUTORIZAR",
        momento: MOMENTO,
      }),
    ).toThrow("ya está resuelta");
  });

  it("solo el solicitante cancela y solo en PENDIENTE", () => {
    expect(puedeCancelar(autorizacion(), "usr-solicita")).toBe(true);
    expect(puedeCancelar(autorizacion(), "usr-dir")).toBe(false);
    expect(puedeCancelar(autorizacion({ estado: "RECHAZADA" }), "usr-solicita")).toBe(
      false,
    );
  });

  it("la vigente es la más reciente y, si empatan, la de folio mayor", () => {
    const vieja = autorizacion({ id: "a", folio: "AUT-2026-0001" });
    const nueva = autorizacion({
      id: "b",
      folio: "AUT-2026-0002",
      creadoEn: "2026-12-08T09:00:00-06:00",
    });
    const empate = autorizacion({ id: "c", folio: "AUT-2026-0003" });
    expect(autorizacionVigente("x.excepcion", "cot-1", [vieja, nueva])?.id).toBe("b");
    expect(autorizacionVigente("x.excepcion", "cot-1", [vieja, empate])?.id).toBe("c");
    expect(autorizacionVigente("x.excepcion", "otra", [vieja])).toBeUndefined();
  });

  it("filtra lo que una persona tiene por resolver y sus solicitudes pendientes", () => {
    const propia = autorizacion({ id: "a" });
    const ajena = autorizacion({ id: "b", solicitadaPor: "usr-otro" });
    const cerrada = autorizacion({ id: "c", estado: "CANCELADA" });
    const todas = [propia, ajena, cerrada];
    expect(porResolver(todas, "usr-solicita", DIRECCION).map((a) => a.id)).toEqual(["b"]);
    expect(misSolicitudes(todas, "usr-solicita").map((a) => a.id)).toEqual(["a"]);
  });

  it("la línea de tiempo marca el paso actual y los pendientes", () => {
    const base = autorizacion();
    const primero = aplicarDecision(base, {
      usuarioId: "usr-dir",
      rol: DIRECCION,
      decision: "AUTORIZAR",
      comentario: "Va",
      momento: MOMENTO,
    });
    const tiempo = lineaDeTiempo({ ...base, ...primero }, (id) => `Nombre ${id}`);
    expect(tiempo.map((e) => e.situacion)).toEqual(["HECHO", "HECHO", "ACTUAL"]);
    expect(tiempo[1].detalle).toBe("Nombre usr-dir: Va");
  });

  it("nombra un tipo declarado y usa «Autorización» si ninguno lo declara", () => {
    const modulos = [
      {},
      { tiposAutorizacion: { "finanzas.prueba": "Prueba de finanzas" } },
    ];
    expect(nombreTipoAutorizacion("finanzas.prueba", modulos)).toBe("Prueba de finanzas");
    expect(nombreTipoAutorizacion("otro.tipo", modulos)).toBe("Autorización");
  });
});
