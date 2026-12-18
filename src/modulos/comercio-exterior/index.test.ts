import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { EMBARQUE_ETA_VENCIDA_DEMO_ID } from "./datos/demo";
import { REGLA_ETA_VENCIDA, alertaDeEmbarque, repoEmbarques } from "./index";

const HOY = "2026-12-07";

describe("API pública de comercio-exterior", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("el repositorio del índice trae los embarques de la semilla", async () => {
    expect((await repoEmbarques.listarTodas()).length).toBeGreaterThan(0);
  });

  it("la alerta de ETA vencida del embarque de la semilla sale por el índice", async () => {
    const embarques = await repoEmbarques.listarTodas();
    const embarque = embarques.find((e) => e.id === EMBARQUE_ETA_VENCIDA_DEMO_ID);
    const alerta = embarque ? alertaDeEmbarque(embarque, HOY) : undefined;
    expect(alerta?.regla).toBe(REGLA_ETA_VENCIDA);
  });
});
