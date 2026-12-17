import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoMovimientosDePuntos } from "./datos/repositorios-promociones-y-puntos";
import { tareaCaducidadDePuntos, tareasComerciales } from "./tareas-comercial";

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("tarea de caducidad de puntos", () => {
  it("es del programa de puntos y se carga desde tareasComerciales", async () => {
    expect(tareaCaducidadDePuntos).toMatchObject({
      clave: "ventas.caducidad-de-puntos",
      modulo: "ventas",
      solucion: "programa-de-puntos",
    });
    expect(await tareasComerciales()).toEqual([tareaCaducidadDePuntos]);
  });

  it("devuelve el resumen de lo que caducó", async () => {
    expect(await tareaCaducidadDePuntos.ejecutar("2026-12-07")).toBe(
      "Sin lotes vencidos con saldo.",
    );
    await repoMovimientosDePuntos.crear({
      clienteId: "cli-0011",
      tipo: "ACUMULAR",
      puntos: 12,
      anioDeLote: 2025,
      fecha: "2025-09-01",
      referencia: "Ventas de 2025",
    });
    expect(await tareaCaducidadDePuntos.ejecutar("2026-12-07")).toBe("1 lote caducado.");
  });
});
