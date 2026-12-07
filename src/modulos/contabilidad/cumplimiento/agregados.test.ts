import { describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoCumplimientos, repoObligaciones } from "../datos/repositorios";
import type { Cumplimiento, Obligacion } from "../dominio/tipos";
import {
  filasDeCumplimiento,
  filtrarPorEstado,
  mesDelProximoVencimiento,
} from "./agregados";

type CambiosObligacion = Partial<Omit<Obligacion, "periodicidad" | "mesLimite">>;

function obligacion(id: string, cambios: CambiosObligacion = {}): Obligacion {
  return {
    id,
    nombre: `Obligación ${id}`,
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsableId: "usr-005",
    creadoEn: "2026-06-01T09:00:00",
    actualizadoEn: "2026-06-01T09:00:00",
    ...cambios,
  };
}

/** Vence el sábado 5 de diciembre de 2026 más un día hábil de gracia; dada de alta ese mes. */
const SABATINA = obligacion("sabatina", {
  diaLimite: 5,
  diasGracia: 1,
  creadoEn: "2026-12-01T09:00:00",
  actualizadoEn: "2026-12-01T09:00:00",
});

describe("filasDeCumplimiento", () => {
  it("una obligación con límite en sábado y un día de gracia vence el lunes", () => {
    const [fila] = filasDeCumplimiento([SABATINA], [], "2026-12", "2026-12-01");
    expect(fila).toMatchObject({ periodo: "2026-11", fechaLimite: "2026-12-07" });
  });

  it("a 3 días está en riesgo y a 4 a tiempo", () => {
    const enRiesgo = filasDeCumplimiento([SABATINA], [], "2026-12", "2026-12-04");
    expect(enRiesgo[0]).toMatchObject({ dias: 3, estado: "EN_RIESGO" });
    const aTiempo = filasDeCumplimiento([SABATINA], [], "2026-12", "2026-12-03");
    expect(aTiempo[0]).toMatchObject({ dias: 4, estado: "A_TIEMPO" });
  });

  it("presentada es cumplida aunque la fecha ya haya pasado", () => {
    const presentada: Cumplimiento = {
      id: "cum-1",
      obligacionId: "sabatina",
      periodo: "2026-11",
      fechaPresentacion: "2026-12-10",
      folioAcuse: "ACU-1",
      creadoEn: "2026-12-10T10:00:00",
      actualizadoEn: "2026-12-10T10:00:00",
    };
    const [fila] = filasDeCumplimiento([SABATINA], [presentada], "2026-12", "2026-12-20");
    expect(fila).toMatchObject({ estado: "CUMPLIDA", virtual: false });
  });

  it("abrir un periodo sin registros produce pendientes virtuales sin escribir en el repositorio", async () => {
    prepararDatosDePrueba();
    const obligaciones = await repoObligaciones.listarTodas();
    const cumplimientos = await repoCumplimientos.listarTodas();
    const filas = filasDeCumplimiento(
      obligaciones,
      cumplimientos,
      "2027-02",
      "2026-12-07",
    );
    const virtuales = filas.filter((fila) => fila.virtual && !fila.deOtroMes);
    expect(virtuales.length).toBeGreaterThan(0);
    expect(virtuales.every((fila) => fila.estado === "A_TIEMPO")).toBe(true);
    expect(await repoCumplimientos.listarTodas()).toHaveLength(cumplimientos.length);
  });

  it("los pendientes atrasados de periodos anteriores aparecen aunque el mes elegido sea otro", () => {
    const iva = obligacion("iva");
    const filas = filasDeCumplimiento([iva], [], "2027-01", "2026-12-07");
    const periodos = filas.map((fila) => [fila.periodo, fila.estado, fila.deOtroMes]);
    expect(periodos).toContainEqual(["2026-10", "ATRASADA", true]);
    expect(periodos).toContainEqual(["2026-05", "ATRASADA", true]);
    expect(periodos).toContainEqual(["2026-12", "A_TIEMPO", false]);
    // El de noviembre vence en diciembre y todavía no está atrasado: no es de este mes.
    expect(filas.map((fila) => fila.periodo)).not.toContain("2026-11");
    // Lo que venció antes del alta de la obligación no se debe.
    expect(filas.map((fila) => fila.periodo)).not.toContain("2026-04");
    expect(filtrarPorEstado(filas, "A_TIEMPO").map((fila) => fila.periodo)).toEqual([
      "2026-12",
    ]);
  });
});

describe("mesDelProximoVencimiento", () => {
  it("abre en el mes del próximo vencimiento pendiente", () => {
    const anual: Obligacion = {
      ...obligacion("anual", { diaLimite: 31 }),
      periodicidad: "ANUAL",
      mesLimite: 3,
    };
    expect(mesDelProximoVencimiento([anual], [], "2026-12-07")).toBe("2027-03");
    expect(mesDelProximoVencimiento([anual, obligacion("iva")], [], "2026-12-07")).toBe(
      "2026-12",
    );
    expect(mesDelProximoVencimiento([], [], "2026-12-07")).toBe("2026-12");
  });
});
