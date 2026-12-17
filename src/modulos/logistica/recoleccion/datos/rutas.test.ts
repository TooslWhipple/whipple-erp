import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import type { DatosNuevos } from "@/nucleo/tipos";

import { repoRutas } from "../../datos/repositorios";
import { crearRuta } from "../../dominio/fixtures";
import type { RutaDeReparto } from "../../dominio/tipos";
import { crearServicio } from "../dominio/fixtures";
import { SERVICIO_PENDIENTE_DEMO_ID } from "./demo";
import { repoServiciosDeRecoleccion } from "./repositorios";
import {
  asignarARutaDeReparto,
  esReasignable,
  estaAbierta,
  etiquetaDeRuta,
  fechaDeAsignacion,
  llegadasDelDia,
  rutaDeServicio,
  rutasDeLaFecha,
} from "./rutas";

/** Un día sin rutas sembradas: las de la prueba son las únicas. */
const DIA = "2026-12-20";
const HOY = "2026-12-07";

/** Ruta de reparto programada del `DIA` en la Matriz, sin paradas. */
function nuevaRuta(parcial: Partial<DatosNuevos<RutaDeReparto>>): Promise<RutaDeReparto> {
  return repoRutas.crear({
    folio: "RUT-2026-9000",
    tipo: "REPARTO",
    fecha: DIA,
    nombre: "Reparto de prueba",
    estado: "PROGRAMADA",
    salida: "09:00",
    paradas: [],
    ...parcial,
  });
}

