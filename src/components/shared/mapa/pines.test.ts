import { describe, expect, it } from "vitest";

import { TRAZO_TONO, armarPines, dashArrayDe, tonoMasGrave, type PinMapa } from "./pines";
import { FONDO_TONO, type TonoChip } from "../status-chip";

function pin(id: string, lat: number, extra: Partial<PinMapa> = {}): PinMapa {
  return {
    id,
    coordenadas: { lat, lng: -100.31 },
    etiqueta: `Obra ${id}`,
    tono: "verde",
    ...extra,
  };
}

/** Tres pines a unos 100 metros entre sí y uno lejano. */
const PINES: PinMapa[] = [
  pin("a", 25.67, { tono: "ambar", valor: "40%" }),
  pin("b", 25.6709, { tono: "rojo" }),
  pin("c", 25.6718, { tono: "verde" }),
  pin("d", 20.67, { tono: "morado", valor: "120%", tamano: "lg", forma: "rombo" }),
];

describe("armarPines", () => {
  it("un grupo de tres puntos da un pin de grupo con el texto «3» y el tono del peor", () => {
    const contenido = armarPines(PINES, 8);
    const grupo = contenido.find((c) => c.esGrupo);
    expect(grupo).toBeDefined();
    expect(grupo?.texto).toBe("3");
    expect(grupo?.tono).toBe("rojo");
    expect(grupo?.forma).toBe("circulo");
    expect(grupo?.pinId).toBeUndefined();
    expect(grupo?.puntos).toHaveLength(3);
  });

  it("un pin suelto conserva su forma, tamaño, tono y valor", () => {
    const suelto = armarPines(PINES, 8).find((c) => !c.esGrupo);
    expect(suelto).toMatchObject({
      pinId: "d",
      forma: "rombo",
      tamano: "lg",
      tono: "morado",
      texto: "120%",
      titulo: "Obra d",
    });
  });

  it("sin forma ni tamaño, el pin es un círculo mediano sin texto", () => {
    const [suelto] = armarPines([pin("x", 25)], 10);
    expect(suelto).toMatchObject({ forma: "circulo", tamano: "md", texto: "" });
  });

  it("al acercar se separan y el elegido lleva el aro", () => {
    const contenido = armarPines(PINES, 18, "b");
    expect(contenido.every((c) => !c.esGrupo)).toBe(true);
    expect(contenido.filter((c) => c.seleccionado).map((c) => c.pinId)).toEqual(["b"]);
  });

  it("un grupo que contiene al elegido también lleva el aro", () => {
    const grupo = armarPines(PINES, 8, "c").find((c) => c.esGrupo);
    expect(grupo?.seleccionado).toBe(true);
  });

  it("sin agrupar, cada pin va suelto aunque se encimen", () => {
    const encimados = [pin("a", 25), pin("b", 25)];
    expect(armarPines(encimados, 3, null, false)).toHaveLength(2);
  });
});

describe("tonoMasGrave", () => {
  it("sigue el orden morado, rojo, ámbar, azul, verde y neutro", () => {
    expect(tonoMasGrave(["verde", "azul"])).toBe("azul");
    expect(tonoMasGrave(["neutro", "ambar", "rojo"])).toBe("rojo");
    expect(tonoMasGrave(["rojo", "morado"])).toBe("morado");
    expect(tonoMasGrave([])).toBe("neutro");
  });
});

describe("trayectos", () => {
  it("TRAZO_TONO da una clase stroke- para cada tono", () => {
    const tonos = Object.keys(FONDO_TONO) as TonoChip[];
    for (const tono of tonos) {
      expect(TRAZO_TONO[tono]).toMatch(/^stroke-[a-z-]+$/);
    }
  });

  it("dashArrayDe es discontinuo solo si es punteado", () => {
    expect(dashArrayDe(true)).toMatch(/^\d+ \d+$/);
    expect(dashArrayDe(false)).toBeUndefined();
    expect(dashArrayDe(undefined)).toBeUndefined();
  });
});
