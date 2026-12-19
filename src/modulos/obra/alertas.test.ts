import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { adaptarAlertasObra, alertasDeObraActiva } from "./alertas";

const HOY = "2026-12-13";

const PROYECTO_AMBAR = {
  id: "pry-0001",
  clave: "PRY-1",
  nombre: "Torre",
  sucursalId: "suc-001",
};
const PROYECTO_ROJO = {
  id: "pry-0002",
  clave: "PRY-2",
  nombre: "Nave",
  sucursalId: "suc-002",
};

describe("alertas de obra", () => {
  it("dos proyectos, uno AMBAR y otro ROJO, dan alertas con ids distintos", () => {
    const alertas = [
      ...adaptarAlertasObra(
        PROYECTO_AMBAR,
        [{ id: "spi", tipo: "SPI", nivel: "AMBAR", texto: "Más lento" }],
        HOY,
      ),
      ...adaptarAlertasObra(
        PROYECTO_ROJO,
        [{ id: "spi", tipo: "SPI", nivel: "ROJO", texto: "Mucho más lento" }],
        HOY,
      ),
    ];
    expect(alertas.map((a) => [a.id, a.severidad, a.ruta, a.sucursalId])).toEqual([
      ["obra.alerta-de-obra:pry-0001:spi", "ATENCION", "/obra/pry-0001", "suc-001"],
      ["obra.alerta-de-obra:pry-0002:spi", "URGENTE", "/obra/pry-0002", "suc-002"],
    ]);
    expect(alertas[0]).toMatchObject({ fecha: HOY, permiso: "obra.control.ver" });
  });
});

describe("alertasDeObraActiva con los datos de demostración", () => {
  beforeEach(() => {
    prepararDatosDePrueba({ sucursalActivaId: null });
  });

  it("cada alerta lleva a un proyecto y ningún id se repite", async () => {
    const alertas = await alertasDeObraActiva();
    expect(new Set(alertas.map((a) => a.id)).size).toBe(alertas.length);
    for (const alerta of alertas) {
      expect(alerta.ruta).toMatch(/^\/obra\/proy-/);
    }
  });
});
