import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import { unCiclo, unConsumo } from "../dominio/fixtures";
import type { Corral } from "../dominio/tipos";
import {
  avisoDeAtipicos,
  cicloElegidoAlCargar,
  ciclosDeAlimentacion,
  filasDeCumplimiento,
  serieDeConsumo,
  type DatosDeAlimentacion,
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
    responsableDeTurno: `Responsable de ${clave}`,
  };
}

const CORRALES = [
  unCorral("crl-a", "101-A"),
  unCorral("crl-b", "102-A"),
  unCorral("crl-c", "103-A"),
];

/** Un ciclo en el día `dia` hoy, en el corral dado. */
function enElDia(id: string, corralId: string, dia: number) {
  return unCiclo({ id, corralId, inicio: sumarDias(HOY, -dia) });
}

function consumo(cicloId: string, haceDias: number, kgPorCabeza: number) {
  return unConsumo({
    id: `${cicloId}-${haceDias}`,
    cicloId,
    fecha: sumarDias(HOY, -haceDias),
    kgPorCabeza,
  });
}

function datos(parcial: Partial<DatosDeAlimentacion>): DatosDeAlimentacion {
  return { ciclos: [], corrales: CORRALES, consumos: [], listas: [], ...parcial };
}

describe("consumo contra normal", () => {
  // Ciclo en el día 10: hoy es D10 y los últimos 7 días van de D4 a D10.
  const ciclo = enElDia("cic-1", "crl-a", 10);
  const consumos = [
    consumo("cic-1", 6, 10.2),
    consumo("cic-1", 5, 12),
    consumo("cic-1", 4, 12),
    consumo("cic-1", 2, 9.8),
  ];
  const [elegido] = ciclosDeAlimentacion(datos({ ciclos: [ciclo], consumos }), HOY);

  it("el aviso nombra los días atípicos seguidos y su consumo", () => {
    expect(avisoDeAtipicos(elegido.dias)).toBe(
      "Consumo atípico en D5 y D6: 12 kg por cabeza contra 10 kg de lo normal. ¿Por qué?",
    );
  });

  it("un día atípico va en la serie «atipico» y no en «real», y uno sin registro en ninguna", () => {
    const serie = serieDeConsumo(elegido.dias);
    expect(serie.map((f) => f.dia)).toEqual(["D4", "D5", "D6", "D7", "D8", "D9", "D10"]);
    expect(serie[1]).toEqual({ dia: "D5", normal: 10, atipico: 12 });
    expect(serie[0]).toEqual({ dia: "D4", normal: 10, real: 10.2 });
    expect(serie[3]).toEqual({ dia: "D7", normal: 10 });
  });

  it("sin atípicos no hay aviso", () => {
    const [sinAtipicos] = ciclosDeAlimentacion(
      datos({ ciclos: [ciclo], consumos: [consumo("cic-1", 1, 10.5)] }),
      HOY,
    );
    expect(avisoDeAtipicos(sinAtipicos.dias)).toBeUndefined();
  });

  it("al cargar se elige el primero con días atípicos, o el primero", () => {
    const tranquilo = enElDia("cic-0", "crl-b", 30);
    const otro = enElDia("cic-2", "crl-c", 40);
    const ciclos = ciclosDeAlimentacion(
      datos({ ciclos: [otro, tranquilo, ciclo], consumos }),
      HOY,
    );
    expect(ciclos.map((c) => c.corral)).toEqual(["101-A", "102-A", "103-A"]);
    expect(cicloElegidoAlCargar(ciclos)).toBe("cic-1");
    expect(
      cicloElegidoAlCargar(
        ciclosDeAlimentacion(datos({ ciclos: [otro, tranquilo] }), HOY),
      ),
    ).toBe("cic-0");
  });
});

describe("cumplimiento de cambio de fórmula", () => {
  it("ordena primero los rojos y nombra el cambio", () => {
    const aTiempo = enElDia("a", "crl-a", 30);
    const conCambio = {
      ...aTiempo,
      cambiosDeFase: [
        {
          fase: "DESARROLLO" as const,
          fecha: sumarDias(aTiempo.inicio, 14),
          responsable: "Ana",
        },
      ],
    };
    const ambar = enElDia("b", "crl-b", 16);
    const rojo = enElDia("c", "crl-c", 25);
    const filas = filasDeCumplimiento(
      ciclosDeAlimentacion(datos({ ciclos: [conCambio, ambar, rojo] }), HOY),
      HOY,
    );
    expect(filas.map((f) => [f.corral, f.tono])).toEqual([
      ["103-A", "rojo"],
      ["102-A", "ambar"],
      ["101-A", "verde"],
    ]);
    expect(filas[0]).toMatchObject({
      cambio: "Adaptación → desarrollo",
      etiqueta: "No cambió · resp. turno",
      responsable: "Responsable de 103-A",
    });
  });
});
