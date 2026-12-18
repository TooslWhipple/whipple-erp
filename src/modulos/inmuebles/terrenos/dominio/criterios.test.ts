import { describe, expect, it } from "vitest";

import { CRITERIOS_FINCO, evaluarTerreno, ubicacionDeDesarrollo } from "./criterios";
import type { Geocerca, TipoGeocerca } from "./tipos";

const DESARROLLO = { id: "des-9001", ciudad: "Monterrey" };
const UBICACION = ubicacionDeDesarrollo(DESARROLLO) ?? { lat: 0, lng: 0 };

/** Un cuadro de lado `2 × radio` grados alrededor de la ubicación, desplazado `dLat`. */
function zona(id: string, tipo: TipoGeocerca, radio: number, dLat = 0): Geocerca {
  const { lat, lng } = UBICACION;
  const c = { lat: lat + dLat, lng };
  return {
    id,
    nombre: `Zona ${id}`,
    tipo,
    nota: "Zona de prueba.",
    poligono: [
      { lat: c.lat - radio, lng: c.lng - radio },
      { lat: c.lat - radio, lng: c.lng + radio },
      { lat: c.lat + radio, lng: c.lng + radio },
      { lat: c.lat + radio, lng: c.lng - radio },
      { lat: c.lat - radio, lng: c.lng - radio },
    ],
    creadoEn: "2026-01-01T09:00:00-06:00",
    actualizadoEn: "2026-01-01T09:00:00-06:00",
  };
}

describe("ubicacionDeDesarrollo", () => {
  it("deriva la ubicación de la ciudad sin importar acentos ni mayúsculas", () => {
    const a = ubicacionDeDesarrollo({ id: "des-1", ciudad: "Tlajomulco de Zúñiga" });
    const b = ubicacionDeDesarrollo({ id: "des-1", ciudad: "tlajomulco de zuniga" });
    expect(a).toBeDefined();
    expect(a).toEqual(b);
  });

  it("separa dos desarrollos de la misma ciudad", () => {
    const a = ubicacionDeDesarrollo({ id: "des-1", ciudad: "Zapopan" });
    const b = ubicacionDeDesarrollo({ id: "des-2", ciudad: "Zapopan" });
    expect(a).not.toEqual(b);
  });

  it("no inventa una ubicación para una ciudad desconocida", () => {
    expect(
      ubicacionDeDesarrollo({ id: "des-1", ciudad: "Ciudad Imaginaria" }),
    ).toBeUndefined();
  });
});

describe("evaluarTerreno", () => {
  it("es rojo dentro de una restricción, aunque también esté en zona de interés", () => {
    const analisis = evaluarTerreno(DESARROLLO, [
      zona("interes", "INTERES", 0.2),
      zona("rio", "RESTRICCION", 0.05),
    ]);
    expect(analisis.semaforo).toBe("ROJO");
    expect(analisis.razones[0]).toBe("Dentro de una zona de restricción: Zona rio.");
    expect(analisis.zonas.map((z) => z.id)).toEqual(["interes", "rio"]);
  });

  it("es amarillo fuera de toda zona de interés", () => {
    const analisis = evaluarTerreno(DESARROLLO, [
      zona("lejos", "INTERES", 0.05, 1),
      zona("plusvalia", "PLUSVALIA", 0.05),
    ]);
    expect(analisis.semaforo).toBe("AMARILLO");
    expect(analisis.razones).toEqual([
      "Fuera de toda zona de interés.",
      "En zona de plusvalía: Zona plusvalia.",
    ]);
  });

  it("es verde dentro de una zona de interés y fuera de las restricciones", () => {
    const analisis = evaluarTerreno(DESARROLLO, [
      zona("interes", "INTERES", 0.2),
      zona("rio-lejano", "RESTRICCION", 0.05, 1),
    ]);
    expect(analisis.semaforo).toBe("VERDE");
    expect(analisis.razones).toEqual(["Dentro de la zona de interés Zona interes."]);
    expect(analisis.ubicacion).toEqual(UBICACION);
  });

  it("es amarillo, con su razón, si la ciudad no tiene ubicación", () => {
    const analisis = evaluarTerreno({ id: "des-1", ciudad: "Ciudad Imaginaria" }, [
      zona("interes", "INTERES", 0.2),
    ]);
    expect(analisis.semaforo).toBe("AMARILLO");
    expect(analisis.razones[0]).toContain("Ciudad Imaginaria");
  });

  it("los criterios cubren los tres colores, del más grave al más leve", () => {
    expect(CRITERIOS_FINCO.map((c) => c.semaforo)).toEqual(["ROJO", "AMARILLO", "VERDE"]);
  });
});
