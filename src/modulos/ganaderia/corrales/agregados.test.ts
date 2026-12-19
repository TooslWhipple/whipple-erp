import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { unCiclo, unaLista, unPesaje } from "../dominio/fixtures";
import type { Corral, ProveedorDeGanado } from "../dominio/tipos";
import {
  cicloElegidoAlCargar,
  expedienteDelCiclo,
  filasDeCiclos,
  indicadoresDeCorrales,
  SIN_PRECIO,
  type DatosDeCorrales,
} from "./agregados";

const HOY = "2026-12-07";
const MOMENTO = "2026-01-01T09:00:00-06:00";

function unCorral(id: string, clave: string): Corral {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    clave,
    capacidad: 200,
    responsableDeTurno: "Héctor Lozano",
  };
}

const PROVEEDOR: ProveedorDeGanado = {
  id: "pga-1",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
  nombre: "Ganadera Los Encinos",
  zona: "NORTE",
  activo: true,
};

const LISTAS = [
  unaLista({ id: "v", tipo: "VENTA", clase: "B", precioPorKilo: 50 }),
  unaLista({ id: "m", tipo: "MAIZ", clase: undefined, precioPorKilo: 3.3 }),
];

/** Un ciclo B que va en el día 60 hoy, en el corral dado. */
function cicloEn(
  id: string,
  corralId: string,
  parcial: Parameters<typeof unCiclo>[0] = {},
) {
  return unCiclo({ id, corralId, inicio: sumarDias(HOY, -60), ...parcial });
}

function datos(parcial: Partial<DatosDeCorrales> = {}): DatosDeCorrales {
  return {
    ciclos: [],
    corrales: [
      unCorral("crl-a", "101-A"),
      unCorral("crl-b", "102-A"),
      unCorral("crl-c", "103-A"),
    ],
    proveedores: [PROVEEDOR],
    pesajes: [],
    consumos: [],
    listas: LISTAS,
    ...parcial,
  };
}

describe("tabla de corrales", () => {
  it("las filas traen el día del ciclo y el margen con su tono, por clave de corral", () => {
    const caro = cicloEn("caro", "crl-b", { precioCompraPorKilo: 70 });
    const barato = cicloEn("barato", "crl-a", { precioCompraPorKilo: 45 });
    const filas = filasDeCiclos(datos({ ciclos: [caro, barato] }), HOY);
    expect(filas.map((f) => f.ciclo.id)).toEqual(["barato", "caro"]);
    expect(filas[0]).toMatchObject({
      dia: 60,
      diaTexto: "día 60 de 198",
      tonoMargen: "verde",
    });
    expect(filas[1].tonoMargen).toBe("ambar");
    expect(filas[0].claseYZona).toBe("B · Norte");
    expect(filas[0].proveedor).toBe("Ganadera Los Encinos");
  });

  it("los indicadores promedian solo abiertos y dejan fuera del margen a los que no tienen precio", () => {
    const abierto = cicloEn("a", "crl-a", { cabezas: 100 });
    const sinPrecio = cicloEn("b", "crl-b", { cabezas: 50, clase: "C" });
    const cerrado = cicloEn("c", "crl-c", { cabezas: 300, estado: "CERRADO" });
    const filas = filasDeCiclos(datos({ ciclos: [abierto, sinPrecio, cerrado] }), HOY);
    expect(filas).toHaveLength(2);
    expect(filas.find((f) => f.ciclo.id === "b")?.margen).toBeUndefined();
    const indicadores = indicadoresDeCorrales(filas);
    expect(indicadores.abiertos).toBe(2);
    expect(indicadores.cabezas).toBe(150);
    expect(indicadores.conPrecio).toBe(1);
    expect(indicadores.margenPromedio).toBe(
      filas.find((f) => f.ciclo.id === "a")?.margen,
    );
  });

  it("sin ciclos los indicadores quedan en cero", () => {
    expect(indicadoresDeCorrales([])).toEqual({
      abiertos: 0,
      cabezas: 0,
      pesoFinalPromedio: 0,
      margenPromedio: 0,
      conPrecio: 0,
    });
    expect(cicloElegidoAlCargar([])).toBeUndefined();
  });

  it("el ciclo elegido al cargar es el primero bajo el objetivo, o el primero", () => {
    const bien = cicloEn("bien", "crl-a", { precioCompraPorKilo: 45 });
    const mal = cicloEn("mal", "crl-b", { precioCompraPorKilo: 70 });
    const peor = cicloEn("peor", "crl-c", { precioCompraPorKilo: 75 });
    expect(
      cicloElegidoAlCargar(filasDeCiclos(datos({ ciclos: [peor, bien, mal] }), HOY)),
    ).toBe("mal");
    expect(cicloElegidoAlCargar(filasDeCiclos(datos({ ciclos: [bien] }), HOY))).toBe(
      "bien",
    );
  });
});

describe("expediente del ciclo", () => {
  const ciclo = cicloEn("cic-1", "crl-a");
  const reimplante = unPesaje({
    id: "r",
    cicloId: "cic-1",
    tipo: "REIMPLANTE",
    dia: 49,
    fecha: sumarDias(ciclo.inicio, 49),
    pesoPromedio: 360,
  });

  it("con reimplante trae «antes» en peso final y margen y la versión v2", () => {
    const expediente = expedienteDelCiclo(
      ciclo,
      datos({ ciclos: [ciclo], pesajes: [reimplante] }),
      HOY,
    );
    expect(expediente.version).toBe(2);
    expect(expediente.titulo).toBe(
      "Corral 101-A · Proyección, reimplante y ciclo contra real",
    );
    const [, , alReimplante, final, margen] = expediente.indicadores;
    expect(alReimplante.valor).toBe("360 kg");
    expect(final.antes).toBeDefined();
    expect(margen.antes).toBeDefined();
    expect(expediente.supuestos.find((s) => s.supuesto === "Versión")?.valor).toContain(
      "v2",
    );
    expect(expediente.sensibilidad).toHaveLength(2);
  });

  it("sin reimplante dice «Pendiente», sin «antes» y v1", () => {
    const expediente = expedienteDelCiclo(ciclo, datos({ ciclos: [ciclo] }), HOY);
    expect(expediente.version).toBe(1);
    expect(expediente.indicadores[2].valor).toBe("Pendiente");
    expect(expediente.indicadores.every((i) => i.antes === undefined)).toBe(true);
    expect(
      expediente.supuestos.find((s) => s.supuesto === "GDP real al reimplante")?.valor,
    ).toBe("Pendiente");
  });

  it("sin precio vigente el margen dice «Sin precio» y no hay sensibilidad ni acciones", () => {
    const expediente = expedienteDelCiclo(
      ciclo,
      datos({ ciclos: [ciclo], pesajes: [reimplante], listas: [] }),
      HOY,
    );
    expect(expediente.indicadores[4].valor).toBe(SIN_PRECIO);
    expect(expediente.indicadores[4].antes).toBeUndefined();
    expect(
      expediente.supuestos.find((s) => s.supuesto === "Precio de venta vigente")?.valor,
    ).toBe(SIN_PRECIO);
    expect(expediente.sensibilidad).toEqual([]);
    expect(expediente.acciones).toEqual([]);
  });

  it("un margen bajo el objetivo trae las tres acciones", () => {
    const caro = cicloEn("cic-1", "crl-a", { precioCompraPorKilo: 70 });
    expect(
      expedienteDelCiclo(caro, datos({ ciclos: [caro] }), HOY).acciones,
    ).toHaveLength(3);
  });
});
