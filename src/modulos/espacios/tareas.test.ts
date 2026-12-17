import { beforeEach, describe, expect, it } from "vitest";

import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoContratosDeOficina } from "./datos/repositorios";
import { terminarContratoDeOficina } from "./datos/servicios";
import { tareaMensualidadesDeOficinas, tareasDeEspacios } from "./tareas";

const HOY = "2026-12-07";

async function mensualidadesDe(contratoId: string) {
  return (await repoCuentasPorCobrar.listarTodas()).filter(
    (cuenta) =>
      cuenta.origen === "RENTA" && cuenta.origenId?.startsWith(`${contratoId}:`),
  );
}

describe("tarea de mensualidades de oficinas", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("se declara con su clave y su solución, y es la única de espacios", () => {
    expect(tareaMensualidadesDeOficinas).toMatchObject({
      clave: "espacios.mensualidades-de-oficinas",
      modulo: "espacios",
      solucion: "alta-de-espacio",
    });
    expect(tareasDeEspacios()).toEqual([tareaMensualidadesDeOficinas]);
  });

  it("emite la mensualidad del contrato vigente de una oficina y no la repite", async () => {
    expect(await tareaMensualidadesDeOficinas.ejecutar(HOY)).toBe(
      "2 mensualidades emitidas, 0 recargos",
    );
    const [mensualidad] = await mensualidadesDe("cof-0001");
    expect(mensualidad).toMatchObject({
      clienteId: "cli-0002",
      sucursalId: "suc-001",
      fechaEmision: "2026-12-06",
      fechaVencimiento: "2026-12-11",
      subtotal: 14_500,
      descripcion: "Mensualidad dic 2026 · Corporativo Monterrey · Oficina 102",
    });
    expect(mensualidad.folio).toMatch(/^REN-2026-\d{4}$/);
    expect(await tareaMensualidadesDeOficinas.ejecutar(HOY)).toBe(
      "0 mensualidades emitidas, 0 recargos",
    );
    expect(await mensualidadesDe("cof-0001")).toHaveLength(1);
  });

  it("no emite por un contrato terminado", async () => {
    await terminarContratoDeOficina("cof-0002");
    expect(await tareaMensualidadesDeOficinas.ejecutar(HOY)).toBe(
      "1 mensualidad emitida, 0 recargos",
    );
    expect(await mensualidadesDe("cof-0002")).toEqual([]);
    expect((await repoContratosDeOficina.obtener("cof-0002"))?.estado).toBe("TERMINADO");
  });
});
