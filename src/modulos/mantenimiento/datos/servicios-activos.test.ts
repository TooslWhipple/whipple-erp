import { beforeEach, describe, expect, it } from "vitest";

import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";

import { repoActivos, repoCentros, repoIngresos, repoSedes } from "./repositorios";
import { cancelarOrden } from "./servicios";
import {
  abrirOrdenDeTaller,
  crearActivo,
  crearRecall,
  darSalidaDeTaller,
  diagnosticar,
  ingresarATaller,
  registrarHoras,
  type EntradaActivo,
} from "./servicios-activos";

const HOY = "2026-12-13";

beforeEach(() => {
  prepararDatosDePrueba({
    usuarioId: "usr-015",
    sucursalActivaId: "suc-001",
    hoy: HOY,
    ahora: `${HOY}T10:00:00-06:00`,
  });
});

async function sedesDeLaMatriz() {
  const sedes = await repoSedes.listar();
  const talleres = sedes.filter((s) => s.tipo === "TALLER");
  const almacenes = sedes.filter((s) => s.tipo === "ALMACEN");
  return { taller: talleres[0], almacenes };
}

function entradaActivo(serie: string): EntradaActivo {
  return {
    serie,
    tipoClave: "GEN",
    descripcion: "Generador 60 kVA",
    fechaCompra: "2025-03-01",
    proveedorId: "prv-0001",
  };
}

const ORDEN_DE_TALLER = {
  equipo: "Generador",
  titulo: "Cambio de regulador",
  descripcion: "",
  tipo: "CORRECTIVO" as const,
  categoria: "ELECTRICA" as const,
  fechaProgramada: HOY,
  costoEstimado: 1_000,
};

describe("un activo en el taller", () => {
  it("ingresar uno que ya está en taller se rechaza; la salida pide almacén y no admite una orden abierta", async () => {
    const { taller, almacenes } = await sedesDeLaMatriz();
    const activo = await crearActivo(entradaActivo("GEN-PRUEBA-0001"), almacenes[0].id);
    expect(activo).toMatchObject({ estatus: "DISPONIBLE", zona: almacenes[0].zona });

    await ingresarATaller(activo.id, taller.id, "No arranca");
    await expect(ingresarATaller(activo.id, taller.id, "Otra vez")).rejects.toThrow(
      /ya está en un taller/,
    );
    await expect(abrirOrdenDeTaller(activo.id, ORDEN_DE_TALLER)).rejects.toThrow(
      /Diagnostica/,
    );
    await diagnosticar(activo.id, "Regulador quemado");

    const orden = await abrirOrdenDeTaller(activo.id, ORDEN_DE_TALLER);
    const centro = await repoCentros.obtener(orden.centroId);
    expect(centro).toMatchObject({ tipo: "TALLER", referencia: { id: taller.id } });
    expect((await repoActivos.obtener(activo.id))?.estatus).toBe("EN_TALLER");

    await expect(darSalidaDeTaller(activo.id, almacenes[1].id)).rejects.toThrow(
      /orden abierta/,
    );
    await cancelarOrden(orden.id);
    await expect(darSalidaDeTaller(activo.id, "")).rejects.toThrow(/almacén/);
    await expect(darSalidaDeTaller(activo.id, taller.id)).rejects.toThrow(/almacén/);

    const fuera = await darSalidaDeTaller(activo.id, almacenes[1].id);
    expect(fuera).toMatchObject({
      estatus: "DISPONIBLE",
      zona: almacenes[1].zona,
      ubicacion: { tipo: "ALMACEN", id: almacenes[1].id },
    });
    const ingresos = (await repoIngresos.listar()).filter(
      (i) => i.activoId === activo.id,
    );
    expect(ingresos).toEqual([
      expect.objectContaining({
        ordenId: orden.id,
        fechaSalida: HOY,
        diagnostico: "Regulador quemado",
      }),
    ]);
    expect(fuera.movimientos.map((m) => m.a.id)).toEqual([taller.id, almacenes[1].id]);
  });

  it("la serie no se repite y el horómetro no baja", async () => {
    const { almacenes } = await sedesDeLaMatriz();
    const activo = await crearActivo(entradaActivo("GEN-PRUEBA-0002"), almacenes[0].id);
    await expect(
      crearActivo(entradaActivo("gen-prueba-0002"), almacenes[0].id),
    ).rejects.toThrow(/Ya existe/);
    await registrarHoras(activo.id, 300);
    await expect(registrarHoras(activo.id, 250)).rejects.toThrow(/no baja/);
  });
});

describe("recall", () => {
  it("con afectados en dos sedes y en un cliente crea dos avisos", async () => {
    const { almacenes } = await sedesDeLaMatriz();
    await crearActivo(entradaActivo("TST-0001"), almacenes[0].id);
    await crearActivo(entradaActivo("TST-0002"), almacenes[0].id);
    await crearActivo(entradaActivo("TST-0003"), almacenes[1].id);
    const rentado = await crearActivo(entradaActivo("TST-0004"), almacenes[1].id);
    await repoActivos.actualizar(rentado.id, {
      estatus: "OPERANDO",
      ubicacion: { tipo: "CLIENTE", id: "cli-0001", nombre: "Cliente" },
    });

    const recall = await crearRecall("Válvula defectuosa", { prefijoSerie: "tst-" });
    expect(recall.activoIds).toHaveLength(4);
    expect(recall.avisos.map((a) => a.sedeId)).toEqual([
      almacenes[0].id,
      almacenes[1].id,
    ]);
    const mensajes = await repoMensajes.listar();
    expect(mensajes).toHaveLength(2);
    expect(mensajes.every((m) => m.canal === "WHATSAPP" && m.estado === "ENVIADO")).toBe(
      true,
    );
    expect(mensajes[0].cuerpo).toMatch(/TST-0001, TST-0002/);
    expect(mensajes.map((m) => m.id)).toEqual(recall.avisos.map((a) => a.mensajeId));
  });

  it("sin sucursal elegida o sin afectados se rechaza", async () => {
    await conContextoDatos({ sucursalActivaId: null }, async () => {
      await expect(crearRecall("X", { prefijoSerie: "GEN" })).rejects.toThrow(
        /Elige una sucursal/,
      );
    });
    await expect(crearRecall("X", { prefijoSerie: "NO-EXISTE" })).rejects.toThrow(
      /ningún activo/,
    );
  });
});
