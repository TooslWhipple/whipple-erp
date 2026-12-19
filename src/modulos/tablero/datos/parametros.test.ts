import { beforeEach, describe, expect, it } from "vitest";

import { restablecerDatos } from "@/nucleo/datos/almacen";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  VENTA_MINIMA_POR_OMISION,
  guardarParametrosDeTablero,
  parametrosDeTablero,
  repoParametrosDeTablero,
} from "./parametros";

describe("parámetros del tablero", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("la siembra deja una sola fila con 180,000", async () => {
    const filas = await repoParametrosDeTablero.listarTodas();
    expect(filas).toHaveLength(1);
    expect(filas[0].id).toBe("ptb-0001");
    expect(VENTA_MINIMA_POR_OMISION).toBe(180_000);
    expect((await parametrosDeTablero()).ventaMinimaFuncional).toBe(180_000);
  });

  it("en modo vacío la fila existe y guardar la actualiza", async () => {
    restablecerDatos("vacio");
    expect((await parametrosDeTablero()).ventaMinimaFuncional).toBe(180_000);
    await guardarParametrosDeTablero({ ventaMinimaFuncional: 150_000 });
    expect((await parametrosDeTablero()).ventaMinimaFuncional).toBe(150_000);
    expect(await repoParametrosDeTablero.listarTodas()).toHaveLength(1);
  });

  it("guardar 200,000 la actualiza y la colección sigue con una fila", async () => {
    const guardada = await guardarParametrosDeTablero({ ventaMinimaFuncional: 200_000 });
    expect(guardada.id).toBe("ptb-0001");
    expect((await parametrosDeTablero()).ventaMinimaFuncional).toBe(200_000);
    expect(await repoParametrosDeTablero.listarTodas()).toHaveLength(1);
  });

  it("guardar cero, un negativo o un texto lanza error", async () => {
    for (const ventaMinimaFuncional of [0, -1, Number("doscientos mil")]) {
      await expect(
        guardarParametrosDeTablero({ ventaMinimaFuncional }),
        String(ventaMinimaFuncional),
      ).rejects.toThrow(ErrorDeNegocio);
    }
    expect((await parametrosDeTablero()).ventaMinimaFuncional).toBe(180_000);
  });
});
