import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoPromociones } from "./repositorios-promociones-y-puntos";
import {
  eliminarPromocion,
  guardarPromocion,
  promocionesVigentesPara,
  type EntradaPromocion,
} from "./servicios-promociones";

const HOY = "2026-12-07";

const ENTRADA: EntradaPromocion = {
  nombre: "Semana del colado",
  descuento: 25,
  tipo: "TODOS",
  origen: "CAMPANA",
  inicio: HOY,
  fin: "2026-12-31",
  departamentos: ["Cementantes y mezclas"],
  sucursales: [],
};

beforeEach(() => {
  prepararDatosDePrueba({ hoy: HOY });
});

describe("alta y edición", () => {
  it("da de alta una válida sin repetidos y un fin vacío queda sin fin", async () => {
    const creada = await guardarPromocion({
      ...ENTRADA,
      departamentos: ["Madera", "Madera"],
      fin: "",
    });
    expect(creada.departamentos).toEqual(["Madera"]);
    expect(creada.fin).toBeUndefined();
  });

  it("rechaza descuento 61 y fin antes del inicio", async () => {
    await expect(guardarPromocion({ ...ENTRADA, descuento: 61 })).rejects.toThrow(/60%/);
    await expect(guardarPromocion({ ...ENTRADA, fin: "2026-12-01" })).rejects.toThrow(
      /anterior/,
    );
  });

  it("la edición cambia el alcance", async () => {
    const creada = await guardarPromocion(ENTRADA);
    const editada = await guardarPromocion(
      { ...ENTRADA, sucursales: ["suc-002"], departamentos: [] },
      creada.id,
    );
    expect(editada).toMatchObject({
      id: creada.id,
      sucursales: ["suc-002"],
      departamentos: [],
    });
  });
});

describe("baja", () => {
  it("una vencida se elimina y una vigente no", async () => {
    const vencida = await guardarPromocion({
      ...ENTRADA,
      inicio: "2026-10-01",
      fin: "2026-10-31",
    });
    await eliminarPromocion(vencida.id);
    expect(await repoPromociones.obtener(vencida.id)).toBeUndefined();

    const vigente = await guardarPromocion(ENTRADA);
    await expect(eliminarPromocion(vigente.id)).rejects.toThrow(/vigente/);
  });
});

describe("probar promoción", () => {
  it("devuelve primero la de mayor descuento para un producto con dos promociones", async () => {
    // Cemento gris: «Cementantes y mezclas», con la de 10% y la de 12% de la semilla.
    const prueba = await promocionesVigentesPara("prod-0001", "suc-001", "CONTADO", HOY);
    expect(prueba.departamento).toBe("Cementantes y mezclas");
    expect(prueba.ganadora?.id).toBe("prom-0003");
    expect(prueba.aplicables.map((p) => p.id)).toEqual(["prom-0003", "prom-0001"]);
  });

  it("dice que ninguna aplica a un departamento sin promociones", async () => {
    const prueba = await promocionesVigentesPara("prod-0012", "suc-001", "CONTADO", HOY);
    expect(prueba.ganadora).toBeUndefined();
    expect(prueba.aplicables).toEqual([]);
  });
});
