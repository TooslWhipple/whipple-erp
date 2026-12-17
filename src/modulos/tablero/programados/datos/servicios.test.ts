import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { errorDeReporte, type EntradaDeReporte } from "../dominio";
import { repoReportesProgramados } from "./repositorio";
import {
  alternarReporteProgramado,
  crearReporteProgramado,
  editarReporteProgramado,
} from "./servicios";

const ENTRADA: EntradaDeReporte = {
  nombre: "  Compras de la semana  ",
  tipo: "compras-por-proveedor",
  frecuencia: "SEMANAL",
  diaDeSemana: 1,
  diaDelMes: 15,
  hora: "09:30",
  destinatarioIds: ["usr-001", "usr-002", "usr-001"],
};

describe("servicios de reportes programados", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("crear guarda una definición activa, sin espacios, sin duplicados y solo con el día de su frecuencia", async () => {
    const creado = await crearReporteProgramado(ENTRADA);
    expect(creado.id).toBe("rpg-0006");
    expect(creado.nombre).toBe("Compras de la semana");
    expect(creado.activo).toBe(true);
    expect(creado.diaDelMes).toBeUndefined();
    expect(creado.destinatarioIds).toEqual(["usr-001", "usr-002"]);
    expect(await repoReportesProgramados.obtener(creado.id)).toEqual(creado);
  });

  it("editar guarda los cambios sin tocar si está activa", async () => {
    await alternarReporteProgramado("rpg-0001");
    const editado = await editarReporteProgramado("rpg-0001", {
      ...ENTRADA,
      frecuencia: "MENSUAL",
      diaDelMes: 31,
    });
    expect(editado.frecuencia).toBe("MENSUAL");
    expect(editado.diaDelMes).toBe(31);
    expect(editado.diaDeSemana).toBeUndefined();
    expect(editado.activo).toBe(false);
  });

  it("alternar la activa y la desactiva", async () => {
    expect((await alternarReporteProgramado("rpg-0002")).activo).toBe(false);
    expect((await alternarReporteProgramado("rpg-0002")).activo).toBe(true);
  });

  it("una entrada inválida lanza ErrorDeNegocio con el mensaje de errorDeReporte", async () => {
    const invalida = { ...ENTRADA, hora: "25:00" };
    const motivo = errorDeReporte(invalida)?.motivo;
    expect(motivo).toBeDefined();
    await expect(crearReporteProgramado(invalida)).rejects.toThrow(ErrorDeNegocio);
    await expect(crearReporteProgramado(invalida)).rejects.toThrow(motivo);
    await expect(
      editarReporteProgramado("rpg-0001", { ...ENTRADA, destinatarioIds: [] }),
    ).rejects.toThrow("Elige al menos un destinatario.");
  });
});
