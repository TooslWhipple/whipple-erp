import { beforeEach, describe, expect, it } from "vitest";

import { configurarContextoDatos, type ContextoDatos } from "../datos/contexto";
import { prepararDatosDePrueba } from "../datos/pruebas";
import { registrarEvento, repoBitacora } from "./bitacora";

beforeEach(() => {
  prepararDatosDePrueba({ sucursalActivaId: null });
});

describe("bitácora", () => {
  it("registrarEvento guarda usuario, sucursal (null con Todas) y momento", async () => {
    await registrarEvento({
      accion: "CONFIGURACION",
      coleccion: "nucleo.configuracion",
      etiqueta: "Configuración",
      descripcion: "Cambió el color de marca",
    });
    const [evento] = await repoBitacora.listar();
    expect(evento).toMatchObject({
      id: "bit-0001",
      accion: "CONFIGURACION",
      coleccion: "nucleo.configuracion",
      usuarioId: "usr-001",
      sucursalId: null,
      creadoEn: "2026-12-07T10:00:00-06:00",
    });
    expect(evento.entidadId).toBeUndefined();
  });

  it("no se filtra por sucursal", async () => {
    const contexto = (sucursalActivaId: string | null): ContextoDatos => ({
      usuarioId: "usr-003",
      sucursalActivaId,
      hoy: "2026-12-07",
      ahora: "2026-12-07T10:00:00-06:00",
    });
    configurarContextoDatos(() => contexto("suc-001"));
    await registrarEvento({
      accion: "PAGO",
      coleccion: "x",
      etiqueta: "X",
      descripcion: "a",
    });
    configurarContextoDatos(() => contexto("suc-002"));
    await registrarEvento({
      accion: "PAGO",
      coleccion: "x",
      etiqueta: "X",
      descripcion: "b",
    });
    const registro = await repoBitacora.listar();
    expect(registro.map((e) => e.sucursalId)).toEqual(["suc-001", "suc-002"]);
  });

  it("no se registra a sí misma", async () => {
    await registrarEvento({
      accion: "ESTADO",
      coleccion: "x",
      etiqueta: "X",
      descripcion: "a",
    });
    const [evento] = await repoBitacora.listar();
    await repoBitacora.eliminar(evento.id);
    expect(await repoBitacora.listar()).toEqual([]);
  });
});
