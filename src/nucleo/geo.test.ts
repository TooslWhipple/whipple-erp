import { describe, expect, it } from "vitest";

import {
  agruparPuntos,
  coordenadasCercanas,
  distanciaKm,
  limitesDe,
  puntoEnPoligono,
  radioAgrupacionGrados,
  type PuntoMapa,
} from "./geo";

/** Unos 100 metros de latitud. */
const CIEN_METROS = 0.0009;

const MONTERREY = { lat: 25.67, lng: -100.31 };

function punto(id: string, lat: number, lng: number): PuntoMapa {
  return { id, coordenadas: { lat, lng } };
}

describe("radioAgrupacionGrados", () => {
  it("se reduce a la mitad con cada nivel de zoom", () => {
    expect(radioAgrupacionGrados(6)).toBeCloseTo(radioAgrupacionGrados(5) / 2);
  });
});

describe("agruparPuntos", () => {
  const cercanos = [
    punto("a", MONTERREY.lat, MONTERREY.lng),
    punto("b", MONTERREY.lat + CIEN_METROS, MONTERREY.lng),
  ];

  it("dos puntos a 100 metros se agrupan con zoom bajo", () => {
    const grupos = agruparPuntos(cercanos, 8);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].puntos.map((p) => p.id)).toEqual(["a", "b"]);
    expect(grupos[0].id).toBe("a");
    expect(grupos[0].centro.lat).toBeCloseTo(MONTERREY.lat + CIEN_METROS / 2);
  });

  it("dos puntos a 100 metros se separan con zoom alto", () => {
    const grupos = agruparPuntos(cercanos, 18);
    expect(grupos).toHaveLength(2);
    expect(grupos.every((g) => g.puntos.length === 1)).toBe(true);
  });

  it("deja solos a los puntos lejanos y no depende del orden de entrada", () => {
    const lejano = punto("c", 20.67, -103.35);
    const grupos = agruparPuntos([lejano, ...cercanos], 8);
    expect(grupos.map((g) => g.puntos.length)).toEqual([2, 1]);
  });

  it("sin puntos no hay grupos", () => {
    expect(agruparPuntos([], 10)).toEqual([]);
  });
});

describe("coordenadasCercanas", () => {
  it("desplaza entre 0.012 y 0.07 grados", () => {
    for (let i = 0; i < 200; i++) {
      const c = coordenadasCercanas(MONTERREY, `ubi-${i}`);
      const d = Math.hypot(c.lat - MONTERREY.lat, c.lng - MONTERREY.lng);
      expect(d).toBeGreaterThanOrEqual(0.012 - 1e-5);
      expect(d).toBeLessThanOrEqual(0.07 + 1e-5);
    }
  });

  it("repite con la misma semilla y cambia con otra", () => {
    expect(coordenadasCercanas(MONTERREY, "proy-001")).toEqual(
      coordenadasCercanas(MONTERREY, "proy-001"),
    );
    expect(coordenadasCercanas(MONTERREY, "proy-001")).not.toEqual(
      coordenadasCercanas(MONTERREY, "proy-002"),
    );
  });
});

describe("limitesDe", () => {
  it("de una lista vacía es null", () => {
    expect(limitesDe([])).toBeNull();
  });

  it("encierra todos los puntos", () => {
    expect(
      limitesDe([punto("a", 25, -100), punto("b", 20, -103), punto("c", 22, -101)]),
    ).toEqual([
      { lat: 20, lng: -103 },
      { lat: 25, lng: -100 },
    ]);
  });
});

describe("distanciaKm", () => {
  const GUADALAJARA = { lat: 20.67, lng: -103.35 };

  it("de Monterrey a Guadalajara da unos 637 km en línea recta", () => {
    const km = distanciaKm(MONTERREY, GUADALAJARA);
    expect(km).toBeGreaterThan(630);
    expect(km).toBeLessThan(645);
  });

  it("de un punto a sí mismo es cero y es simétrica", () => {
    expect(distanciaKm(MONTERREY, MONTERREY)).toBe(0);
    expect(distanciaKm(MONTERREY, GUADALAJARA)).toBe(distanciaKm(GUADALAJARA, MONTERREY));
  });

  it("entre puntos antípodas da un número finito cercano a 20 000 km", () => {
    const km = distanciaKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 });
    expect(Number.isFinite(km)).toBe(true);
    expect(km).toBeCloseTo(Math.PI * 6371, 0);
  });
});

describe("puntoEnPoligono", () => {
  const cuadro = [
    { lat: 0, lng: 0 },
    { lat: 0, lng: 10 },
    { lat: 10, lng: 10 },
    { lat: 10, lng: 0 },
  ];

  it("reconoce un punto dentro", () => {
    expect(puntoEnPoligono({ lat: 5, lng: 5 }, cuadro)).toBe(true);
  });

  it("reconoce un punto fuera", () => {
    expect(puntoEnPoligono({ lat: 15, lng: 5 }, cuadro)).toBe(false);
    expect(puntoEnPoligono({ lat: 5, lng: -1 }, cuadro)).toBe(false);
  });

  it("distingue los puntos pegados al borde por dentro y por fuera", () => {
    expect(puntoEnPoligono({ lat: 5, lng: 9.999 }, cuadro)).toBe(true);
    expect(puntoEnPoligono({ lat: 5, lng: 10.001 }, cuadro)).toBe(false);
    expect(puntoEnPoligono({ lat: 0.001, lng: 5 }, cuadro)).toBe(true);
    expect(puntoEnPoligono({ lat: -0.001, lng: 5 }, cuadro)).toBe(false);
  });

  it("da lo mismo con el anillo cerrado que abierto", () => {
    const cerrado = [...cuadro, cuadro[0]];
    expect(puntoEnPoligono({ lat: 5, lng: 5 }, cerrado)).toBe(true);
    expect(puntoEnPoligono({ lat: 15, lng: 5 }, cerrado)).toBe(false);
  });

  it("respeta la muesca de un polígono cóncavo", () => {
    // Una «U»: el hueco central (lat 5 a 10, lng 4 a 6) queda fuera.
    const u = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 10 },
      { lat: 10, lng: 10 },
      { lat: 10, lng: 6 },
      { lat: 5, lng: 6 },
      { lat: 5, lng: 4 },
      { lat: 10, lng: 4 },
      { lat: 10, lng: 0 },
    ];
    expect(puntoEnPoligono({ lat: 8, lng: 5 }, u)).toBe(false);
    expect(puntoEnPoligono({ lat: 8, lng: 2 }, u)).toBe(true);
    expect(puntoEnPoligono({ lat: 8, lng: 8 }, u)).toBe(true);
    expect(puntoEnPoligono({ lat: 2, lng: 5 }, u)).toBe(true);
  });

  it("no encierra nada con menos de tres vértices", () => {
    expect(puntoEnPoligono({ lat: 0, lng: 0 }, cuadro.slice(0, 2))).toBe(false);
  });
});
