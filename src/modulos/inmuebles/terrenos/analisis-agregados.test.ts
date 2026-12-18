import { describe, expect, it } from "vitest";

import {
  conteoPorSemaforo,
  filasAnalisisTerreno,
  pinesDeTerrenos,
  poligonosDeGeocercas,
} from "./analisis-agregados";
import { semillaDesarrollos, semillaGeocercas } from "./datos/semillas";

const HOY = "2026-12-17";

describe("análisis de terrenos", () => {
  const desarrollos = semillaDesarrollos(HOY);
  const geocercas = semillaGeocercas(HOY);
  const filas = filasAnalisisTerreno(desarrollos, geocercas);

  it("da una fila por desarrollo, de la más grave a la más leve, cada una con razones", () => {
    expect(filas).toHaveLength(desarrollos.length);
    expect(filas.map((f) => f.analisis.semaforo)).toEqual([
      "ROJO",
      "AMARILLO",
      "VERDE",
      "VERDE",
      "VERDE",
      "VERDE",
    ]);
    for (const fila of filas) expect(fila.analisis.razones.length).toBeGreaterThan(0);
  });

  it("el desarrollo de Monterrey es rojo por la franja federal del río y el de Tlajomulco amarillo", () => {
    const [rojo, amarillo] = filas;
    expect(rojo.desarrollo.ciudad).toBe("Monterrey");
    expect(rojo.analisis.razones).toContain(
      "Dentro de una zona de restricción: Zona federal del río Santa Catarina.",
    );
    expect(amarillo.desarrollo.ciudad).toBe("Tlajomulco de Zúñiga");
    expect(amarillo.analisis.razones).toEqual(["Fuera de toda zona de interés."]);
  });

  it("cuenta los colores y pinta un pin por desarrollo ubicado", () => {
    expect(conteoPorSemaforo(filas)).toEqual({ VERDE: 4, AMARILLO: 1, ROJO: 1 });
    const pines = pinesDeTerrenos(filas);
    expect(pines).toHaveLength(desarrollos.length);
    expect(pines[0]).toMatchObject({
      tono: "rojo",
      etiqueta: filas[0].desarrollo.nombre,
    });
  });

  it("deja fuera del mapa al desarrollo sin ubicación", () => {
    const sinCiudad = { ...desarrollos[0], id: "des-9999", ciudad: "Ciudad Imaginaria" };
    const conUno = filasAnalisisTerreno([sinCiudad], geocercas);
    expect(conUno[0].analisis.semaforo).toBe("AMARILLO");
    expect(pinesDeTerrenos(conUno)).toEqual([]);
  });

  it("una zona por geocerca, en el tono de su tipo", () => {
    const poligonos = poligonosDeGeocercas(geocercas);
    expect(poligonos).toHaveLength(geocercas.length);
    const rio = poligonos.find(
      (p) => p.etiqueta === "Zona federal del río Santa Catarina",
    );
    expect(rio?.tono).toBe("rojo");
  });
});
