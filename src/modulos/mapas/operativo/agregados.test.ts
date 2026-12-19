import { describe, expect, it } from "vitest";

import { formatMonedaCompacta } from "@/nucleo/formato";

import {
  crearCuentaPorCobrar,
  crearCuentaPorPagar,
  crearProyecto,
  crearUbicacion,
} from "../dominio/fixtures";
import {
  TODAS_LAS_ZONAS,
  idPinZona,
  modeloMapaOperativo,
  zonaDePin,
  type DatosMapaOperativo,
  type FichaObra,
  type PermisosCifras,
} from "./agregados";

const HOY = "2026-07-02";
const CON_PERMISOS: PermisosCifras = { verEjercido: true, verFacturado: true };

/*
 * Tres obras de la matriz: dos en Norte (una rebasada) y una en Poniente, más
 * una base en Poniente. Presupuesto de cada una: $1,000,000.
 */
const proyectos = [
  crearProyecto({ id: "p1", nombre: "Torre Norte", clienteId: "cli-a" }),
  crearProyecto({ id: "p2", nombre: "Nave Norte", clienteId: "cli-b" }),
  crearProyecto({ id: "p3", nombre: "Clínica Poniente", clienteId: "cli-a" }),
];

function datos(parcial: Partial<DatosMapaOperativo> = {}): DatosMapaOperativo {
  return {
    ubicaciones: [
      crearUbicacion({
        id: "u1",
        proyectoId: "p1",
        zona: "Norte",
        coordenadas: { lat: 25.8, lng: -100.3 },
      }),
      crearUbicacion({
        id: "u2",
        proyectoId: "p2",
        zona: "Norte",
        coordenadas: { lat: 25.82, lng: -100.28 },
      }),
      crearUbicacion({
        id: "u3",
        proyectoId: "p3",
        zona: "Poniente",
        coordenadas: { lat: 25.66, lng: -100.4 },
      }),
      crearUbicacion({
        id: "u4",
        tipo: "BASE",
        proyectoId: undefined,
        nombre: "Base",
        zona: "Poniente",
      }),
    ],
    proyectos,
    clientes: [
      { id: "cli-a", nombre: "Cliente A" },
      { id: "cli-b", nombre: "Cliente B" },
    ],
    sucursales: [{ id: "suc-001", nombre: "Matriz Monterrey" }],
    cuentasPorCobrar: [
      crearCuentaPorCobrar({ id: "cxc-1", proyectoId: "p1", total: 300_000 }),
    ],
    cuentasPorPagar: [
      crearCuentaPorPagar({ id: "cxp-1", proyectoId: "p1", total: 400_000 }),
      crearCuentaPorPagar({ id: "cxp-2", proyectoId: "p2", total: 1_250_000 }),
      crearCuentaPorPagar({ id: "cxp-3", proyectoId: "p3", total: 100_000 }),
    ],
    categorias: [],
    hoy: HOY,
    sucursalActivaId: "suc-001",
    ...parcial,
  };
}

