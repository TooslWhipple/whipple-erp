import { describe, expect, it } from "vitest";

import { crearDesarrollo, crearLote } from "./fixtures";
import {
  agruparPorManzana,
  cambiosDeAccion,
  conteoPorEstado,
  errorDeAccion,
  errorDeLotificacion,
  lotesDeLotificacion,
  valorDeLotes,
  type ParametrosLotificacion,
} from "./lotes";

const HOY = "2026-12-07";
const PREVENTA = crearDesarrollo();

const PARAMETROS: ParametrosLotificacion = {
  manzanaInicial: 1,
  manzanas: 2,
  lotesPorManzana: 3,
  superficieM2: 160,
  uso: "HABITACIONAL",
  precio: 800_000,
};

describe("ciclo del lote", () => {
  it("escriturar un lote sin expediente completo se rechaza", () => {
    const vendido = crearLote({
      estado: "VENDIDO",
      expediente: [{ tipo: "ESCRITURA", entregadoEl: HOY }],
    });
    expect(errorDeAccion(vendido, "ESCRITURAR", PREVENTA, HOY)).toMatch(/predial, plano/);
    const completo = crearLote({
      estado: "VENDIDO",
      expediente: [
        { tipo: "ESCRITURA", entregadoEl: HOY },
        { tipo: "PREDIAL", entregadoEl: HOY },
        { tipo: "PLANO", entregadoEl: HOY },
      ],
    });
    expect(errorDeAccion(completo, "ESCRITURAR", PREVENTA, HOY)).toBeNull();
  });

  it("vender exige un apartado vigente", () => {
    expect(errorDeAccion(crearLote(), "VENDER", PREVENTA, HOY)).not.toBeNull();
    const vencido = crearLote({ estado: "APARTADO", apartadoHasta: "2026-12-06" });
    expect(errorDeAccion(vencido, "VENDER", PREVENTA, HOY)).toMatch(/venció/);
    const vigente = crearLote({ estado: "APARTADO", apartadoHasta: HOY });
    expect(errorDeAccion(vigente, "VENDER", PREVENTA, HOY)).toBeNull();
  });

  it("apartar y vender exigen el desarrollo en preventa o abierto", () => {
    const enPermisos = crearDesarrollo({ etapa: "PERMISOS" });
    expect(errorDeAccion(crearLote(), "APARTAR", enPermisos, HOY)).toMatch(/permisos/);
    expect(errorDeAccion(crearLote(), "APARTAR", PREVENTA, HOY)).toBeNull();
  });

  it("liberar un apartado lo deja disponible sin cliente y deja el movimiento", () => {
    const apartado = crearLote({
      estado: "APARTADO",
      clienteId: "cli-0001",
      vendedorId: "usr-010",
      apartadoHasta: "2026-12-01",
    });
    expect(errorDeAccion(apartado, "LIBERAR", PREVENTA, HOY)).toBeNull();
    const cambios = cambiosDeAccion(
      apartado,
      { tipo: "LIBERAR" },
      { usuarioId: "usr-009", momento: `${HOY}T10:00:00-06:00` },
    );
    expect(cambios).toMatchObject({ estado: "DISPONIBLE", clienteId: undefined });
    expect(cambios.historial).toHaveLength(1);
  });
});

describe("lotificación", () => {
  it("lotificar una manzana con un lote vendido o apartado se rechaza", () => {
    for (const estado of ["VENDIDO", "APARTADO"] as const) {
      const lotes = [crearLote({ manzana: 2, numero: 1, clave: "M2-L1", estado })];
      expect(errorDeLotificacion(PARAMETROS, lotes, lotes.length)).toMatch(/M2/);
    }
  });

  it("reemplaza las manzanas que solo tienen lotes disponibles", () => {
    const lotes = [crearLote({ manzana: 1 }), crearLote({ id: "lot-2", manzana: 5 })];
    expect(errorDeLotificacion(PARAMETROS, lotes, 2)).toBeNull();
    const nuevos = lotesDeLotificacion(PREVENTA, PARAMETROS, {
      usuarioId: "usr-009",
      momento: `${HOY}T10:00:00-06:00`,
    });
    expect(nuevos.map((l) => l.clave)).toEqual([
      "M1-L1",
      "M1-L2",
      "M1-L3",
      "M2-L1",
      "M2-L2",
      "M2-L3",
    ]);
    expect(nuevos.every((l) => l.estado === "DISPONIBLE")).toBe(true);
  });

  it("no deja pasar de 300 lotes en la colección ni de 20 por 20", () => {
    expect(errorDeLotificacion(PARAMETROS, [], 295)).toMatch(/300/);
    expect(errorDeLotificacion({ ...PARAMETROS, manzanas: 21 }, [], 0)).toMatch(/20/);
    expect(errorDeLotificacion({ ...PARAMETROS, lotesPorManzana: 21 }, [], 0)).toMatch(
      /20/,
    );
  });
});

describe("agregados", () => {
  it("agrupa por manzana, cuenta por estado y suma lo vendido y por vender", () => {
    const lotes = [
      crearLote({ id: "a", manzana: 2, numero: 2, estado: "VENDIDO" }),
      crearLote({ id: "b", manzana: 1, numero: 1, estado: "APARTADO" }),
      crearLote({ id: "c", manzana: 2, numero: 1, estado: "ESCRITURADO" }),
    ];
    expect(agruparPorManzana(lotes).map((m) => m.lotes.map((l) => l.id))).toEqual([
      ["b"],
      ["c", "a"],
    ]);
    expect(conteoPorEstado(lotes)).toEqual({
      DISPONIBLE: 0,
      APARTADO: 1,
      VENDIDO: 1,
      ESCRITURADO: 1,
    });
    expect(valorDeLotes(lotes)).toEqual({ vendido: 1_600_000, porVender: 800_000 });
  });
});
