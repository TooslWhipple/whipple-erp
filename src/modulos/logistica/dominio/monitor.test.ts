import { describe, expect, it } from "vitest";

import { crearParada, crearRuta, paradasCon } from "./fixtures";
import {
  desfaseDeRuta,
  estadoDeUnidad,
  etaVigente,
  resumenDelDia,
  rutaEnRiesgo,
} from "./monitor";
import type { RutaDeReparto } from "./tipos";

const LLEGADAS = ["10:00", "10:40", "11:20"];

function enCurso(retraso: string): RutaDeReparto {
  return crearRuta({
    id: "rut-riesgo",
    tipo: "REPARTO",
    estado: "EN_CURSO",
    salida: "09:30",
    salidaReal: "09:30",
    unidadId: "uni-0001",
    paradas: [
      crearParada(1, { estado: "ENTREGADA", llegadaReal: retraso }),
      crearParada(2),
      crearParada(3),
    ],
  });
}

describe("desfase, ETA y riesgo", () => {
  it("25 minutos tarde en la última parada resuelta deja la ruta en riesgo y corre la ETA", () => {
    const ruta = enCurso("10:25");
    expect(desfaseDeRuta(ruta, LLEGADAS)).toBe(25);
    expect(rutaEnRiesgo(ruta, LLEGADAS)).toBe(true);
    expect(etaVigente(ruta, LLEGADAS)).toEqual({ "p-2": "11:05", "p-3": "11:45" });
    const vista = estadoDeUnidad(ruta, LLEGADAS);
    expect(vista.clave).toBe("EN_RUTA");
    expect(vista.seguimiento).toEqual({ texto: "ETA 11:05", tono: "ambar" });
  });

  it("con 8 minutos no está en riesgo y va a tiempo", () => {
    const ruta = enCurso("10:08");
    expect(rutaEnRiesgo(ruta, LLEGADAS)).toBe(false);
    expect(estadoDeUnidad(ruta, LLEGADAS).seguimiento).toEqual({
      texto: "A tiempo",
      tono: "verde",
    });
  });

  it("sin paradas resueltas usa la salida real y nunca es negativo", () => {
    const tarde = crearRuta({ estado: "EN_CURSO", salida: "09:00", salidaReal: "09:20" });
    expect(desfaseDeRuta(tarde, LLEGADAS)).toBe(20);
    const temprano = crearRuta({
      estado: "EN_CURSO",
      salida: "09:00",
      salidaReal: "08:50",
    });
    expect(desfaseDeRuta(temprano, LLEGADAS)).toBe(0);
  });

  it("una ruta de visitas nunca está en riesgo", () => {
    expect(rutaEnRiesgo({ ...enCurso("10:40"), tipo: "VISITAS" }, LLEGADAS)).toBe(false);
  });
});

describe("estadoDeUnidad", () => {
  it("sin ruta la unidad está disponible", () => {
    expect(estadoDeUnidad(undefined, []).clave).toBe("DISPONIBLE");
  });

  it("una ruta programada está cargando con «Sale 12:10»", () => {
    const vista = estadoDeUnidad(
      crearRuta({ tipo: "REPARTO", estado: "PROGRAMADA", salida: "12:10" }),
      LLEGADAS,
    );
    expect(vista.clave).toBe("CARGANDO");
    expect(vista.etiqueta).toBe("Cargando en patio · Sale 12:10");
    expect(vista.seguimiento).toEqual({ texto: "Sale 12:10", tono: "azul" });
  });

  it("con una parada en el lugar está entregando", () => {
    const ruta = crearRuta({
      tipo: "REPARTO",
      estado: "EN_CURSO",
      paradas: paradasCon(["ENTREGADA", "EN_CURSO", "PENDIENTE"]),
    });
    expect(estadoDeUnidad(ruta, LLEGADAS).clave).toBe("ENTREGANDO");
  });

  it("con todas las paradas resueltas y sin cerrar está regresando", () => {
    const ruta = crearRuta({
      tipo: "REPARTO",
      estado: "EN_CURSO",
      paradas: paradasCon(["ENTREGADA", "NO_ENTREGADA"]),
    });
    expect(estadoDeUnidad(ruta, LLEGADAS).clave).toBe("REGRESANDO");
  });

  it("una ruta cerrada está terminada", () => {
    const ruta = crearRuta({ tipo: "REPARTO", estado: "INCOMPLETA" });
    expect(estadoDeUnidad(ruta, LLEGADAS).etiqueta).toBe("Ruta terminada");
  });
});

describe("resumenDelDia", () => {
  it("cuenta en operación las programadas y en curso, sin canceladas ni visitas", () => {
    const rutas = [
      enCurso("10:25"),
      crearRuta({ id: "r2", tipo: "REPARTO", estado: "PROGRAMADA" }),
      crearRuta({ id: "r3", tipo: "REPARTO", estado: "COMPLETADA" }),
      crearRuta({ id: "r4", tipo: "REPARTO", estado: "CANCELADA" }),
      crearRuta({ id: "r5", tipo: "VISITAS", estado: "EN_CURSO" }),
    ];
    const resumen = resumenDelDia(rutas, () => LLEGADAS);
    expect(resumen.enOperacion).toBe(2);
    expect(resumen.entregas).toBe(3 + 2 + 2);
    expect(resumen.entregadas).toBe(1);
    expect(resumen.enRiesgo).toEqual(["rut-riesgo"]);
  });
});
