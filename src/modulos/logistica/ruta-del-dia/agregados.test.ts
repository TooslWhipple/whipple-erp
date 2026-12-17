import { describe, expect, it } from "vitest";

import { BASE_PRUEBA, crearRuta, paradasCon, puntoAlNorte } from "../dominio/fixtures";
import { resumenDeGasolina } from "../dominio/traslados";
import {
  avanceDeVisitas,
  avisoDeGasolina,
  conPuntoFinal,
  descripcionDeOmitir,
  tarjetasDeEficiencia,
  trasladosDeRuta,
} from "./agregados";

const PARAMETROS = {
  costoPorKm: 2,
  rendimientoKmPorLitro: 11,
  presupuestoGasolinaMes: 1500,
  topeGasolinaMes: 1900,
};

describe("tarjetas de eficiencia", () => {
  it("una ruta de 78.3 km cuesta $156.60 y gasta 7.1 litros", () => {
    const t = tarjetasDeEficiencia({
      kmDeHoy: 30,
      kmDelPlan: 78.3,
      parametros: PARAMETROS,
      ventaDelDia: 0,
    });
    expect(t.costo).toBe(156.6);
    expect(t.litros).toBe(7.1);
    expect(t.textos.km).toBe("30 de 78.3 km");
  });

  it("con 168 minutos de traslado la alerta se enciende y con 100 no", () => {
    const largo = tarjetasDeEficiencia({
      kmDeHoy: 0,
      kmDelPlan: (168 * 28) / 60,
      parametros: PARAMETROS,
      ventaDelDia: 0,
    });
    expect(largo.minutosEnAuto).toBe(168);
    expect(largo.alertaEnAuto).toBe(true);
    const corto = tarjetasDeEficiencia({
      kmDeHoy: 0,
      kmDelPlan: (100 * 28) / 60,
      parametros: PARAMETROS,
      ventaDelDia: 0,
    });
    expect(corto.alertaEnAuto).toBe(false);
  });

  it("sin venta la venta por peso es «—» y con $4,000 sobre $156.60 da unos $25.5", () => {
    expect(
      tarjetasDeEficiencia({
        kmDeHoy: 0,
        kmDelPlan: 78.3,
        parametros: PARAMETROS,
        ventaDelDia: 0,
      }).ventaPorPeso,
    ).toBe("—");
    const t = tarjetasDeEficiencia({
      kmDeHoy: 0,
      kmDelPlan: 78.3,
      parametros: PARAMETROS,
      ventaDelDia: 4000,
    });
    expect(t.ventaPorPeso).toMatch(/25\.5/);
  });
});

describe("trasladosDeRuta", () => {
  it("suma los minutos y los km de sus filas con el regreso a la base", () => {
    const puntos = [puntoAlNorte("p-1", 3), puntoAlNorte("p-2", 7)];
    const t = trasladosDeRuta({
      salida: "09:00",
      base: BASE_PRUEBA,
      puntos,
      nombreDe: (id) => (id === "p-1" ? "Ferretería Norte" : "Aceros del Valle"),
    });
    expect(t.filas.map((f) => [f.desde, f.hasta])).toEqual([
      ["Sucursal", "Ferretería Norte"],
      ["Ferretería Norte", "Aceros del Valle"],
      ["Aceros del Valle", "Sucursal"],
    ]);
    expect(t.minutos).toBe(t.filas.reduce((s, f) => s + f.minutos, 0));
    expect(t.km).toBeCloseTo(
      t.filas.reduce((s, f) => s + f.km, 0),
      5,
    );
    expect(t.total).toMatch(/min · .* km ida y vuelta$/);
    expect(t.filas[2].llegada > t.filas[1].llegada).toBe(true);
  });

  it("sin paradas no hay traslados", () => {
    expect(
      trasladosDeRuta({
        salida: "09:00",
        base: BASE_PRUEBA,
        puntos: [],
        nombreDe: String,
      }).filas,
    ).toEqual([]);
  });
});

describe("avisos y avance", () => {
  it("dice si alcanza con lo que queda del tope", () => {
    const alcanza = resumenDeGasolina({
      gastado: 1210,
      parametros: PARAMETROS,
      kmQueFaltan: 40,
      topeExtra: 0,
    });
    expect(avisoDeGasolina(alcanza)).toMatch(
      /^Te alcanza para tu plan de hoy: te quedan \$690\.00 del tope \(≈ 345 km\)\.$/,
    );
    const noAlcanza = resumenDeGasolina({
      gastado: 1890,
      parametros: PARAMETROS,
      kmQueFaltan: 40,
      topeExtra: 0,
    });
    expect(avisoDeGasolina(noAlcanza)).toMatch(/^No te alcanza/);
  });

  it("cuenta las visitas hechas", () => {
    expect(
      avanceDeVisitas(
        crearRuta({ paradas: paradasCon(["VISITADA", "OMITIDA", "PENDIENTE"]) }),
      ).texto,
    ).toBe("1 de 3 visitas");
  });
});

describe("textos de la parada", () => {
  it("cierra con punto solo si el texto no trae ya un signo de cierre", () => {
    expect(conPuntoFinal("Ferretería Ramos")).toBe("Ferretería Ramos.");
    expect(conPuntoFinal("Gasolineras Express del Norte, S.A. de C.V.")).toBe(
      "Gasolineras Express del Norte, S.A. de C.V.",
    );
    expect(conPuntoFinal("¿Sigue abierto?")).toBe("¿Sigue abierto?");
    expect(conPuntoFinal("Sin espacio final  ")).toBe("Sin espacio final.");
  });

  it("la descripción de «Omitir» no duplica el punto de una razón social", () => {
    expect(descripcionDeOmitir(8, "Gasolineras Express del Norte, S.A. de C.V.")).toBe(
      "Parada 8: Gasolineras Express del Norte, S.A. de C.V. Escribe por qué no la visitas hoy.",
    );
    expect(descripcionDeOmitir(3, "Ferretería Ramos")).toBe(
      "Parada 3: Ferretería Ramos. Escribe por qué no la visitas hoy.",
    );
  });
});
