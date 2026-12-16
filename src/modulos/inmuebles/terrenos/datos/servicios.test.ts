import { beforeEach, describe, expect, it } from "vitest";

import { repoBitacora } from "@/nucleo/auditoria/bitacora";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoDesarrollos, repoLotes } from "./repositorios";
import {
  crearDesarrollo,
  entregarDocumentoLote,
  lotificar,
  moverEtapa,
  operarLote,
} from "./servicios";

/** «Desarrollo Residencial Norte»: en preventa, en la matriz, con 84 lotes. */
const RESIDENCIAL_NORTE = "des-0001";

beforeEach(() => prepararDatosDePrueba());

async function disponible() {
  const lote = (await repoLotes.listar()).find(
    (l) => l.desarrolloId === RESIDENCIAL_NORTE && l.estado === "DISPONIBLE",
  );
  if (!lote) throw new Error("La semilla debe traer lotes disponibles en la matriz.");
  return lote;
}

describe("ciclo de un lote", () => {
  it("se aparta, se vende y, con el expediente completo, se escritura", async () => {
    const lote = await disponible();
    await operarLote(lote.id, {
      tipo: "APARTAR",
      apartado: {
        clienteId: "cli-0001",
        vendedorId: "usr-010",
        apartadoHasta: "2026-12-20",
      },
    });
    await operarLote(lote.id, { tipo: "VENDER" });
    await expect(operarLote(lote.id, { tipo: "ESCRITURAR" })).rejects.toThrow(
      ErrorDeNegocio,
    );
    for (const tipo of ["ESCRITURA", "PREDIAL", "PLANO"] as const) {
      await entregarDocumentoLote(lote.id, tipo);
    }
    const escriturado = await operarLote(lote.id, { tipo: "ESCRITURAR" });
    expect(escriturado).toMatchObject({ estado: "ESCRITURADO", clienteId: "cli-0001" });
    expect(escriturado.historial.slice(-3).map((m) => m.estado)).toEqual([
      "APARTADO",
      "VENDIDO",
      "ESCRITURADO",
    ]);
    const eventos = (await repoBitacora.listarTodas()).filter(
      (e) => e.accion === "ESTADO" && e.entidadId === lote.id,
    );
    expect(eventos).toHaveLength(3);
  });

  it("apartar exige el desarrollo en preventa o abierto y una vigencia que no haya pasado", async () => {
    const lote = await disponible();
    await expect(
      operarLote(lote.id, {
        tipo: "APARTAR",
        apartado: {
          clienteId: "cli-0001",
          vendedorId: "usr-010",
          apartadoHasta: "2026-12-01",
        },
      }),
    ).rejects.toThrow(/vencer/);
    await moverEtapa(RESIDENCIAL_NORTE, -1);
    await expect(
      operarLote(lote.id, {
        tipo: "APARTAR",
        apartado: {
          clienteId: "cli-0001",
          vendedorId: "usr-010",
          apartadoHasta: "2026-12-20",
        },
      }),
    ).rejects.toThrow(/construcción/);
  });
});

describe("desarrollos y lotificación", () => {
  it("un desarrollo nuevo nace en prospección y avanza de etapa sin reiniciar su avance", async () => {
    const desarrollo = await crearDesarrollo({
      nombre: "Lomas de prueba",
      ciudad: "Monterrey",
      inicio: "2026-12-01",
      fechaObjetivo: "2028-12-01",
      responsableId: "usr-009",
      areaM2: 10_000,
      costoAdquisicion: 5_000_000,
    });
    expect(desarrollo).toMatchObject({ etapa: "PROSPECCION", avancePct: 0 });
    await repoDesarrollos.actualizar(desarrollo.id, { avancePct: 15 });
    expect(await moverEtapa(desarrollo.id, 1)).toMatchObject({
      etapa: "DUE_DILIGENCE",
      avancePct: 15,
    });
    await expect(
      moverEtapa(desarrollo.id, -1).then(() => moverEtapa(desarrollo.id, -1)),
    ).rejects.toThrow(/prospección/);
  });

  it("lotifica manzanas nuevas y rechaza relotificar una con lotes vendidos", async () => {
    const parametros = {
      manzanaInicial: 8,
      manzanas: 2,
      lotesPorManzana: 5,
      superficieM2: 150,
      uso: "HABITACIONAL" as const,
      precio: 750_000,
    };
    const antes = (await repoLotes.listarTodas()).length;
    const creados = await lotificar(RESIDENCIAL_NORTE, parametros);
    expect(creados.map((l) => l.clave).slice(0, 2)).toEqual(["M8-L1", "M8-L2"]);
    expect(await repoLotes.listarTodas()).toHaveLength(antes + 10);
    await expect(
      lotificar(RESIDENCIAL_NORTE, { ...parametros, manzanaInicial: 1, manzanas: 1 }),
    ).rejects.toThrow(/M1/);
  });
});
