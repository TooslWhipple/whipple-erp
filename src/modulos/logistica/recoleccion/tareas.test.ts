import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoRutas } from "../datos/repositorios";
import { SERVICIO_PENDIENTE_DEMO_ID } from "./datos/demo";
import { repoServiciosDeRecoleccion } from "./datos/repositorios";
import { asignarARutaDeReparto, rutasDeLaFecha } from "./datos/rutas";
import { tareaAsignarRecoleccion, tareasDeRecoleccion } from "./tareas";

const HOY = "2026-12-07";

const pendienteDemo = async () =>
  repoServiciosDeRecoleccion.obtener(SERVICIO_PENDIENTE_DEMO_ID);

describe("tarea logistica.asignar-recoleccion", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("se declara para la solución de rutas de recolección", async () => {
    expect(await tareasDeRecoleccion()).toEqual([tareaAsignarRecoleccion]);
    expect(tareaAsignarRecoleccion).toMatchObject({
      clave: "logistica.asignar-recoleccion",
      modulo: "logistica",
      solucion: "rutas-de-recoleccion",
    });
  });

  it("con una ruta del 11 de hoy en la sucursal, el pendiente demo queda asignado a la primera", async () => {
    const [primera] = await rutasDeLaFecha(HOY, "suc-001");
    expect(primera).toBeDefined();
    const resumen = await tareaAsignarRecoleccion.ejecutar(HOY);
    expect(resumen).toBe(`1 servicio asignado a ${primera.folio}`);
    expect(await pendienteDemo()).toMatchObject({
      estado: "ASIGNADO",
      rutaId: primera.id,
    });
  });

  it("sin ruta de hoy el servicio sigue pendiente y el resumen lo dice", async () => {
    for (const ruta of await rutasDeLaFecha(HOY, "suc-001")) {
      await repoRutas.actualizar(ruta.id, { estado: "CANCELADA" });
    }
    expect(await tareaAsignarRecoleccion.ejecutar(HOY)).toBe(
      "sin ruta de hoy: 1 servicio pendiente",
    );
    expect((await pendienteDemo())?.estado).toBe("PENDIENTE");
  });

  it("uno asignado a una ruta abierta no se vuelve a asignar; a una cancelada, se reasigna a la de hoy", async () => {
    const abiertas = await rutasDeLaFecha(HOY, "suc-001");
    const ultima = abiertas[abiertas.length - 1];
    await asignarARutaDeReparto(SERVICIO_PENDIENTE_DEMO_ID, ultima.id, HOY);
    expect(await tareaAsignarRecoleccion.ejecutar(HOY)).toBe("sin servicios por asignar");
    expect((await pendienteDemo())?.rutaId).toBe(ultima.id);

    await repoRutas.actualizar(ultima.id, { estado: "CANCELADA" });
    const [primera] = await rutasDeLaFecha(HOY, "suc-001");
    expect(primera).toBeDefined();
    await tareaAsignarRecoleccion.ejecutar(HOY);
    expect(await pendienteDemo()).toMatchObject({
      estado: "ASIGNADO",
      rutaId: primera.id,
    });
  });

  it("ejecutar la tarea dos veces no duplica nada", async () => {
    const antes = (await repoServiciosDeRecoleccion.listarTodas()).length;
    await tareaAsignarRecoleccion.ejecutar(HOY);
    const despues = await repoServiciosDeRecoleccion.listarTodas();
    expect(await tareaAsignarRecoleccion.ejecutar(HOY)).toBe("sin servicios por asignar");
    expect(await repoServiciosDeRecoleccion.listarTodas()).toEqual(despues);
    expect(despues).toHaveLength(antes);
  });

  it("los pendientes de días futuros no se asignan hoy", async () => {
    await tareaAsignarRecoleccion.ejecutar(HOY);
    const futuros = (await repoServiciosDeRecoleccion.listar()).filter(
      (s) => s.fecha > HOY,
    );
    expect(futuros.length).toBeGreaterThan(0);
    expect(futuros.every((s) => s.estado === "PENDIENTE")).toBe(true);
  });
});
