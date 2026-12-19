import { describe, expect, it } from "vitest";

import {
  ETAPAS_DE_SERVICIO,
  type EtapaDeServicio,
  type LineaDeServicio,
  type ServicioContratado,
} from "@/modulos/proyectos";

import {
  CLAVE_FILA_GENERAL,
  META_GENERAL,
  META_POR_LINEA,
  matrizDeEficiencia,
  nombreDeArchivoDeEficiencia,
  puntosDeDelta,
  semanasDeEficiencia,
  tonoDeCelda,
} from "./eficiencia";

/** Jueves: la semana actual empieza el lunes 14 y la anterior el lunes 7. */
const HOY = "2026-12-17";
const LUNES = "2026-12-14";
const LUNES_ANTERIOR = "2026-12-07";

type EtapaParcial = Pick<EtapaDeServicio, "estado" | "fechaPlan" | "fechaReal">;

const FUTURA: EtapaParcial = { estado: "PENDIENTE", fechaPlan: "2027-03-01" };

function servicio(
  id: string,
  zona: string,
  linea: LineaDeServicio,
  etapas: readonly EtapaParcial[],
): ServicioContratado {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: "2026-10-01T09:00:00-06:00",
    actualizadoEn: "2026-10-01T09:00:00-06:00",
    folio: `SRV-2026-${id.slice(-4)}`,
    tipo: "SERVICIO_BAJO_CONTRATO",
    nombre: id,
    clienteId: "cli-0001",
    zona,
    linea,
    responsableId: "usr-007",
    inicio: "2026-10-01",
    fin: "2027-03-01",
    importe: 50_000,
    activoIds: [],
    partidas: [],
    // Las etapas sin dato caen lejos en el futuro: no se programan en la matriz.
    etapas: ETAPAS_DE_SERVICIO.map((etapa, i) => ({
      etapa,
      evidencia: [],
      ...(etapas[i] ?? FUTURA),
    })),
  };
}

const completa = (fechaPlan: string, fechaReal: string): EtapaParcial => ({
  estado: "COMPLETA",
  fechaPlan,
  fechaReal,
});
const pendiente = (fechaPlan: string): EtapaParcial => ({
  estado: "PENDIENTE",
  fechaPlan,
});

describe("eficiencia semanal", () => {
  it("son ocho semanas que terminan en la de hoy, empezando en lunes", () => {
    const semanas = semanasDeEficiencia(HOY);
    expect(semanas).toHaveLength(8);
    expect(semanas[7]).toBe(LUNES);
    expect(semanas[0]).toBe("2026-10-26");
  });

  it("a tiempo si se completa en su fecha plan o antes; un día tarde no cuenta", () => {
    const [norte, general] = matrizDeEficiencia(
      [
        servicio("srv-0001", "Norte", "INSTALACION", [
          completa("2026-12-15", "2026-12-15"),
          completa("2026-12-15", "2026-12-14"),
          completa("2026-12-15", "2026-12-16"),
        ]),
      ],
      "INSTALACION",
      HOY,
    );
    expect(norte.celdas[7]).toMatchObject({ programadas: 3, aTiempo: 2 });
    expect(norte.meta).toBe(META_POR_LINEA.INSTALACION);
    expect(general.clave).toBe(CLAVE_FILA_GENERAL);
    expect(general.meta).toBeNull();
  });

  it("una etapa con fecha plan futura no está programada", () => {
    const [norte] = matrizDeEficiencia(
      [servicio("srv-0001", "Norte", "INSTALACION", [pendiente("2026-12-19")])],
      "GENERAL",
      HOY,
    );
    expect(norte.celdas[7]).toEqual({
      semana: LUNES,
      programadas: 0,
      aTiempo: 0,
      porcentaje: null,
    });
    expect(norte.meta).toBe(META_GENERAL);
  });

  it("la fila General pondera: 2 de 2 y 1 de 3 da 3 de 5, no el promedio", () => {
    const filas = matrizDeEficiencia(
      [
        servicio("srv-0001", "Norte", "MANTENIMIENTO", [
          completa("2026-12-14", "2026-12-14"),
          completa("2026-12-15", "2026-12-15"),
        ]),
        servicio("srv-0002", "Sur", "MANTENIMIENTO", [
          completa("2026-12-14", "2026-12-14"),
          pendiente("2026-12-15"),
          pendiente("2026-12-16"),
        ]),
      ],
      "MANTENIMIENTO",
      HOY,
    );
    expect(filas.map((f) => f.clave)).toEqual(["Norte", "Sur", CLAVE_FILA_GENERAL]);
    expect(filas[2].celdas[7]).toMatchObject({ programadas: 5, aTiempo: 3 });
    expect(filas[2].celdas[7].porcentaje).toBeCloseTo(0.6);
  });

  it("una semana sin programadas da null, y el delta es null si falta alguna", () => {
    const [norte] = matrizDeEficiencia(
      [
        servicio("srv-0001", "Norte", "INSPECCION", [
          completa("2026-12-15", "2026-12-15"),
        ]),
      ],
      "INSPECCION",
      HOY,
    );
    expect(norte.celdas[6].porcentaje).toBeNull();
    expect(norte.celdas[7].porcentaje).toBe(1);
    expect(norte.delta).toBeNull();
  });

  it("el delta es la semana actual menos la anterior", () => {
    const [norte] = matrizDeEficiencia(
      [
        servicio("srv-0001", "Norte", "RENTA_DE_EQUIPO", [
          completa("2026-12-08", "2026-12-08"),
          pendiente("2026-12-09"),
          completa("2026-12-15", "2026-12-15"),
        ]),
      ],
      "RENTA_DE_EQUIPO",
      HOY,
    );
    expect(norte.celdas[6]).toMatchObject({ semana: LUNES_ANTERIOR, porcentaje: 0.5 });
    expect(norte.delta).toBeCloseTo(0.5);
  });

  it("filtra por zona y por línea, y una pestaña sin servicios queda vacía", () => {
    const servicios = [
      servicio("srv-0001", "Norte", "INSTALACION", []),
      servicio("srv-0002", "Sur", "INSTALACION", []),
    ];
    expect(
      matrizDeEficiencia(servicios, "GENERAL", HOY, "Sur").map((f) => f.clave),
    ).toEqual(["Sur", CLAVE_FILA_GENERAL]);
    expect(matrizDeEficiencia(servicios, "INSPECCION", HOY)).toEqual([]);
  });

  it("el tono compara contra la meta", () => {
    expect(tonoDeCelda(0.9, 0.85)).toBe("verde");
    expect(tonoDeCelda(0.85, 0.85)).toBe("verde");
    expect(tonoDeCelda(0.75, 0.85)).toBe("ambar");
    expect(tonoDeCelda(0.74, 0.85)).toBe("rojo");
    expect(tonoDeCelda(null, 0.85)).toBe("neutro");
    expect(tonoDeCelda(0.5, null)).toBe("neutro");
  });

  it("el delta se muestra en puntos con un decimal", () => {
    expect(puntosDeDelta(0.1)).toBe(10);
    expect(puntosDeDelta(-0.0526)).toBe(-5.3);
    expect(puntosDeDelta(1 / 3 - 0.5)).toBe(-16.7);
  });

  it("el nombre del archivo lleva la pestaña y la fecha, sin extensión", () => {
    expect(nombreDeArchivoDeEficiencia("RENTA_DE_EQUIPO", HOY)).toBe(
      "eficiencia-semanal-renta-de-equipo-2026-12-17",
    );
  });
});