describe("modeloMapaOperativo", () => {
  it("al filtrar por zona los indicadores suman solo esa zona", () => {
    const modelo = modeloMapaOperativo(
      datos(),
      { zona: "Poniente" },
      "operacion",
      CON_PERMISOS,
    );
    expect(modelo.zonaVigente).toBe("Poniente");
    expect(modelo.kpis).toMatchObject({
      obras: 1,
      presupuesto: 1_000_000,
      ejercido: 100_000,
      porEjercer: 900_000,
    });
    expect(modelo.kpis.porcentajeEjercido).toBeCloseTo(0.1);
    // La obra de la zona y su base; las bases solo responden al filtro de zona.
    expect(modelo.pines.map((p) => p.id).sort()).toEqual(["u3", "u4"]);
    expect(modelo.pines.find((p) => p.id === "u4")).toMatchObject({
      forma: "rombo",
      tono: "neutro",
    });
  });

  it("la vista Dirección da un pin por zona con su tabla comparativa", () => {
    const modelo = modeloMapaOperativo(
      datos(),
      { zona: TODAS_LAS_ZONAS },
      "direccion",
      CON_PERMISOS,
    );
    expect(modelo.pines.map((p) => p.id).sort()).toEqual([
      idPinZona("Norte"),
      idPinZona("Poniente"),
    ]);
    const norte = modelo.zonas.find((z) => z.zona === "Norte");
    expect(norte).toMatchObject({
      obras: 2,
      presupuesto: 2_000_000,
      semaforo: "POR_VALIDAR",
    });
    expect(modelo.pines.find((p) => p.id === idPinZona("Norte"))?.tono).toBe("morado");
    expect(zonaDePin(idPinZona("Norte"), modelo.zonas)?.zona).toBe("Norte");
    expect(zonaDePin("u1", modelo.zonas)).toBeUndefined();
  });

  it("totalUbicaciones es el conteo de «Todas», con y sin filtro", () => {
    const filtros = [
      { zona: TODAS_LAS_ZONAS },
      { zona: "Poniente" },
      { zona: TODAS_LAS_ZONAS, clienteId: "cli-a" },
      { zona: TODAS_LAS_ZONAS, estado: "PAUSADO" as const },
    ];
    for (const filtro of filtros) {
      const modelo = modeloMapaOperativo(datos(), filtro, "operacion", CON_PERMISOS);
      const todas = modelo.opcionesZona.find((o) => o.valor === TODAS_LAS_ZONAS);
      expect(modelo.totalUbicaciones).toBe(todas?.conteo);
      expect(modelo.totalUbicaciones).toBeGreaterThan(0);
    }
  });

  it("filtra por cliente y estado, y una zona que ya no existe vuelve a todas", () => {
    const modelo = modeloMapaOperativo(
      datos(),
      { zona: "Sur", clienteId: "cli-a" },
      "operacion",
      CON_PERMISOS,
    );
    expect(modelo.zonaVigente).toBe(TODAS_LAS_ZONAS);
    expect(modelo.kpis.obras).toBe(2);
    const enPausa = modeloMapaOperativo(
      datos(),
      { zona: TODAS_LAS_ZONAS, estado: "PAUSADO" },
      "operacion",
      CON_PERMISOS,
    );
    expect(enPausa.kpis.obras).toBe(0);
  });

  it("sin finanzas.cuentas-por-pagar.ver los pines conservan semáforo y porcentaje pero no llevan importes de ejercido", () => {
    const sinEjercido = { verEjercido: false, verFacturado: true };
    const modelo = modeloMapaOperativo(
      datos(),
      { zona: TODAS_LAS_ZONAS },
      "operacion",
      sinEjercido,
    );
    const completo = modeloMapaOperativo(
      datos(),
      { zona: TODAS_LAS_ZONAS },
      "operacion",
      CON_PERMISOS,
    );
    expect(modelo.pines).toEqual(completo.pines);
    const pinNave = modelo.pines.find((p) => p.id === "u2");
    expect(pinNave).toMatchObject({ tono: "morado", valor: "125%" });
    for (const pin of modelo.pines) {
      expect(pin.etiqueta).not.toContain(formatMonedaCompacta(1_250_000));
    }
    const ficha = modelo.fichas.get("u2") as FichaObra;
    expect(ficha).toMatchObject({
      semaforo: "POR_VALIDAR",
      rebasa: true,
      presupuesto: 1_000_000,
      ejercido: null,
      porEjercer: null,
      excedente: null,
      facturado: 0,
    });
    expect(ficha.porcentajeEjercido).toBeCloseTo(1.25);
    expect(modelo.kpis).toMatchObject({ ejercido: null, porEjercer: null });
    expect(modelo.zonas.every((z) => z.ejercido === null && z.excedente === null)).toBe(
      true,
    );
  });

  it("sin finanzas.cuentas-por-cobrar.ver no se ven facturado ni por facturar", () => {
    const modelo = modeloMapaOperativo(datos(), { zona: TODAS_LAS_ZONAS }, "operacion", {
      verEjercido: true,
      verFacturado: false,
    });
    expect(modelo.kpis).toMatchObject({ facturado: null, porFacturar: null });
    expect((modelo.fichas.get("u1") as FichaObra).facturado).toBeNull();
  });

  it("por ejercer del indicador no sale negativo", () => {
    const modelo = modeloMapaOperativo(
      datos(),
      { zona: "Norte" },
      "operacion",
      CON_PERMISOS,
    );
    // Norte: presupuesto 2,000,000 y ejercido 1,650,000; solo la nave: 1,000,000 contra 1,250,000.
    expect(modelo.kpis.porEjercer).toBe(350_000);
    const soloNave = modeloMapaOperativo(
      datos(),
      { zona: "Norte", clienteId: "cli-b" },
      "operacion",
      CON_PERMISOS,
    );
    expect(soloNave.kpis.porEjercer).toBe(0);
    expect(soloNave.kpis.porcentajeEjercido).toBeCloseTo(1.25);
  });

  it("con «Todas» la tabla de zonas nombra la sucursal y no hay zonas sugeridas", () => {
    const modelo = modeloMapaOperativo(
      datos({ sucursalActivaId: null }),
      { zona: TODAS_LAS_ZONAS },
      "direccion",
      CON_PERMISOS,
    );
    expect(modelo.zonas.map((z) => z.clave).sort()).toEqual([
      "suc-001|Norte",
      "suc-001|Poniente",
    ]);
    expect(modelo.zonas[0].sucursal).toBe("Matriz Monterrey");
    expect(modelo.zonasSugeridas).toEqual([]);
  });

  it("lista los proyectos sin ubicar y sugiere las zonas de la sucursal", () => {
    const sinUbicar = crearProyecto({ id: "p4", nombre: "Sin ubicar" });
    const modelo = modeloMapaOperativo(
      datos({ proyectos: [...proyectos, sinUbicar] }),
      { zona: TODAS_LAS_ZONAS },
      "operacion",
      CON_PERMISOS,
    );
    expect(modelo.sinUbicar.map((p) => p.id)).toEqual(["p4"]);
    expect(modelo.zonasSugeridas).toEqual(["Norte", "Poniente"]);
    expect(modelo.opcionesCliente.map((c) => c.etiqueta)).toEqual([
      "Cliente A",
      "Cliente B",
    ]);
  });
});
