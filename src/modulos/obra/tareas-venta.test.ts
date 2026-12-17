import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoEscaneosDeLicitaciones } from "./datos/repositorios-venta";
import { tareaEscaneoDeLicitaciones, tareasDeVenta } from "./tareas-venta";

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("tarea de escaneo de licitaciones", () => {
  it("es de licitaciones y contratos y se carga desde tareasDeVenta", async () => {
    expect(tareaEscaneoDeLicitaciones).toMatchObject({
      clave: "obra.escaneo-de-licitaciones",
      modulo: "obra",
      solucion: "licitaciones-y-contratos",
    });
    expect(await tareasDeVenta()).toEqual([tareaEscaneoDeLicitaciones]);
  });

  it("escanea una vez por día: la segunda corrida dice que ya se escaneó", async () => {
    const primera = await tareaEscaneoDeLicitaciones.ejecutar("2026-12-07");
    expect(primera).toMatch(
      /^Se revisaron 8 portales: \d licitaci(ón nueva|ones nuevas)\.$/,
    );
    const segunda = await tareaEscaneoDeLicitaciones.ejecutar("2026-12-07");
    expect(segunda).toMatch(/^Ya se escaneó hoy/);
    const deHoy = (await repoEscaneosDeLicitaciones.listarTodas()).filter(
      (e) => e.fecha === "2026-12-07",
    );
    expect(deHoy).toHaveLength(1);
    expect(await tareaEscaneoDeLicitaciones.ejecutar("2026-12-08")).toMatch(
      /^Se revisaron/,
    );
  });
});
