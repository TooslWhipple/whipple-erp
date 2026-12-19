import { beforeEach, describe, expect, it } from "vitest";

import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { EntradaServicio } from "./esquemas";
import { repoServicios } from "./repositorio";
import {
  agregarEvidenciaDeEtapa,
  avanzarEtapa,
  crearServicio,
  quitarEvidenciaDeEtapa,
  registrarSurtido,
} from "./servicios";

const HOY = "2026-12-07";

const FOTO: ArchivoAdjunto = {
  id: "arc-1",
  nombre: "foto.jpg",
  tipo: "image/jpeg",
  tamano: 1_000,
  origen: "SUBIDO",
  creadoEn: "2026-12-07T10:00:00-06:00",
};

const ENTRADA: EntradaServicio = {
  nombre: "Renta de generador",
  clienteId: "cli-0001",
  tipo: "ARRENDAMIENTO",
  linea: "RENTA_DE_EQUIPO",
  zona: "Monterrey Norte",
  responsableId: "usr-015",
  inicio: HOY,
  fin: "2027-01-31",
  importe: 120_000,
  activoIds: ["act-0007"],
  partidas: [
    { descripcion: "Generador 60 kVA", requerido: 2 },
    { descripcion: "Cable (m)", requerido: 12.5 },
  ],
};

describe("servicios de escritura", () => {
  beforeEach(() => {
    prepararDatosDePrueba({ hoy: HOY });
  });

  it("crear da folio consecutivo y seis etapas pendientes, con surtido en cero", async () => {
    const folios = (await repoServicios.listarTodas())
      .map((s) => s.folio)
      .filter((f) => f.startsWith("SRV-2026-"))
      .map((f) => Number(f.slice(-4)));
    const creado = await crearServicio(ENTRADA);
    expect(creado.folio).toBe(
      `SRV-2026-${String(Math.max(...folios) + 1).padStart(4, "0")}`,
    );
    expect(creado.sucursalId).toBe("suc-001");
    expect(creado.etapas.map((e) => e.estado)).toEqual(Array(6).fill("PENDIENTE"));
    expect(creado.partidas.map((p) => [p.id, p.surtido])).toEqual([
      ["par-1", 0],
      ["par-2", 0],
    ]);
    const otro = await crearServicio(ENTRADA);
    expect(Number(otro.folio.slice(-4))).toBe(Number(creado.folio.slice(-4)) + 1);
  });

  it("crear valida la entrada con el esquema", async () => {
    await expect(crearServicio({ ...ENTRADA, fin: "2026-12-01" })).rejects.toThrow(
      "El fin no puede ser anterior al inicio.",
    );
  });

  it("avanzar una etapa dos veces la completa con la fecha de hoy y guarda la nota", async () => {
    const { id } = await crearServicio(ENTRADA);
    await avanzarEtapa(id, "CONTRATO");
    const completo = await avanzarEtapa(id, "CONTRATO", "  Firmado por el cliente  ");
    expect(completo.etapas[0]).toMatchObject({
      estado: "COMPLETA",
      fechaReal: HOY,
      nota: "Firmado por el cliente",
    });
  });

  it("no deja avanzar la tercera etapa sin completar la segunda", async () => {
    const { id } = await crearServicio(ENTRADA);
    await avanzarEtapa(id, "CONTRATO");
    await avanzarEtapa(id, "CONTRATO");
    await avanzarEtapa(id, "ORDEN");
    await expect(avanzarEtapa(id, "SITIO")).rejects.toThrow(
      new ErrorDeNegocio("Completa antes la etapa anterior."),
    );
  });

  it("el surtido no pasa de lo requerido y respeta las piezas enteras", async () => {
    const { id } = await crearServicio(ENTRADA);
    await expect(registrarSurtido(id, "par-1", 3)).rejects.toThrow(/no puede pasar/);
    await expect(registrarSurtido(id, "par-1", 1.5)).rejects.toThrow(/piezas enteras/);
    await expect(registrarSurtido(id, "par-1", -1)).rejects.toThrow(/cero o más/);
    const conDecimal = await registrarSurtido(id, "par-2", 7.5);
    expect(conDecimal.partidas[1].surtido).toBe(7.5);
    await expect(registrarSurtido(id, "par-9", 1)).rejects.toThrow(/partida/);
  });

  it("quitar la última evidencia de «Evidencias» completa lanza error", async () => {
    const { id } = await crearServicio(ENTRADA);
    for (const etapa of [
      "CONTRATO",
      "ORDEN",
      "SITIO",
      "INSTALACION",
      "DEVOLUCION",
    ] as const) {
      await avanzarEtapa(id, etapa);
      await avanzarEtapa(id, etapa);
    }
    await avanzarEtapa(id, "EVIDENCIAS");
    await expect(avanzarEtapa(id, "EVIDENCIAS")).rejects.toThrow(
      /al menos una evidencia/,
    );
    await agregarEvidenciaDeEtapa(id, "EVIDENCIAS", FOTO);
    const cerrado = await avanzarEtapa(id, "EVIDENCIAS");
    expect(cerrado.etapas[5].estado).toBe("COMPLETA");
    await expect(quitarEvidenciaDeEtapa(id, "EVIDENCIAS", FOTO.id)).rejects.toThrow(
      /al menos un archivo/,
    );
  });

  it("agregar y quitar evidencia de otra etapa no tiene esa restricción", async () => {
    const { id } = await crearServicio(ENTRADA);
    const con = await agregarEvidenciaDeEtapa(id, "SITIO", FOTO);
    expect(con.etapas[2].evidencia).toEqual([FOTO]);
    const sin = await quitarEvidenciaDeEtapa(id, "SITIO", FOTO.id);
    expect(sin.etapas[2].evidencia).toEqual([]);
  });

  it("un servicio de otra sucursal no se encuentra", async () => {
    await expect(avanzarEtapa("srv-0013", "CONTRATO")).rejects.toThrow(/otra sucursal/);
  });

  it("con «Todas las sucursales» no se escribe", async () => {
    prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: null });
    await expect(crearServicio(ENTRADA)).rejects.toThrow(/sucursal/);
    await expect(avanzarEtapa("srv-0001", "SITIO")).rejects.toThrow(/sucursal/);
  });
});
