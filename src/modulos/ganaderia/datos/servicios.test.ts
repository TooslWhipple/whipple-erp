import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { faseActual } from "../dominio/alimentacion";
import type { CicloDeEngorda } from "../dominio/tipos";
import { repoCiclos, repoConsumos, repoPesajes } from "./repositorios";
import {
  registrarCambioDeFase,
  registrarConsumoDeHoy,
  registrarPesaje,
} from "./servicios";

const HOY = "2026-12-07";

async function abierto(
  condicion: (c: CicloDeEngorda) => boolean = () => true,
): Promise<CicloDeEngorda> {
  const ciclo = (await repoCiclos.listar()).find(
    (c) => c.estado === "ABIERTO" && condicion(c),
  );
  if (!ciclo) throw new Error("La semilla trae ciclos abiertos en la sucursal.");
  return ciclo;
}

const sinReimplante = async (c: CicloDeEngorda) =>
  !(await repoPesajes.listarTodas()).some(
    (p) => p.cicloId === c.id && p.tipo === "REIMPLANTE",
  );

describe("servicios de ganadería", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("un pesaje de 380 kg queda con su día del ciclo", async () => {
    const ciclo = await abierto();
    const pesaje = await registrarPesaje({
      cicloId: ciclo.id,
      tipo: "RUTINA",
      fecha: HOY,
      pesoPromedio: 380,
    });
    expect(pesaje.dia).toBe(diasEntre(ciclo.inicio, HOY));
    expect(pesaje.sucursalId).toBe(ciclo.sucursalId);
    expect((await repoPesajes.obtener(pesaje.id))?.pesoPromedio).toBe(380);
  });

  it("un segundo reimplante se rechaza y uno en el día 0 también", async () => {
    const candidatos = (await repoCiclos.listar()).filter(
      (c) => c.estado === "ABIERTO" && diasEntre(c.inicio, HOY) > 0,
    );
    const marcas = await Promise.all(candidatos.map(sinReimplante));
    const ciclo = candidatos.find((_, i) => marcas[i]);
    if (!ciclo) throw new Error("La semilla trae un abierto sin reimplante.");
    await expect(
      registrarPesaje({
        cicloId: ciclo.id,
        tipo: "REIMPLANTE",
        fecha: ciclo.inicio,
        pesoPromedio: 300,
      }),
    ).rejects.toThrow("El reimplante va después del día de ingreso");
    await registrarPesaje({
      cicloId: ciclo.id,
      tipo: "REIMPLANTE",
      fecha: HOY,
      pesoPromedio: 330,
    });
    await expect(
      registrarPesaje({
        cicloId: ciclo.id,
        tipo: "REIMPLANTE",
        fecha: HOY,
        pesoPromedio: 331,
      }),
    ).rejects.toThrow(/ya tiene su pesaje de reimplante/);
  });

  it("rechaza un pesaje con fecha futura, de ingreso, en cero o en un ciclo cerrado", async () => {
    const ciclo = await abierto();
    const base = {
      cicloId: ciclo.id,
      tipo: "RUTINA" as const,
      fecha: HOY,
      pesoPromedio: 380,
    };
    await expect(registrarPesaje({ ...base, fecha: sumarDias(HOY, 1) })).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(registrarPesaje({ ...base, tipo: "INGRESO" })).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(registrarPesaje({ ...base, pesoPromedio: 0 })).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(registrarPesaje({ ...base, fecha: "07/12/2026" })).rejects.toThrow(
      ErrorDeNegocio,
    );
    const cerrado = (await repoCiclos.listar()).find((c) => c.estado === "CERRADO");
    if (!cerrado) throw new Error("La semilla trae ciclos cerrados.");
    await expect(registrarPesaje({ ...base, cicloId: cerrado.id })).rejects.toThrow(
      /ya está cerrado/,
    );
  });

  it("registrar dos consumos hoy se rechaza", async () => {
    const ciclo = await abierto();
    const consumo = await registrarConsumoDeHoy(ciclo.id, 11.2);
    expect(consumo.fecha).toBe(HOY);
    await expect(registrarConsumoDeHoy(ciclo.id, 11)).rejects.toThrow(/Ya se registró/);
    await expect(registrarConsumoDeHoy(ciclo.id, 0)).rejects.toThrow(ErrorDeNegocio);
  });

  it("de adaptación no se cambia a finalización y a desarrollo sí, con su responsable", async () => {
    const ciclo = await abierto((c) => faseActual(c) === "ADAPTACION");
    await expect(
      registrarCambioDeFase(ciclo.id, "Héctor", "FINALIZACION"),
    ).rejects.toThrow(ErrorDeNegocio);
    const cambiado = await registrarCambioDeFase(
      ciclo.id,
      "  Héctor Lozano  ",
      "DESARROLLO",
    );
    expect(cambiado.cambiosDeFase).toEqual([
      { fase: "DESARROLLO", fecha: HOY, responsable: "Héctor Lozano" },
    ]);
  });

  it("un responsable vacío o de más de 60 letras se rechaza, y en finalización no hay a dónde cambiar", async () => {
    const ciclo = await abierto((c) => faseActual(c) === "ADAPTACION");
    await expect(registrarCambioDeFase(ciclo.id, "   ")).rejects.toThrow(ErrorDeNegocio);
    await expect(registrarCambioDeFase(ciclo.id, "x".repeat(61))).rejects.toThrow(
      ErrorDeNegocio,
    );
    const final = await abierto((c) => faseActual(c) === "FINALIZACION");
    await expect(registrarCambioDeFase(final.id, "Héctor")).rejects.toThrow(
      /finalización/,
    );
  });

  it("con «Todas», el consumo y el cambio de un ciclo de Guadalajara quedan en Guadalajara", async () => {
    prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: null });
    const ciclo = await abierto(
      (c) => c.sucursalId === "suc-002" && faseActual(c) !== "FINALIZACION",
    );
    const consumo = await registrarConsumoDeHoy(ciclo.id, 12.4);
    expect(consumo.sucursalId).toBe("suc-002");
    expect((await repoConsumos.listarTodas()).some((c) => c.id === consumo.id)).toBe(
      true,
    );
    const cambiado = await registrarCambioDeFase(ciclo.id, "Rubén Cavazos");
    expect(cambiado.sucursalId).toBe("suc-002");
  });
});
