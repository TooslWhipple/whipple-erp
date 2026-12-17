import { describe, expect, it } from "vitest";

import { distanciaKm } from "@/nucleo/geo";

import { BASE_PRUEBA, crearRuta, paradasCon, puntoAlNorte } from "./fixtures";
import {
  FACTOR_DE_RUTA,
  avanceDeRuta,
  horariosDeRuta,
  kmDeRuta,
  kmRecorridos,
  nombreDeParada,
  ordenarParadas,
  semaforoDeAvance,
  tramosDeRuta,
} from "./rutas";

describe("ordenarParadas", () => {
  it("visita primero la parada más cercana y sigue por cercanía", () => {
    const puntos = [puntoAlNorte("c", 9), puntoAlNorte("a", 2), puntoAlNorte("b", 5)];
    expect(ordenarParadas(BASE_PRUEBA, puntos).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("desempata por id y no muta la entrada", () => {
    const puntos = [puntoAlNorte("z", 3), puntoAlNorte("m", 3)];
    const copia = [...puntos];
    expect(ordenarParadas(BASE_PRUEBA, puntos).map((p) => p.id)).toEqual(["m", "z"]);
    expect(puntos).toEqual(copia);
  });

  it("sin paradas devuelve una lista vacía", () => {
    expect(ordenarParadas(BASE_PRUEBA, [])).toEqual([]);
  });
});

describe("kilómetros", () => {
  it("una sola parada mide el doble de su distancia por el factor", () => {
    const p = puntoAlNorte("a", 4);
    const tramo =
      Math.round(distanciaKm(BASE_PRUEBA, p.coordenadas) * FACTOR_DE_RUTA * 10) / 10;
    expect(kmDeRuta(BASE_PRUEBA, [p])).toBeCloseTo(2 * tramo, 5);
    expect(tramosDeRuta(BASE_PRUEBA, [p]).map((t) => [t.desde, t.hasta])).toEqual([
      [null, "a"],
      ["a", null],
    ]);
  });

  it("sin paradas la ruta mide cero", () => {
    expect(kmDeRuta(BASE_PRUEBA, [])).toBe(0);
  });

  it("lo recorrido más lo que falta suma la ruta", () => {
    const puntos = [puntoAlNorte("a", 2), puntoAlNorte("b", 5), puntoAlNorte("c", 9)];
    const tramos = tramosDeRuta(BASE_PRUEBA, puntos);
    const recorridos = kmRecorridos(BASE_PRUEBA, puntos, new Set(["a", "b"]));
    expect(recorridos).toBeCloseTo(tramos[0].km + tramos[1].km, 5);
    expect(kmRecorridos(BASE_PRUEBA, puntos, new Set())).toBe(0);
    // Una parada resuelta fuera de orden cuenta los tramos hasta ella.
    expect(kmRecorridos(BASE_PRUEBA, puntos, new Set(["b"]))).toBeCloseTo(recorridos, 5);
  });
});

describe("horariosDeRuta", () => {
  it("suma el traslado y 15 minutos de atención entre paradas", () => {
    const puntos = [puntoAlNorte("a", 2), puntoAlNorte("b", 4)];
    const tramos = tramosDeRuta(BASE_PRUEBA, puntos);
    const [primera, segunda] = horariosDeRuta("09:00", BASE_PRUEBA, puntos);
    const aMinutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
    expect(aMinutos(primera)).toBe(9 * 60 + tramos[0].minutos);
    expect(aMinutos(segunda) - aMinutos(primera)).toBe(15 + tramos[1].minutos);
  });
});

describe("avance y semáforo", () => {
  const visitas = (hechas: number, total: number) =>
    crearRuta({
      paradas: paradasCon([
        ...Array<"VISITADA">(hechas).fill("VISITADA"),
        ...Array<"PENDIENTE">(total - hechas).fill("PENDIENTE"),
      ]),
    });

  it("7 de 10 es verde, 5 de 10 ámbar y 3 de 10 rojo", () => {
    expect(avanceDeRuta(visitas(7, 10))).toEqual({ hechas: 7, total: 10, fraccion: 0.7 });
    expect(semaforoDeAvance(visitas(7, 10))).toBe("verde");
    expect(semaforoDeAvance(visitas(5, 10))).toBe("ambar");
    expect(semaforoDeAvance(visitas(3, 10))).toBe("rojo");
  });

  it("una ruta sin señal es roja aunque vaya al 100 %", () => {
    expect(semaforoDeAvance({ ...visitas(10, 10), sinSenal: true })).toBe("rojo");
  });

  it("en reparto cuentan las entregadas y las no entregadas", () => {
    const ruta = crearRuta({
      tipo: "REPARTO",
      paradas: paradasCon(["ENTREGADA", "NO_ENTREGADA", "PENDIENTE", "EN_CURSO"]),
    });
    expect(avanceDeRuta(ruta).hechas).toBe(2);
  });

  it("sin paradas el avance es cero", () => {
    expect(avanceDeRuta(crearRuta({ paradas: [] })).fraccion).toBe(0);
  });
});

describe("nombreDeParada", () => {
  it("usa el nombre del cliente y, si el catálogo no lo trae, su id", () => {
    const nombres = new Map([["cli-001", "Ferretería Tampico"]]);
    expect(nombreDeParada({ clienteId: "cli-001" }, nombres)).toBe("Ferretería Tampico");
    expect(nombreDeParada({ clienteId: "cli-999" }, nombres)).toBe("cli-999");
  });
});