describe("rutas para la recolección", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("rutasDeLaFecha da las de reparto abiertas del día y sucursal, por folio", async () => {
    const b = await nuevaRuta({ folio: "RUT-2026-9002" });
    const a = await nuevaRuta({ folio: "RUT-2026-9001", estado: "EN_CURSO" });
    await nuevaRuta({ folio: "RUT-2026-9003", tipo: "VISITAS" });
    await nuevaRuta({ folio: "RUT-2026-9004", estado: "CANCELADA" });
    await nuevaRuta({ folio: "RUT-2026-9005", estado: "COMPLETADA" });
    await nuevaRuta({ folio: "RUT-2026-9006", estado: "INCOMPLETA" });
    await nuevaRuta({ folio: "RUT-2026-9007", sucursalId: "suc-002" });
    await nuevaRuta({ folio: "RUT-2026-9008", fecha: "2026-12-21" });
    expect((await rutasDeLaFecha(DIA, "suc-001")).map((r) => r.id)).toEqual([a.id, b.id]);
  });

  it("estaAbierta es la misma regla: reparto programada o en curso", () => {
    expect(estaAbierta(crearRuta({ tipo: "REPARTO", estado: "PROGRAMADA" }))).toBe(true);
    expect(estaAbierta(crearRuta({ tipo: "REPARTO", estado: "EN_CURSO" }))).toBe(true);
    expect(estaAbierta(crearRuta({ tipo: "VISITAS", estado: "PROGRAMADA" }))).toBe(false);
    expect(estaAbierta(crearRuta({ tipo: "REPARTO", estado: "CANCELADA" }))).toBe(false);
    expect(estaAbierta(undefined)).toBe(false);
  });

  it("un servicio asignado a una ruta abierta no se reasigna; a una cancelada, cerrada o de un día anterior sí", () => {
    const asignado = crearServicio({ estado: "ASIGNADO", rutaId: "rut-1" });
    const abierta = crearRuta({ tipo: "REPARTO", fecha: HOY });
    expect(esReasignable(crearServicio(), undefined, HOY)).toBe(true);
    expect(esReasignable(asignado, abierta, HOY)).toBe(false);
    expect(esReasignable(asignado, { ...abierta, estado: "CANCELADA" }, HOY)).toBe(true);
    expect(esReasignable(asignado, { ...abierta, estado: "COMPLETADA" }, HOY)).toBe(true);
    expect(esReasignable(asignado, { ...abierta, fecha: "2026-12-06" }, HOY)).toBe(true);
    expect(esReasignable(asignado, undefined, HOY)).toBe(true);
    expect(esReasignable(crearServicio({ estado: "EN_CAMINO" }), undefined, HOY)).toBe(
      false,
    );
  });

  it("asignar a una ruta fuera de la lista del día del servicio se rechaza", async () => {
    const otraSucursal = await nuevaRuta({ fecha: HOY, sucursalId: "suc-002" });
    await expect(
      asignarARutaDeReparto(SERVICIO_PENDIENTE_DEMO_ID, otraSucursal.id, HOY),
    ).rejects.toThrow(/programada o en curso/);
    const deOtroDia = await nuevaRuta({});
    await expect(
      asignarARutaDeReparto(SERVICIO_PENDIENTE_DEMO_ID, deOtroDia.id, HOY),
    ).rejects.toThrow(/programada o en curso/);
  });

  it("asigna a una ruta del día y no reasigna mientras siga abierta; cancelada, sí", async () => {
    const primera = await nuevaRuta({ fecha: HOY, folio: "RUT-2026-9101" });
    const segunda = await nuevaRuta({ fecha: HOY, folio: "RUT-2026-9102" });
    const asignado = await asignarARutaDeReparto(
      SERVICIO_PENDIENTE_DEMO_ID,
      primera.id,
      HOY,
    );
    expect(asignado).toMatchObject({ estado: "ASIGNADO", rutaId: primera.id });
    await expect(
      asignarARutaDeReparto(SERVICIO_PENDIENTE_DEMO_ID, segunda.id, HOY),
    ).rejects.toThrow(/ruta abierta/);
    await repoRutas.actualizar(primera.id, { estado: "CANCELADA" });
    expect(
      (await asignarARutaDeReparto(SERVICIO_PENDIENTE_DEMO_ID, segunda.id, HOY)).rutaId,
    ).toBe(segunda.id);
  });

  it("un servicio de fecha futura se asigna a las rutas de su fecha", async () => {
    const servicio = await repoServiciosDeRecoleccion.actualizar(
      SERVICIO_PENDIENTE_DEMO_ID,
      {
        fecha: DIA,
      },
    );
    expect(fechaDeAsignacion(servicio, HOY)).toBe(DIA);
    expect(fechaDeAsignacion({ fecha: "2026-12-01" }, HOY)).toBe(HOY);
    const delDia = await nuevaRuta({});
    expect((await asignarARutaDeReparto(servicio.id, delDia.id, HOY)).rutaId).toBe(
      delDia.id,
    );
  });

  it("rutaDeServicio devuelve la ruta o undefined; etiquetaDeRuta, el folio", async () => {
    const ruta = await nuevaRuta({ folio: "RUT-2026-9201" });
    expect((await rutaDeServicio(ruta.id))?.id).toBe(ruta.id);
    expect(await rutaDeServicio("rut-9999")).toBeUndefined();
    expect(await rutaDeServicio(undefined)).toBeUndefined();
    expect(etiquetaDeRuta(ruta)).toBe("RUT-2026-9201");
  });

  it("llegadasDelDia da hora solo a los servicios de cada ruta", () => {
    const r1 = crearRuta({ id: "rut-a", tipo: "REPARTO", salida: "08:00" });
    const r2 = crearRuta({ id: "rut-b", tipo: "REPARTO", salida: "10:00" });
    const servicios = [
      crearServicio({
        id: "s1",
        clienteId: "cli-0002",
        estado: "ASIGNADO",
        rutaId: "rut-a",
      }),
      crearServicio({
        id: "s2",
        clienteId: "cli-0005",
        estado: "ASIGNADO",
        rutaId: "rut-a",
      }),
      crearServicio({
        id: "s3",
        clienteId: "cli-0012",
        estado: "EN_CAMINO",
        rutaId: "rut-b",
      }),
      crearServicio({ id: "s4", clienteId: "cli-0014" }),
    ];
    const llegadas = llegadasDelDia(servicios, [r1, r2]);
    expect([...llegadas.keys()].sort()).toEqual(["s1", "s2", "s3"]);
    expect(llegadas.get("s3")).toMatchObject({
      orden: 1,
      hora: expect.stringMatching(/^1\d:\d\d$/),
    });
    expect([llegadas.get("s1")?.orden, llegadas.get("s2")?.orden].sort()).toEqual([1, 2]);
  });
});
