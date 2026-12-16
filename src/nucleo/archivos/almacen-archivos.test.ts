import { beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorDeNegocio } from "../tipos";

import {
  eliminarArchivo,
  guardarArchivo,
  urlDeArchivo,
  vaciarArchivos,
} from "./almacen-archivos";

function archivo(nombre: string, tipo: string, contenido = "x"): File {
  return new File([contenido], nombre, { type: tipo });
}

beforeEach(async () => {
  await vaciarArchivos();
  vi.stubGlobal("URL", {
    createObjectURL: () => "blob:prueba",
    revokeObjectURL: () => undefined,
  });
});

describe("almacén de archivos", () => {
  it("guarda, lee y elimina un archivo", async () => {
    const adjunto = await guardarArchivo(archivo("guia.pdf", "application/pdf"));
    expect(adjunto.origen).toBe("SUBIDO");
    expect(adjunto.nombre).toBe("guia.pdf");
    expect(await urlDeArchivo(adjunto)).toBe("blob:prueba");

    await eliminarArchivo(adjunto.id);
    await expect(urlDeArchivo(adjunto)).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("da un id distinto a cada archivo", async () => {
    const a = await guardarArchivo(archivo("a.png", "image/png"));
    const b = await guardarArchivo(archivo("a.png", "image/png"));
    expect(a.id).not.toBe(b.id);
  });

  it("urlDeArchivo de un id inexistente lanza ErrorDeNegocio", async () => {
    await expect(
      urlDeArchivo({
        id: "no-existe",
        nombre: "x.png",
        tipo: "image/png",
        tamano: 1,
        origen: "SUBIDO",
        creadoEn: "2026-12-07T10:00:00-06:00",
      }),
    ).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("urlDeArchivo devuelve la ruta de un archivo de catálogo", async () => {
    expect(
      await urlDeArchivo({
        id: "foto-vacio-01",
        nombre: "Local",
        tipo: "image/webp",
        tamano: 1,
        origen: "CATALOGO",
        ruta: "/demo/fotos/vacio/01.webp",
        creadoEn: "2026-01-01T00:00:00-06:00",
      }),
    ).toBe("/demo/fotos/vacio/01.webp");
  });

  it("guardarArchivo rechaza un tipo no permitido", async () => {
    await expect(guardarArchivo(archivo("a.gif", "image/gif"))).rejects.toBeInstanceOf(
      ErrorDeNegocio,
    );
  });

  it("vaciarArchivos deja el almacén vacío", async () => {
    const adjunto = await guardarArchivo(archivo("a.png", "image/png"));
    await vaciarArchivos();
    await expect(urlDeArchivo(adjunto)).rejects.toBeInstanceOf(ErrorDeNegocio);
  });
});
