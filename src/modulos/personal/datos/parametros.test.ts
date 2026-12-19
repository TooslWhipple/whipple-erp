import { beforeEach, describe, expect, it } from "vitest";

import { restablecerDatos } from "@/nucleo/datos/almacen";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { guardarParametrosDePersonal, parametrosDePersonal } from "./parametros";
import { repoEmpleados } from "./repositorios";

describe("parámetros de personal", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("en modo vacío existe la fila con 0.32 y no hay empleados", async () => {
    restablecerDatos("vacio");
    expect((await parametrosDePersonal()).cargasSociales).toBe(0.32);
    expect(await repoEmpleados.listarTodas()).toEqual([]);
  });

  it("lo guardado se lee de vuelta", async () => {
    await guardarParametrosDePersonal({ cargasSociales: 0.35 });
    expect((await parametrosDePersonal()).cargasSociales).toBe(0.35);
  });

  it("acepta 0 y 1 y rechaza 1.2 y −0.1", async () => {
    await expect(guardarParametrosDePersonal({ cargasSociales: 1.2 })).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(guardarParametrosDePersonal({ cargasSociales: -0.1 })).rejects.toThrow(
      ErrorDeNegocio,
    );
    await guardarParametrosDePersonal({ cargasSociales: 0 });
    expect((await parametrosDePersonal()).cargasSociales).toBe(0);
    await guardarParametrosDePersonal({ cargasSociales: 1 });
    expect((await parametrosDePersonal()).cargasSociales).toBe(1);
  });
});
