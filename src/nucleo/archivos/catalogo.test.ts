import { describe, expect, it } from "vitest";

import { errorDeArchivo, fotosDeCatalogo } from "./catalogo";

const MB = 1024 * 1024;

describe("fotosDeCatalogo", () => {
  it("la misma semilla da las mismas fotos", () => {
    expect(fotosDeCatalogo("local-alimentos", "loc-001", 2)).toEqual(
      fotosDeCatalogo("local-alimentos", "loc-001", 2),
    );
  });

  it("no repite fotos y respeta el tope de disponibles", () => {
    const fotos = fotosDeCatalogo("mantenimiento-clima", "ot-7", 10);
    expect(fotos).toHaveLength(2);
    expect(new Set(fotos.map((f) => f.id)).size).toBe(2);
  });

  it("devuelve cero fotos con una cantidad no positiva", () => {
    expect(fotosDeCatalogo("local-moda", "x", 0)).toEqual([]);
    expect(fotosDeCatalogo("local-moda", "x", -3)).toEqual([]);
  });

  it("entrega adjuntos de catálogo con su ruta y un id estable", () => {
    const [foto] = fotosDeCatalogo("local-vacio", "a", 1);
    expect(foto.origen).toBe("CATALOGO");
    expect(foto.tipo).toBe("image/webp");
    expect(foto.id).toMatch(/^foto-vacio-0[1-4]$/);
    expect(foto.ruta).toBe(`/demo/fotos/vacio/${foto.id.slice(-2)}.webp`);
    expect(foto.tamano).toBeGreaterThan(0);
  });

  it("semillas distintas pueden elegir fotos distintas", () => {
    const ids = new Set(
      ["a", "b", "c", "d", "e", "f"].map(
        (s) => fotosDeCatalogo("local-salud", s, 1)[0].id,
      ),
    );
    expect(ids.size).toBeGreaterThan(1);
  });
});

describe("errorDeArchivo", () => {
  it("acepta un PDF de 1 MB y una imagen", () => {
    expect(errorDeArchivo({ type: "application/pdf", size: MB })).toBeNull();
    expect(errorDeArchivo({ type: "image/png", size: 100 })).toBeNull();
  });

  it("rechaza un GIF", () => {
    expect(errorDeArchivo({ type: "image/gif", size: 100 })).toMatch(/imágenes/);
  });

  it("rechaza un archivo de 5 MB y acepta uno de exactamente 4 MB", () => {
    expect(errorDeArchivo({ type: "image/jpeg", size: 5 * MB })).toMatch(/4 MB/);
    expect(errorDeArchivo({ type: "image/jpeg", size: 4 * MB })).toBeNull();
  });
});
