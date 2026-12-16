import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoUbicaciones } from "./repositorios";
import { moverUbicacion, quitarUbicacion, ubicarObra } from "./servicios";

const PUNTO = { lat: 25.7, lng: -100.35 };

describe("servicios de ubicaciones", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("ubica un proyecto sin ubicación con la grafía de una zona existente", async () => {
    const ubicacion = await ubicarObra({
      proyectoId: "proy-0004",
      zona: " norte ",
      coordenadas: PUNTO,
    });
    expect(ubicacion).toMatchObject({
      tipo: "OBRA",
      proyectoId: "proy-0004",
      sucursalId: "suc-001",
      zona: "Norte",
      coordenadas: PUNTO,
    });
    expect((await repoUbicaciones.listar()).some((u) => u.id === ubicacion.id)).toBe(
      true,
    );
  });

  it("ubicar un proyecto que ya tiene ubicación se rechaza con un mensaje claro", async () => {
    await expect(
      ubicarObra({ proyectoId: "proy-0001", zona: "Poniente", coordenadas: PUNTO }),
    ).rejects.toThrow(/ya está en el mapa/);
  });

  it("ubicar con «Todas» se rechaza", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    const intento = ubicarObra({
      proyectoId: "proy-0004",
      zona: "Norte",
      coordenadas: PUNTO,
    });
    await expect(intento).rejects.toBeInstanceOf(ErrorDeNegocio);
    await expect(intento).rejects.toThrow(/Elige una sucursal/);
  });

  it("ubicar un proyecto de otra sucursal se rechaza", async () => {
    await expect(
      ubicarObra({ proyectoId: "proy-0008", zona: "Sur", coordenadas: PUNTO }),
    ).rejects.toThrow(/es de otra sucursal/);
  });

  it("sin zona no se ubica", async () => {
    await expect(
      ubicarObra({ proyectoId: "proy-0004", zona: "   ", coordenadas: PUNTO }),
    ).rejects.toThrow(/Escribe la zona/);
  });

  it("mueve una base y quita una obra, pero no quita una base", async () => {
    const ubicaciones = await repoUbicaciones.listar();
    const base = ubicaciones.find((u) => u.tipo === "BASE");
    const obra = ubicaciones.find((u) => u.tipo === "OBRA");
    if (!base || !obra)
      throw new Error("La semilla debe traer una base y una obra en la matriz.");

    expect((await moverUbicacion(base.id, PUNTO)).coordenadas).toEqual(PUNTO);
    await expect(quitarUbicacion(base.id)).rejects.toThrow(/solo se mueven/);
    await quitarUbicacion(obra.id);
    expect(await repoUbicaciones.obtener(obra.id)).toBeUndefined();
  });

  it("mover o quitar con «Todas» se rechaza", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(moverUbicacion("ubi-0001", PUNTO)).rejects.toThrow(/Elige una sucursal/);
    await expect(quitarUbicacion("ubi-0004")).rejects.toThrow(/Elige una sucursal/);
  });
});
